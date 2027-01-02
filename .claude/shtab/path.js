/* «Что сейчас и что нажать»: одна фраза и одна главная кнопка для клиента и проекта.
   Телефон и компьютер берут их отсюда, чтобы не расходились. Без экрана и без записи данных. */
(function(root){
"use strict";
const C=typeof module==="object"&&module.exports?require("./core.js"):root.Core;
const DAY=864e5, tg=n=>Math.round(n).toLocaleString("ru-RU").replace(/\u00a0|\u202f/g," ")+" ₸";
const A=(k,t)=>({k,t});
/* когда клиент последний раз открывал черновик или расчёт */
const seenAt=l=>Math.max(+l.openedAt||0,+l.quoteOpenedAt||0,+l.formAt||0);
/* клиент. x: {now, plan:false (без своих шагов и звонков), project: последний проект клиента, active: он ещё идёт, accepted: результат принят}
   kind: ask, demo, reply, remind, look (смотрел черновик), decide (узнать решение по расчёту)
   act.k: msg (открыть сообщение, kind вид), answered, win, sum, hire, close (перевести в «Оплачено»), project, paid, call, done */
/* «Написал» и «Черновик»: ждём клиента. Если главная кнопка другая, рядом стоит «Клиент ответил» (also) */
function lead(l,x){const r=turnOf(l,x),s=C.stageOf(l);
  if(!r.closed&&(s===1||s===3)&&r.act&&r.act.k!=="answered"&&r.kind!=="reply"&&r.kind!=="demo") r.also=true;
  return r;
}
function turnOf(l,x){
  x=x||{};const now=x.now||Date.now(),s=C.stageOf(l),of=C.STAGES.length;
  const R=(say,act,after,o)=>({step:s,of,stage:C.STAGES[s]||"",next:C.STAGES[s+1]||"",say,act:act||null,after:after||"",mine:!!act,...o});
  if(l.stop) return R("Клиент просил не писать. Делать ничего не нужно",null,"",{closed:true});
  if(s<0) return R("Клиент отказался. Делать ничего не нужно",null,"",{closed:true});
  if(s===5) return R("Всё оплачено. Делать ничего не нужно");
  const n=C.next(l,now)||{};
  if(x.plan!==false&&n.at&&n.at<=now+DAY&&(n.own||n.what==="Перезвонить")&&(n.late||new Date(n.at).toDateString()===new Date(now).toDateString())){
    const call=/звон/i.test(n.what);
    return R(`По плану: ${n.what.charAt(0).toLowerCase()+n.what.slice(1)}`,call?A("call","Позвонить"):A("done","Сделано"),call?"Потом отметишь, чем закончился разговор":"Дело уйдёт из плана",{late:n.late,at:n.at});
  }
  if(s===4){
    const d=C.deal(l),p=x.project;
    if(!d.sum) return R("Договорились. Впиши сумму",A("sum","Указать сумму"),"Откроется «Сделка»: сумма, предоплата, срок");
    if(x.accepted||p&&p.accepted) return d.left>0?R(`Сайт готов. Осталось получить ${tg(d.left)}`,A("paid","Деньги получены"),"Спросим подтверждение и запишем оплату"):R("Сайт готов и оплачен",A("close","Закрыть сделку"),"Клиент перейдёт в «Оплачено»");
    if(d.paid<d.pre) return R(`Получи предоплату ${tg(d.pre-d.paid)}, потом начинай`,A("paid","Деньги получены"),"Спросим подтверждение и запишем оплату");
    if(!p) return R("Предоплата есть. Можно начинать сайт",A("hire","Поручить агентам"),"Откроется задание с данными клиента");
    /* у проекта своё состояние: план, вопрос или результат ждут тебя, иначе агенты работают */
    if(p.status){const q=project(p,x);if(q.act) return R(q.say,A("project","Открыть проект"),"Увидишь ход работы")}
    return R(x.active===false?"Работа агентов остановилась. Посмотри, почему":"Агенты делают сайт",A("project","Открыть проект"),"Увидишь ход работы",{mine:x.active===false});
  }
  const w="Сначала увидишь текст, потом откроется WhatsApp";
  /* согласился посмотреть, а черновик ещё не отправлен: в ответ нужен именно он */
  const draft=C.allowed(l)||l.consent===true&&s===2&&!(l.wroteAt&&(!l.askedAt||l.wroteAt>l.askedAt));
  if(C.unanswered(l)&&!(draft&&!C.wants(l))) return R(C.wants(l)?"Клиент хочет обсудить расчёт. Ответь":"Клиент ждёт твоего ответа",A("msg","Ответить клиенту"),w,{kind:"reply"});
  if(draft) return R("Клиент согласен посмотреть черновик",A("msg","Отправить черновик"),w,{kind:"demo"});
  if(s===0) return R("Компания о тебе ещё не знает. Напиши первым",A("msg","Написать клиенту"),w,{kind:"ask"});
  if(C.remindable(l,now)) return R("Ответа нет. Можно напомнить один раз",A("msg","Напомнить"),w,{kind:"remind"});
  /* отметка ответа твоего хода не ждёт: это на случай, когда клиент написал */
  const wait=t=>R(t,A("answered","Клиент ответил"),"Выберешь, что ответил клиент",{mine:false}), seen=seenAt(l);
  if(s!==2&&seen>Math.max(+l.wroteAt||0,+l.followedAt||0,+l.repliedAt||0)&&!l.followedAt) return R(l.formAt?"Клиент попробовал форму в черновике. Спроси, что поменять":"Клиент открыл черновик. Спроси, что поменять",A("msg","Написать клиенту"),w,{kind:"look"});
  if(s===1) return wait(l.wroteAt&&(!l.askedAt||l.wroteAt>l.askedAt)?"Черновик отправлен. Ждём ответа в WhatsApp":"Ждём ответа. Он придёт в WhatsApp");
  const sent=l.quote&&(l.quote.sentAt||(l.quote.sent||[]).length);
  if(sent&&n.what==="Узнать решение"&&n.at&&n.at<=new Date(now).setHours(23,59,59,999)) return R("Расчёт у клиента, ответа нет. Узнай, что он решил",A("msg","Написать клиенту"),w,{kind:"decide"});
  if(sent) return R("Расчёт у клиента. Ждём решения",A("win","Договорились"),"Клиент перейдёт в «В работе»",{mine:false});
  return wait(s===3?"Черновик у клиента. Ждём, что он скажет":"Ответ отправлен. Ждём клиента");
}
/* проект. x: {now, sent: "way"|"not"|"lost" (для new), agent: имя, step: название шага, err, give: подпись прибавки,
   next: есть новый проект вместо этого, shown: просьба показать уже передана}
   act.k: send, run, resume, give, accept, show, again, ask, next */
const PSTEPS=["Поручил","План","Работа","Результат","Принято"], QUIET=20*6e4;
function project(p,x){
  x=x||{};const now=x.now||Date.now(),st=p.status;
  const R=(step,say,act,after,o)=>({step,of:5,stage:PSTEPS[step],next:PSTEPS[step+1]||"",say,act:act||null,after:after||"",mine:!!act,...o});
  const cut=(t,n)=>{t=String(t||"").replace(/\s+/g," ").trim();return t.length>n?t.slice(0,n).replace(/\s+\S*$/,"")+"…":t};
  const nodes=Array.isArray(p.nodes)?p.nodes:[],begun=nodes.some(n=>n.status==="done"||n.runs>0);
  if(p.returned&&st==="done") return R(2,"Возвращено на доработку"+(p.back?": "+cut(p.back,90):""),x.next?A("next","Открыть доработку"):null);
  if(p.accepted) return R(4,"Принято. Сайт ещё не опубликован");
  if(p.again&&(st==="failed"||st==="cancelled")) return R(2,"Начато заново новым проектом",x.next?A("next","Открыть новый проект"):null,"",{mine:false});
  if(p.control==="cancel"&&["new","review","running","paused","needs"].includes(st)) return R(begun?2:0,"Остановится после текущего шага. Делать ничего не нужно");
  if(st==="new"){
    if(x.sent==="not") return R(0,"Задание сохранено, но не передано",A("send","Передать"),"Агенты начнут, если открыта сессия Claude Code");
    if(x.sent==="lost") return R(0,"Ответа нет больше 10 минут. Возможно, сессия Claude Code закрыта",A("send","Передать ещё раз"),"Сначала открой сессию Claude Code");
    return R(0,"Руководитель составляет план. Делать ничего не нужно");
  }
  /* план принят минуту назад: ждём агентов, второй раз не спрашиваем. Молчат 10 минут: кнопка возвращается */
  if(st==="review"&&p.ok&&p.okAt&&now-p.okAt<6e5&&x.sent!=="not") return R(1,"План принят. Агенты начнут первый шаг. Делать ничего не нужно");
  if(st==="review") return R(1,"План готов. Посмотри шаги",A("run","Запустить план"),"Агенты начнут первый шаг");
  if(st==="running"){
    if(p.at&&now-p.at>QUIET) return R(2,`Вестей нет ${Math.round((now-p.at)/6e4)} мин. Возможно, сессия Claude Code закрыта. Готовые шаги сохранены`,A("ask","Написать руководителю"),"Откроется чат",{quiet:true});
    if(p.control==="pause") return R(2,"Пауза начнётся после текущего шага. Делать ничего не нужно");
    return R(2,(x.step?(x.agent?x.agent+": ":"")+x.step.charAt(0).toLowerCase()+x.step.slice(1):"Агенты работают")+". Делать ничего не нужно");
  }
  if(st==="paused") return R(2,"Работа на паузе. Готовые шаги сохранены",A("resume","Продолжить"),"Агенты продолжат с того же места");
  if(st==="needs"){
    if(p.control==="finish") return R(3,"Завершаем без публикации. Делать ничего не нужно");
    if(p.why==="gate") return R(3,"Разреши публикацию в чате Claude Code. Кнопки здесь для этого нет",null,"",{mine:true});
    if(p.why==="hold"){const h=nodes.filter(n=>n.hold&&n.status!=="done").map(n=>"«"+n.title+"»").join(", ");return R(begun?2:1,"Остались только шаги на паузе"+(h?": "+cut(h,90):""),A("give",x.give||"Снять паузу с шагов"),"Работа пойдёт дальше, готовые шаги не повторятся")}
    const bad=p.why==="fail";
    return R(begun?2:1,cut(p.ask,160)||"Нужно твоё решение",A("give",x.give||"Продолжить"),x.give?"Агенты продолжат с того же места":"",{bad});
  }
  if(st==="done"){
    const seen=!!p.url||(p.files||[]).length>0||(p.shots||[]).length>0||nodes.some(n=>(n.shots||[]).length);
    if(!seen&&x.shown) return R(3,"Просьба показать передана. Ждём страницу или снимки",null,"",{blind:true});
    if(!seen&&!["audit","text","client","research","bot"].includes(p.type)&&p.type) return R(3,"Агенты закончили, но не приложили ни страницы, ни снимков",A("show","Попросить показать"),"Принять можно и так",{blind:true});
    return R(3,"Работа готова. Посмотри и реши",A("accept","Принять"),"Проект уйдёт из дел. Сайт сам не опубликуется");
  }
  if(st==="failed") return R(2,"Работа остановилась с ошибкой"+(x.err||p.err?": "+cut(x.err||p.err,120):""),A("again","Начать заново"),"Откроется то же задание",{bad:true});
  if(st==="cancelled") return R(2,"Ты остановил проект",A("again","Начать заново"),"Откроется то же задание",{mine:false});
  return R(0,"Состояние неизвестно");
}
/* порядок дел на день: сначала живой человек, потом то, что стоит без тебя.
   Вход: [{type, at, ...}], type из ORDER. Порядок внутри вида сохраняется, просроченное раньше.
   later: на сегодня, но время ещё не пришло (звонок в 18:00): в конец */
const ORDER=["call","reply","agent","result","due","task","deal","opened","remind","send","write"];
function day(items){ return items.map((x,i)=>[x,i]).sort((a,b)=>!!a[0].later-!!b[0].later||ORDER.indexOf(a[0].type)-ORDER.indexOf(b[0].type)||(a[0].at||9e15)-(b[0].at||9e15)||a[1]-b[1]).map(x=>x[0]) }
/* первые шаги: отметки только по настоящим данным */
function first({me,leads}){
  const L=Object.values(leads||{}),a=[
    {k:"me",t:"Впиши имя и телефон",b:"Заполнить",ok:!!(me&&String(me.name||"").trim()&&String(me.phone||"").trim())},
    {k:"find",t:"Найди компании",b:"Найти компании",ok:L.length>0},
    {k:"write",t:"Напиши первой компании",b:"Написать клиенту",ok:L.some(l=>l&&(l.askedAt||l.wroteAt||C.stageOf(l)>0))}];
  return {steps:a,now:a.findIndex(x=>!x.ok),done:a[2].ok};
}
/* ---- что агент делает на самом деле: одна функция на все экраны. Фраза только из настоящих записей ----
   code: ask, error, working, wait, done, idle. Порядок этого списка и есть порядок на экране */
const AGENTS=["ask","error","working","wait","done","idle"],
  AWORD={ask:"Ожидает твоего решения",error:"Ошибка",working:"Выполняет задачу",wait:"Ожидает задания",done:"Завершил работу",idle:"Свободен"};
const many=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>1&&n%10<5&&(n%100<10||n%100>20)?b:c;
const span=ms=>{const m=Math.floor(ms/6e4),h=Math.floor(m/60),d=Math.floor(h/24);return m<60?m+" "+many(m,"минуту","минуты","минут"):h<24?h+" "+many(h,"час","часа","часов"):d+" "+many(d,"день","дня","дней")};
const ago=ms=>{const m=Math.floor(ms/6e4);return m<1?"только что":(m<60?m+" мин":m<1440?Math.floor(m/60)+" ч":Math.floor(m/1440)+" дн")+" назад"};
const doing=DO=>(e)=>DO[e.t][0]+(e.f?": "+String(e.f).split("/").pop():"")+(e.err?" (с ошибкой)":"");
function agent(id,x){
  x=x||{};const now=x.now||Date.now(),T=v=>{const n=typeof v==="number"?v:/^\d+$/.test(v||"")?+v:Date.parse(v);return n>0?Math.min(n,now):0},a={...(x.a||{}),at:T((x.a||{}).at)},names=x.names||{},DO=x.DO||(root.Metrics||(typeof require==="function"?require("./metrics.js"):{})).DO||{};
  const list=v=>Array.isArray(v)?v:[],projects=list(x.projects),today=t=>!!t&&new Date(t).toDateString()===new Date(now).toDateString();
  const own=n=>!!n&&(names[n.agent]?n.agent:"lead")===id,who=n=>names[n.agent]||"Руководитель",title=p=>String(p.title||p.goal||"Без названия").slice(0,140);
  const end=s=>/[.!?…]$/.test(s)?s:s+".";
  const R=(code,say,o)=>({code,word:AWORD[code],say,at:0,when:"",source:"",project:null,step:null,lost:false,more:0,...o});
  const fresh=t=>!t?"":now-t<=5*6e4?"обновлено "+ago(now-t):"последняя запись "+ago(now-t);
  if(a.status==="ask") return R("ask",String(a.task||"Ждёт ответа на вопрос"),{at:a.at||0,when:a.at?"спросил "+ago(now-a.at):"",source:"вопрос агента"});
  if(["blocked","error","failed"].includes(a.status)) return R("error",end(String(a.task||"Причина не записана"))+" Напиши ему, что делать",{at:a.at||0,when:fresh(a.at),source:"запись агента"});
  /* всё, что сейчас числится в работе: шаги проектов, задание без проекта, отметка самого агента */
  const live=projects.filter(p=>["new","review","running","paused","needs"].includes(p.status));
  const works=live.flatMap(p=>list(p.nodes).filter(n=>n&&n.status==="running"&&own(n)).map(n=>({p,n,since:n.t0||0,base:n.t0||p.at||0,title:String(n.title||"")})));
  const inStep=works.length>0,doc=a.status==="working"||a.status==="rework";
  if(!inStep){
    const o=list(x.orders).filter(o=>o&&o.to===id&&o.kind==="say"&&!o.project&&!o.offerAt&&!o.doneAt&&!o.refused&&!o.error&&(o.startAt||doc&&a.at>o.at)&&now-(o.at||0)<3*DAY).sort((p,q)=>(q.at||0)-(p.at||0))[0];
    if(o) works.push({since:o.startAt||o.at,base:o.startAt||o.at,title:String(o.text||"")});
    else if(doc) works.push({since:0,base:a.at||0,title:""});
  }
  /* агент сам отметил «готово» позже начала работы: значит, закончил, даже если руководитель ещё не закрыл шаг */
  const over=a.status==="done"&&today(a.at)&&works.length&&works.every(w=>w.base&&w.base<=a.at);
  if(works.length&&!over){
    const done=!inStep&&a.at>0&&projects.flatMap(p=>list(p.nodes)).some(n=>own(n)&&n.status==="done"&&n.t1>(a.at||0)&&!works[0].since);
    if(!done){
      const w=works.map(w=>{
        const mine=doc&&a.at>0&&!(w.since&&a.at<w.since-6e4),from=w.since?w.since-6e4:0,c=[],add=(say,at,source)=>say&&at>=from&&c.push({say:String(say),at,source});
        const st=mine?list(a.steps).at(-1):"";if(st) add(st,a.at||0,"шаг агента");else if(mine&&a.task) add(a.task,a.at,"задача агента");
        const j=w.n&&list(w.n.log).filter(e=>e&&e.text&&e.text!=="Запуск").at(-1);if(j) add(j.text,j.at||j.t||w.base,"журнал шага");
        for(const v of list(x.activity)) if(v&&v.agent===id){const e=list(v.items).filter(e=>e&&e.t!=="say"&&DO[e.t]&&e.at>=from).sort((p,q)=>p.at-q.at).at(-1);if(e) add(doing(DO)(e),e.at,"действия Claude Code")}
        c.sort((p,q)=>q.at-p.at);
        const r=c[0]||null;
        return{...w,r,heard:Math.max(r?r.at:0,mine&&a.at||0,w.base)};
      }).sort((p,q)=>q.heard-p.heard)[0];
      const o={at:w.heard,project:w.p||null,step:w.n||null,more:works.length-1};
      if(!w.heard) return R("error","Числится в работе, но времени последней записи нет. Спроси, что с задачей"+(a.task?`. Задача: ${a.task}`:""),{...o,lost:true,source:"запись агента"});
      if(now-w.heard>=QUIET){
        const last=w.r?w.r.say:w.title;
        return R("error",`Вестей нет ${span(now-w.heard)}. Возможно, сессия Claude Code закрыта.`+(last?` Последнее: ${last}`:""),{...o,lost:true,when:w.heard?"последняя запись "+ago(now-w.heard):"",source:w.r?w.r.source:"шаг проекта"});
      }
      let say=w.r?w.r.say:`Начал ${ago(now-w.base)}, подробностей пока нет`;
      if(a.status==="rework") say="Исправляет замечания: "+(w.r?say:w.title||say);
      return R("working",say,{...o,when:w.r?fresh(w.r.at):"",source:w.r?w.r.source:"шаг проекта"});
    }
  }
  for(const p of live){const n=p.status!=="new"&&list(p.nodes).find(n=>n&&n.status==="failed"&&own(n));
    if(n) return R("error",`Шаг «${n.title}» не получился${n.err?": "+end(String(n.err).slice(0,140)):"."} Открой проект и реши, что дальше`,{at:n.t1||p.at||0,when:fresh(n.t1||p.at),source:"шаг проекта",project:p,step:n})}
  /* незапущенный шаг в активном проекте: называем его и то, чего он ждёт */
  const queue=projects.filter(p=>["review","running","paused","needs"].includes(p.status)).flatMap(p=>{const all=list(p.nodes);return all.filter(n=>n&&own(n)&&!["running","done","failed","cancelled"].includes(n.status)).map(n=>({p,n,deps:list(n.deps).map(d=>all.find(y=>y.id===d)).filter(y=>y&&y.status!=="done"&&y.status!=="cancelled")}))});
  if(queue.length&&!over){
    const rank=q=>q.p.status==="running"&&!q.n.hold?q.deps.length?1:0:2,q=queue.sort((p,y)=>rank(p)-rank(y))[0],{p,n,deps}=q,t=`«${n.title}»`,bad=deps.find(d=>d.status==="failed"),
      names1=[...new Set(deps.filter(d=>!own(d)).map(who))];
    const say=p.status==="paused"?`${t} стоит: проект на паузе`:p.status==="needs"?`${t} стоит: проект ждёт твоего решения`:p.status==="review"?`Возьмёт ${t}, когда ты запустишь план`:n.hold?`${t} на паузе по твоему решению`:bad?`${t} стоит: не получился шаг «${bad.title}»`:names1.length?`Возьмёт ${t}, когда ${names1.length>1?"закончат":"закончит"} ${names1.join(" и ")}`:deps.length?`Возьмёт ${t} после шага «${deps[0].title}»`:n.status==="approval"?`${t} ждёт твоего разрешения в чате Claude Code`:`${t} готов к запуску, ждёт руководителя`;
    return R("wait",say,{source:"план проекта",project:p,step:n,more:queue.length-1});
  }
  if(a.status==="done"&&today(a.at)) return R("done",String(a.result||a.task||"Итог не записан"),{at:a.at,when:"закончил "+ago(now-a.at),source:"итог агента"});
  const d=projects.flatMap(p=>list(p.nodes).filter(n=>n&&own(n)&&n.status==="done"&&today(n.t1)).map(n=>({p,n}))).sort((p,q)=>q.n.t1-p.n.t1)[0];
  if(d) return R("done",String(d.n.out||d.n.title),{at:d.n.t1,when:"закончил "+ago(now-d.n.t1),source:"итог шага проекта",project:d.p,step:d.n});
  return R("idle","Работы и очереди нет",{});
}
const Path={lead,project,day,first,agent,AGENTS,AWORD,PSTEPS,ORDER};
if(typeof module==="object"&&module.exports) module.exports=Path; else root.Path=Path;
})(typeof window!=="undefined"?window:globalThis);
