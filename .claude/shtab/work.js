/* Обзор проекта и настоящие действия агентов. Считает metrics.js, здесь показ. Чего не записано, о том так и сказано */
{
const MT=window.Metrics,LIMA={},TYP={};
const cell=(t,v,sub,o={})=>{const b=el(o.go?"button":"div","kp"),x=el("b",(o.c||"")+(o.long?" wlg":""),v||"Не указано");if(!v)x.className="asn t3";if(o.go){b.type="button";b.onclick=o.go}b.append(...[el("span","t2 cut",t),x,sub?el("span","t3 cut",sub):null].filter(Boolean));b.title=o.hint||[t,v,sub].filter(Boolean).join(": ");return b};
const days=x=>{const d=Math.round((new Date(x).setHours(0,0,0,0)-new Date().setHours(0,0,0,0))/864e5);return d===0?"сегодня":d===1?"завтра":d>0?"через "+d+" "+pl(d,"день","дня","дней"):"просрочен на "+-d+" "+pl(-d,"день","дня","дней")};
const phase=(p,o)=>p.status==="done"?(p.accepted?"Принят":"Готово, посмотри и прими"):p.status==="cancelled"?"Остановлен":p.status==="paused"?"Пауза":p.status==="review"?"Посмотри план":p.status==="needs"?"Ждёт твоего решения":o.run.length?o.run[0].title:p.status==="failed"?"Не получилось":o.all?"Между шагами":"План готовится";
const wait=(p,o)=>o.done<o.all&&!o.run.length&&!o.next;
const live=p=>["new","planning","planned","review","running","paused","needs"].includes(p.status);
const step=(p,n)=>()=>{sel=n.id;location.hash="projects-"+slug(p.id);if(window.goHod)window.goHod(p);render()};

/* отклонение от срока у готового проекта */
const slip=o=>o.slip>0?`сдан на ${o.slip} ${pl(o.slip,"день","дня","дней")} позже`:o.slip<0?`сдан на ${-o.slip} ${pl(-o.slip,"день","дня","дней")} раньше`:"сдан в срок";
const hist=(p,t)=>[...(Array.isArray(p.hist)?p.hist:[]),{at:Date.now(),t,who:"user"}].slice(-80);
const put=(p,x,t)=>save("projects/"+p.id,{...x,hist:hist(P.find(q=>q.id===p.id)||p,t)});
/* срок и бюджет самого проекта: срок клиента остаётся в сделке */
function planSheet(p){const l=lead(p.lead),V={d:p.due?isoD(p.due):"",b:p.budget?String(p.budget):""};
  sheet("Срок и бюджет",()=>P.find(x=>x.id===p.id)?1:null,()=>{const d=at(inp(V.d,v=>V.d=v,{type:"date","data-af":1}),{id:"psd"}),b=at(inp(V.b,v=>V.b=v,{inputmode:"numeric",placeholder:"Не ограничен"}),{id:"psb"}),e=at(el("p","er"),{role:"alert"}),
    f=el("form","stk",fld("Срок проекта",d),l&&l.deal&&l.deal.due?el("p","t3","Срок в сделке: "+dm(l.deal.due)+". Поставишь свой, проект сверяется с ним"):null,fld("Бюджет, ₸",b),el("p","t3","С бюджетом сверяются расходы, записанные на проект"),e,el("div","bar",at(el("button","b go","Сохранить"),{type:"submit"})));
    f.onsubmit=async ev=>{ev.preventDefault();const n=+V.b.replace(/[\s₸]/g,"").replace(",",".")||0,due=V.d?new Date(V.d+"T00:00").getTime():0;if(V.b.trim()&&!(n>0)){e.textContent="Бюджет: число больше нуля или пусто";return}const t=[due!==(p.due||0)?"Срок: "+(due?dm(due):"из сделки"):"",n!==(p.budget||0)?"Бюджет: "+(n?MT.fmt(n,"money"):"не ограничен"):""].filter(Boolean).join(". ");if(!t)return unlay(()=>{});const ok=await put(p,{due,budget:n},t);if(ok)unlay(()=>say("Сохранено"));else e.textContent="Не сохранилось. Попробуй ещё раз"};return f},()=>{})}
/* критерии: у проверок отметка сама, свои отмечает владелец */
const NC={};
function critBox(p,o){
  const own=Array.isArray(p.crit)?p.crit:[],done=o.crit.filter(c=>c.ok).length,edit1=p.status!=="cancelled"&&!p.accepted,set=(a,t)=>put(p,{crit:a},t);
  const row=(c,i)=>{const m=c.by?el("span",c.ok?"ok":c.bad?"my1":"t3",c.ok?"подтвердила проверка":c.bad?"есть замечания":"ждёт проверки"):null;
    return el("li","pjr",c.by||!edit1?el("span","",c.t):chk(c.t,!!c.ok,v=>set(own.map((x,j)=>j===i?{...x,ok:v}:x),(v?"Критерий выполнен: ":"Критерий снова открыт: ")+c.t)),m||(edit1?at(bt("Убрать",()=>set(own.filter((x,j)=>j!==i),"Критерий убран: "+c.t),"lk1"),{"aria-label":"Убрать критерий: "+c.t}):el("span",c.ok?"ok":"t3",c.ok?"выполнен":"не отмечен")))};
  let add=null;if(edit1){const i=at(inp(NC[p.id]||"",v=>NC[p.id]=v,{placeholder:"Свой критерий",maxlength:160}),{"aria-label":"Свой критерий",id:"pcr"});i.oninput=()=>NC[p.id]=i.value;add=el("form","pja",i,at(el("button","b","Добавить"),{type:"submit"}));add.onsubmit=async e=>{e.preventDefault();const t=i.value.trim();if(!t)return i.focus();i.blur();if(await set([...own,{t,ok:false}],"Новый критерий: "+t))NC[p.id]="",i.value="";else say("Не сохранилось. Попробуй ещё раз")}}
  return blk("Критерии завершения"+(o.crit.length?`, ${done} из ${o.crit.length}`:""),o.crit.length?el("ul","fl",o.crit.map(row)):el("p","t2",edit1?"Не заданы. Добавь, по чему поймёшь, что готово":"Не заданы"),add)}
/* у клиента несколько проектов: каждая оплата относится к одному из них */
function payBox(p,l){const Q=P.filter(x=>x.lead===l.id&&MT.rootOf(P,x)===x.id),a=l.deal&&Array.isArray(l.deal.pay)?l.deal.pay:[];if(Q.length<2||!a.some(x=>+x.a))return null;
  return el("div","stk2",el("p","t3","У клиента несколько проектов. Отнеси каждую оплату к своему, тогда появится прибыль"),el("ul","fl",a.map((x,i)=>+x.a?li(el("span","",MT.fmt(+x.a,"money")+(x.at?", "+dm(x.at):", без даты")),"",pickOf([["","Не отнесена"],...Q.map(q=>[q.id,pname(q)])],Q.some(q=>q.id===x.project)?x.project:"",v=>save("leads/"+l.id,{deal:{...lead(l.id).deal,pay:lead(l.id).deal.pay.map((y,j)=>j===i?{...y,project:v}:y)}}),{"aria-label":"Проект оплаты "+MT.fmt(+x.a,"money")})):null).filter(Boolean)))}
/* телефон и планшет: срок, риски и деньги строками. Этап и следующий шаг уже в «Пути» */
const hrow=(t,v,sub,go,c)=>{const x=el(go?"button":"div","phr",el("span","t2",t),el("span",c||"",v),sub?el("span","t3",sub):null);if(go){x.type="button";x.onclick=go;x.append(ic("go"))}return x};
function headRows(p,o){const shut=p.accepted||p.status==="cancelled",sp=()=>costSheet();return el("div","phs",
  hrow("Срок",o.due?dm(o.due):"Не поставлен",o.due?(live(p)?days(o.due):o.slip===null?"":slip(o)):"",shut?null:()=>planSheet(p),o.slip>0?"er":""),
  hrow("Бюджет",o.budget?MT.fmt(o.budget,"money"):"Не ограничен",o.budgetLeft===null?"":o.budgetLeft<0?"превышен на "+MT.fmt(-o.budgetLeft,"money"):"осталось "+MT.fmt(o.budgetLeft,"money"),shut?null:()=>planSheet(p),o.budgetLeft<0?"er":""),
  o.lead?hrow("Получено",MT.fmt(o.paid,"money"),o.shared?"за все проекты клиента":o.left>0?"осталось "+MT.fmt(o.left,"money"):""):null,
  o.spent===null?hrow("Расходы","Внести расход","без них прибыль не посчитать",sp):hrow("Расходы",MT.fmt(o.spent,"money"),"",sp),o.profit!==null?hrow("Прибыль",MT.fmt(o.profit,"money"),"оплаты минус расходы"):null,
  o.risk.length?null:hrow("Риски","Рисков нет"))}
/* полоса под названием */
function projectHead(root,p){
  const F=facts(),o=MT.overview(F,p),r=o.risk[0];if(mob()){draw(root,["m",p.id,p.status,p.accepted,p.budget,p.due,F.rev||0,dk()],()=>headRows(p,o),"pjm");return}
  draw(root,[p.id,p.status,p.accepted,p.crit,p.budget,p.due,p.back,Array.isArray(p.hist)?p.hist.length:0,F.rev||0,dk(),Math.floor(Date.now()/6e4),phone()],()=>el("div","kst pjs",el("div","kin",
    cell("Этап",phase(p,o),o.all?`${o.done} из ${o.all} ${pl(o.all,"шага","шагов","шагов")}`+(o.run.length>1?`, идут ${o.run.length}`:""):"",{long:1}),
    cell("Срок",o.due?dm(o.due):"",o.due?(live(p)?days(o.due):o.slip===null?"":slip(o)):"Нажми, чтобы поставить",{c:o.slip>0?"er":"",go:p.accepted||p.status==="cancelled"?null:()=>planSheet(p)}),
    live(p)||r?cell("Риск",r?r.t:"Рисков нет","",{long:1,c:r?r.lv>=3?"er":"my1":""}):null,
    live(p)?cell("Дальше",o.next?o.next.title:o.run.length?"После текущего шага":wait(p,o)?"Ждёт твоего решения":!o.all?"Проверишь план":"Шагов больше нет",o.next?NAME[o.next.agent]||"Руководитель":"",{long:1,go:o.next?step(p,o.next):null}):null,
    o.lead?cell("Получено",MT.fmt(o.paid,"money"),o.shared?"за все проекты клиента":o.left>0?"осталось "+MT.fmt(o.left,"money"):"",{}):null,
    o.profit!==null?cell("Прибыль",MT.fmt(o.profit,"money"),o.budget?(o.budgetLeft<0?"бюджет превышен на "+MT.fmt(-o.budgetLeft,"money"):"из бюджета осталось "+MT.fmt(o.budgetLeft,"money")):"расходы "+MT.fmt(o.spent,"money"),{hint:"Оплаты клиента минус расходы, записанные на проект"}):o.lead||o.spent!==null?cell("Расходы",o.spent===null?"":MT.fmt(o.spent,"money"),o.spent===null?"Внести расход":"",{go:()=>costSheet()}):null)),"pjs");
}
/* вкладка «Обзор» */
const li=(a,b,c)=>el("li","pjr",el("div","",a,b?el("p","t2 cut2",b):null),c?el("span","t3",c):null);
const list=(a,none)=>a.length?el("ul","fl",a):el("p","t2",none);
function projectOverview(root,p){
  const F=facts(),o=MT.overview(F,p),l=o.lead,td=l?F.T.filter(x=>x.lead===l.id&&!x.done):[],K=F.K.filter(k=>k.project===p.id),ev=MT.feed(F).filter(e=>e.project===p.id).slice(0,6),fl=[...(Array.isArray(p.files)?p.files:[])].length;
  draw(root,[p.id,p.status,p.accepted,p.crit,p.budget,p.due,p.back,Array.isArray(p.hist)?p.hist.length:0,F.rev||0,dk(),Math.floor(Date.now()/6e4),p.goal,window.goalOn&&goalOn(p.id)],()=>{
    const go=(t,n)=>{const b=bt(t,step(p,n),"pjb");return b},nx=l?nextOf(l):null;
    const nextQ=P.find(q=>q.from===p.id&&q.base&&q.base.why),res=nodes(p).filter(n=>["done","reused"].includes(n.status)&&n.out),H=MT.history(F,p);
    const need=[...o.block.map(n=>li(go(n.title,n),n.err||(n.hold?"На паузе: продолжить можно в «Агентах»":"Нужно решение"),NAME[n.agent])),...o.risk.filter(r=>!/^Не получилось/.test(r.t)).map(r=>li(el("span",r.lv>=3?"er":"my1",r.t)))];
    return el("div","pjo",
      el("div","stk",
        window.goalRow&&p.goal&&p.goal!==p.title?blk("Просьба",goalRow(p)):null,
        p.base&&p.base.why?blk("Почему вернул",el("p","pre",p.base.why),el("p","t3","Прошлый проект: ",lnk(p.base.title||"открыть","#projects-"+slug(p.from)))):null,
        p.returned?blk("Возвращён на доработку",p.back?el("p","pre",p.back):null,el("p","t3",dm(p.returned)+(nextQ?". Продолжение: ":""),nextQ?lnk(pname(nextQ),"#projects-"+slug(nextQ.id)):null)):null,
        need.length&&mob()||need.length>1||o.block.length?blk("Требует внимания",list(need,"")):null,
        live(p)?blk("Сейчас и дальше",list([...o.run.map(n=>li(go(n.title,n),NAME[n.agent],"идёт "+(n.t0?ago(n.t0):""))),...(o.next?[li(go(o.next.title,o.next),NAME[o.next.agent]||"Руководитель","следующий")]:[])],!o.all?"План ещё не готов":wait(p,o)?"Остальные шаги начнутся после твоего решения":"Все шаги закончены")):null,
        blk("Проверка",list(o.qa.map(n=>li(go(n.title,n),n.out||"",el("span",n.verdict==="fix"?"my1":"ok",n.verdict==="fix"?"есть замечания":"принято"))),"Проверок ещё не было"),o.first||p.rounds?el("p","t3",[o.first?`Сразу приняли ${o.firstOk} из ${o.first}`:"",p.rounds?"кругов исправлений: "+p.rounds:""].filter(Boolean).join(", ")):null),
        critBox(p,o),
        res.length?fold("pjz"+p.id,"Итоги этапов, "+res.length,()=>el("ul","fl",res.map(n=>li(go(n.title,n),n.out,NAME[n.agent]||"Руководитель")))):null,
        blk("Последние события",list(ev.map(e=>li(el("span","",(NAME[e.agent]||"Руководитель")+": "+MT.TYPES[e.type].toLowerCase()+(e.st?" «"+e.st+"»":"")),e.st?"":e.text,when(e.at))),"Событий пока нет")),
        H.length?fold("pjh"+p.id,"История решений и изменений, "+H.length,()=>el("ul","fl",H.slice(0,40).map(h=>li(el("span","",(h.who==="user"?"Ты. ":"")+h.t),"",when(h.at))))):null),
      el("div","stk",
        blk("Клиент",l?el("div","stk2",lnk(l.name,"#clients-"+slug(l.id)),kvs([["Этап",stName(l)],["Дальше",nx?nx.what+(nx.at?", "+dm(nx.at):""):""],["Срок в сделке",l.deal&&l.deal.due?dm(l.deal.due):""]]),td.length?el("ul","fl",td.slice(0,5).map(x=>li(el("span","",x.text),"",x.at?dm(x.at):""))):null):el("p","t2","Проект не связан с клиентом: деньги и срок не видны")),
        blk("Деньги",l||K.length?el("div","stk2",kvs([["Сумма сделки",o.sum?MT.fmt(o.sum,"money"):""],["Осталось",o.left>0?MT.fmt(o.left,"money"):""],["Расходы",o.spent===null?"Не внесены":MT.fmt(o.spent,"money")],["Бюджет",o.budget?MT.fmt(o.budget,"money"):""],["Рентабельность",o.profit!==null&&o.paid>0?Math.round(o.profit/o.paid*100)+"% от оплат":""]]),o.family>1?el("p","t3","Посчитано вместе с доработками этого проекта"):null,l?payBox(p,l):null,K.length?el("ul","fl",K.slice(0,5).map(k=>li(el("span","",k.text||k.kind),"",MT.fmt(k.sum,"money")))):null):el("p","t2","Свяжи проект с клиентом или внеси расход"),mob()||p.accepted||p.status==="cancelled"?null:el("div","bar",bt("Срок и бюджет",()=>planSheet(p),"b","psh"))),
        blk("Работа агентов",kvs([["Расход лимита (токены)",o.tokens?MT.fmt(o.tokens,"tok")+(o.tokLim?" из "+MT.fmt(o.tokLim,"tok"):""):""],["Время шагов",o.ms?MT.fmt(o.ms,"dur"):""],["Файлов",fl||""],["Цена","Подписка её не сообщает"]]))));
  },"pjo"+p.id);
}
/* настоящие действия: чтение, правки, команды, проверки. Источник: запись Claude Code */
function actsView(root,q={}){
  const id=[q.agent,q.project,q.step].join("|"),F=facts(),ty=TYP[id]||"",all=MT.acts(F,{...q,type:ty}),any=ty?MT.acts(F,q).length:all.length,lim=LIMA[id]||20,last=F.V.filter(v=>(!q.agent||v.agent===q.agent)&&(!q.project||v.project===q.project)&&(!q.step||v.step===q.step)).reduce((m,v)=>Math.max(m,+v.at||0),0);
  draw(root,[id,ty,lim,all.length,last,any],()=>{
    if(!any)return el("p","t2","Действия появятся, когда Claude перенесёт сюда запись работы агента: он делает это при его отчёте");
    let d="";const o=[];for(const a of all.slice(0,lim)){const t=dm(a.at);if(t!==d){d=t;o.push(el("li","fd t3",day(a.at)?"Сегодня":t))}
      const w=MT.DO[a.t],s=a.n>1?(w[1]?` ${a.n} ${pl(a.n,"раз","раза","раз")}`:`, ${a.n} ${pl(a.n,"раз","раза","раз")}`):"";
      o.push(el("li","fr",el("time","t3",hm(a.at)),el("div","",el("p","",q.agent?null:el("b","",(NAME[a.agent]||"Агент")+". "),w[0]+s,a.err?el("span","er",a.n>1?", с ошибкой":", ошибка"):null),a.files.length?el("p","t2 cut2 wfl",a.files.map(f=>f.split("/").pop()).filter((x,i,z)=>z.indexOf(x)===i).slice(0,8).join(", ")+(a.files.length>8?" и ещё "+(a.files.length-8):"")):null)))}
    return el("div","stk2",el("div","bar",pickOf([["","Все действия"],["edit","Правки файлов"],["test","Проверки"],["run","Команды"],["look","Браузер"],["read","Чтение"],["err","Ошибки"]],ty,v=>{TYP[id]=v;LIMA[id]=20;render()},{"aria-label":"Вид действия"}),el("span","t3","Записано до "+(day(last)?hm(last):dm(last)+", "+hm(last)))),
      o.length?el("ul","fl",o):el("p","t2","Таких действий нет"),all.length>lim?bt("Показать раньше",()=>{LIMA[id]=lim+40;render()},"b q"):null,
      el("p","t3",$("demo")?"Пример. В личном приложении здесь действия из записи Claude Code":"Из записи Claude Code. Тексты команд и содержимое файлов сюда не попадают"))},"act"+id);
}
document.head.append(Object.assign(document.createElement("style"),{textContent:`.pjs{border:1px solid var(--ln);border-radius:6px}.pjs .kp:last-child{border-right:0}.pjs .kin>*{flex:1 1 150px;align-content:start;gap:1px;padding:8px 16px;min-height:0}.pjs .kin>.kp:first-child{padding-left:16px}.pjs .kp>span{font-size:var(--f5);line-height:18px}.pjs .kp>b{font-size:var(--f3);line-height:20px;font-weight:600;font-variant-numeric:tabular-nums}.pjs .kp>b.wlg{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.pjs .er{color:var(--er)}.pjr .ok{color:var(--ok)}.phs{border:1px solid var(--ln);border-radius:14px;overflow:hidden}.phr{display:grid;grid-template-columns:88px minmax(0,1fr) auto;gap:0 12px;align-items:center;width:100%;min-height:52px;padding:6px 14px;border:0;border-bottom:1px solid var(--ln);background:none;color:inherit;font:inherit;text-align:left;font-variant-numeric:tabular-nums}.phr:last-child{border-bottom:0}.phr>:nth-child(2){font-weight:500}.phr>.t3{grid-column:2;line-height:18px}.phr>.ic{grid-column:3;grid-row:1;width:18px;height:18px;color:var(--t3)}button.phr:active{background:var(--on)}
.pjo{display:grid;grid-template-columns:minmax(0,760px) minmax(0,480px);gap:28px 48px;align-items:start}.pjr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;align-items:baseline;padding:10px 0;border-top:1px solid var(--ln)}.pjr:first-child{border-top:0}.pjr p{margin:0}.pja{display:flex;gap:8px;margin-top:8px}.pja input{flex:1;min-width:0}.fxl{list-style:none;margin:0;padding:0}.fxl .ck{align-items:flex-start;padding:6px 0}.fxl input{margin-top:3px;flex:none}.pjr .ck{min-height:0}.pjr select{width:auto;max-width:220px}.pjb{border:0;background:none;padding:0;font:inherit;color:inherit;text-align:left;font-weight:500}.pjb:hover{text-decoration:underline;text-underline-offset:3px}.wfl{overflow-wrap:anywhere}
@media(max-width:1199px){.pjo{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px}.pjb{min-height:44px}}@media(max-width:899px){.pjo{grid-template-columns:minmax(0,1fr)}}@media(max-width:699px){.pjs .t3.cut{white-space:normal}.pjs .kin{grid-template-columns:1fr 1fr}.pjs{border:0}}`}));
Object.assign(window,{projectHead,projectOverview,actsView});
}
