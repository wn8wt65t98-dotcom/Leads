/* Пульт агентов: команда, лента событий, карточка агента с указаниями. Состояния показывает только по отметкам в базе: их ставит Claude после настоящего действия */
{
const MT=window.Metrics,DR={},CF={},FL={a:"",p:"",t:"",lim:60},LIM={};let vw="team";
const KIND={say:"Указание",after:"Задача после шага",status:"Вопрос о состоянии",pause:"Пауза",resume:"Продолжить",stop:"Остановить",retry:"Повторить шаг",assign:"Передать другому",prio:"Приоритет"};
const OS={unsent:["er","Не отправлено"],sent:["","Отправлено"],seen:["","Прочитано"],work:["tx","Выполняется"],done:["ok","Готово"],refused:["er","Нельзя"],error:["er","Ошибка"]};
const HOLD=n=>!!n.hold&&["planned","ready"].includes(n.status),NEW=n=>["planned","ready","waiting"].includes(n.status);
const LIVE=["new","planning","planned","review","running","paused","needs"];
/* все шаги агента в живых проектах: сначала идущий, затем ближайшие, затем сделанные */
const mine=id=>P.filter(p=>LIVE.includes(p.status)).flatMap(p=>nodes(p).filter(n=>n.agent===id).map(n=>({p,n}))).sort((a,b)=>rank(a.n)-rank(b.n));
const rank=n=>n.status==="running"?0:n.status==="failed"?1:n.status==="ready"?2:NEW(n)?3:4,PK={};
const pick=id=>{const l=mine(id);return l.find(x=>x.p.id+"/"+x.n.id===PK[id])||l[0]||null};
const nst=n=>HOLD(n)?"на паузе":NS[n.status]||String(n.status||"");
const same=(o,x)=>o.project===x.p.id&&o.step===x.n.id;

/* что сейчас можно сделать с шагом: [вид, подпись, причина запрета] */
function can(x,id){
  const n=x&&x.n,s=n&&n.status,run=s==="running";
  return[
    ["status","Спросить состояние",x||["working","rework","lost","blocked"].includes(state(id))?"":"Агент сейчас ничего не делает"],
    HOLD(n||{})?["resume","Продолжить",""]:["pause","Пауза",!x?"Нет шага":run?"Шаг уже идёт: его можно остановить или дополнить указанием":NEW(n)?"":"Шаг уже закончен"],
    ["stop","Остановить",!x?"Нет шага":run||NEW(n)?"":"Шаг уже закончен"],
    ["retry","Повторить шаг",!x?"Нет шага":run?"Шаг ещё идёт":n.kind==="check"&&n.verdict==="fix"?"Замечания уходят в исправление, проверка повторится сама":["done","failed"].includes(s)?"":"Шаг ещё не начинался"],
    ["assign","Передать другому",!x?"Нет шага":run?"Сначала останови шаг":NEW(n)?"":"Шаг уже закончен"],
    ["prio","Приоритет",!x?"Нет шага":NEW(n)?"":"Меняется только до начала шага"]];
}
const WARN={stop:n=>n.status==="running"?"Claude остановит агента. Сделанное останется в файлах, но итога шага не будет, расход засчитается. Шаг встанет на паузу":"Шаг не будет выполнен. Шаги, которым нужен его итог, тоже не начнутся",assign:()=>"Шаг сделает другой агент. Прежний его не получит",retry:()=>"Агент сделает шаг заново. Прошлый итог сохранится, проверки после него пройдут ещё раз"};
async function give(id,kind,x,o={}){
  const r=await order({kind,to:id,project:x?x.p.id:"",step:x?x.n.id:"",text:o.text||"",value:o.value===undefined?"":o.value});
  if(!r)say("Указание не сохранилось. Текст остался в поле");else if(r==="sent")say("Отправлено: "+KIND[kind].toLowerCase());else say("Сохранено, но не отправлено: Claude Code не отвечает");
  return r;
}
/* ---------- указания ---------- */
function orderRow(o,full){
  const s=MT.orderState(o),[c,t]=OS[s],idx={sent:1,seen:2,work:3,done:4}[s]||0,at0={sent:o.sent>1?o.sent:o.at,seen:o.seenAt,work:o.startAt,done:o.doneAt}[s]||o.at,late=s==="sent"&&Date.now()-(o.sent>1?o.sent:o.at)>12e4;
  const seg=el("div","osg",[1,2,3,4].map(i=>el("i",i<=idx?(s==="done"?"ok":"on"):"")));seg.setAttribute("aria-hidden","true");
  const head=o.kind==="say"||o.kind==="after"?String(o.text||KIND[o.kind]):KIND[o.kind]+(o.value!==""&&o.value!==undefined?": "+(NAME[o.value]||o.value):"");
  return el("li","orr",el("p",full?"pre":"cut2",head),["unsent","refused","error"].includes(s)?null:seg,el("p","hd",el("span",c||"t2",t+(s==="unsent"?"":" "+when(at0))),full&&NAME[o.to]?el("span","t3",NAME[o.to]):null),
    late?el("p","t3","Пока не прочитано. Возможно, сессия Claude Code закрыта: открой её, и указание дойдёт"):null,o.result?el("p","t2 pre",String(o.result)):null,o.refused?el("p","t2 pre",String(o.refused)):null,o.error?el("p","t2 pre",String(o.error)):null,
    s==="unsent"?el("div","bar",bt("Отправить ещё раз",async e=>{const b=e&&e.currentTarget;if(b)b.disabled=true;const r=await reorder(o);say(r==="sent"?"Отправлено":"Не отправлено: Claude Code не отвечает");if(b)b.disabled=false},"b","or"+o.id)):null,
    s==="refused"&&arr(o.offer).length?el("div","bar",arr(o.offer).filter(k=>KIND[k]).map(k=>bt(k==="after"?"Поставить задачей после шага":KIND[k],()=>{if(o.offerAt)return;const p=P.find(p=>p.id===o.project),n=p&&nodes(p).find(n=>n.id===o.step);give(o.to,k,n?{p,n}:null,{text:o.text})},"b"))):null);
}
/* ---------- лента ---------- */
const evRow=(e,own)=>{const x=el("li","fr",el("time","t3",hm(e.at)),el("div","",el("p","",own?null:el("b","",(NAME[e.agent]||"Руководитель")+". "),el("span",{error:"er",fix:"my1",ok:"ok",done:"ok"}[e.type]||"t2",MT.TYPES[e.type]),e.st?": "+e.st:""),e.text&&!["start","again"].includes(e.type)?el("p","t2 cut2",e.text):null,e.project&&e.pt?lnk(e.pt,"#projects-"+slug(e.project),"t3"):null));const l=x.querySelector("a");if(l&&e.step)l.onclick=()=>{goSel=e.step};return x};
function feedList(l,own){const o=[];let d="";for(const e of l){const t=dm(e.at);if(t!==d){d=t;o.push(el("li","fd t3",day(e.at)?"Сегодня":t))}o.push(evRow(e,own))}return el("ul","fl",o)}
function feedView(root){
  const F=facts(),R=rng(),all=MT.feed(F).filter(e=>e.at>=R.from&&e.at<R.to&&(!FL.a||e.agent===FL.a)&&(!FL.p||e.project===FL.p)&&(!FL.t||e.type===FL.t)),top=all.slice(0,FL.lim),set=(k,v)=>{FL[k]=v;FL.lim=60;render()};
  draw(slot(root,"ff"),[F.P.length],()=>el("div","flt",pickOf([["","Все агенты"],...ORD.map(i=>[i,NAME[i]])],FL.a,v=>set("a",v),{"aria-label":"Агент"}),pickOf([["","Все проекты"],...F.P.map(p=>[p.id,pname(p)])],FL.p,v=>set("p",v),{"aria-label":"Проект"}),pickOf([["","Все события"],...Object.entries(MT.TYPES)],FL.t,v=>set("t",v),{"aria-label":"Вид события"}),pickOf(MT.PERIODS.filter(x=>x[0]!=="own"||R.id==="own"),R.id,v=>{setPeriod(v);FL.lim=60;render()},{"aria-label":"Период"})),"ff");
  draw(slot(root,"fb"),[FL,all.length,top.map(e=>[e.at,e.type,e.agent])],()=>[el("p","t3","Показано то, что агенты и Claude записали: начало, итог, замечания, ошибки, твои указания. Каждый открытый файл и команду Claude Code сюда не передаёт"),top.length?feedList(top):el("p","t2","За этот период событий нет"),all.length>top.length?bt("Показать раньше",()=>{FL.lim+=60;render()},"b"):null]);
}
/* ---------- карточка агента ---------- */
function form(id,root){
  draw(root,[id,!!pick(id)],()=>{
    const d=DR[id]??={t:"",k:"say"},x0=pick(id),t=at(inp(d.t,()=>{},{rows:3,maxlength:2000,placeholder:"Что изменить или сделать"}),{id:"ci-"+id,"aria-label":"Указание агенту"}),e=at(el("p","er"),{role:"alert"}),b=at(el("button","b go","Отправить"),{type:"submit"}),
      seg=el("div","seg cseg",...[["say","Сейчас"],["after","После шага"]].map(([k,n])=>{const q=bt(n,()=>{d.k=k;for(const y of seg.children)y.setAttribute("aria-pressed",String(y===q));hint()});return at(q,{"aria-pressed":String(d.k===k),disabled:k==="after"&&!x0?"":null})})),hn=el("p","t3");
    const hint=()=>{const x=pick(id);hn.textContent=!x?"Шага в работе нет: Claude получит задание и решит, как его запустить":d.k==="after"?"Станет отдельным шагом сразу после выбранного":x.n.status==="running"?"Агент прочтёт между своими действиями, не посреди команды":NEW(x.n)?"Добавится к заданию, когда шаг начнётся":"Шаг уже закончен: Claude предложит повторить его или поставить новую задачу"};hint();
    t.oninput=()=>{d.t=t.value};let busy1=false;
    const f=el("form","stk2 cif",el("h3","","Дать указание"),seg,t,hn,e,el("div","bar",b));
    f.onsubmit=async ev=>{ev.preventDefault();const x=t.value.trim();if(!x){e.textContent="Напиши, что сделать";t.focus();return}if(busy1)return;busy1=true;b.disabled=true;e.textContent="";const r=await give(id,d.k,pick(id),{text:x});if(r&&t.value.trim()===x){t.value="";d.t=""}busy1=false;b.disabled=false};
    return f},"cif"+id);
}
function agentPanel(id){const r=el("div","cpn");paintPanel(r,id);return r}
function paintPanel(r,id){
  const F=facts(),a=A[id]||{},s=state(id),l=mine(id),x=pick(id),ag=MT.agent(F,id,MT.range("30")),os=F.O.filter(o=>o.to===id).sort((p,q)=>(q.at||0)-(p.at||0)),ord=LIM[id]||3,wait=x&&os.find(o=>same(o,x)&&["pause","resume","stop","retry","assign","prio"].includes(o.kind)&&["sent","seen","work"].includes(MT.orderState(o)));
  if(r.dataset.id!==id){r.dataset.id=id;r.replaceChildren();CF[id]=""}
  draw(slot(r,"h","stk2"),[id,a.task,s,a.at,l.map(y=>[y.p.id,y.n.id,y.n.status,y.n.hold]),PK[id],CF[id],wait&&[wait.id,MT.orderState(wait)],said[id]===a.at,ago(a.at)],()=>{
    const step=x?el("div","cst",l.length>1?pickOf(l.slice(0,30).map(y=>[y.p.id+"/"+y.n.id,`${y.n.title}, ${nst(y.n)}`]),x.p.id+"/"+x.n.id,v=>{PK[id]=v;CF[id]="";render()},{"aria-label":"Шаг"}):el("p","",el("b","",x.n.title)),el("p","t2",lnk(pname(x.p),"#projects-"+slug(x.p.id)),` · ${nst(x.n)}`+(x.n.status==="running"&&x.n.t0?", идёт "+ago(x.n.t0):"")+(x.n.model?` · ${x.n.model}`:"")+(x.n.runs>1?` · попытка ${x.n.runs}`:"")),steps(a).length&&x.n.status==="running"?el("p","",steps(a).at(-1)):null,x.n.err&&x.n.status!=="done"?el("p","er",x.n.err):null):el("p","t2",s==="idle"?"Сейчас без шага в проектах":String(a.task||""));
    const list=can(x,id),main=list.filter(y=>!y[2]).slice(0,3),rest=list.filter(y=>!main.includes(y)),go=k=>{if(WARN[k]||k==="prio"){CF[id]=CF[id]===k?"":k;render()}else give(id,k,x)};
    const btn=y=>at(bt(y[1],()=>go(y[0]),"b","cc"+y[0]+id),{disabled:y[2]||wait?"":null,"aria-expanded":WARN[y[0]]||y[0]==="prio"?String(CF[id]===y[0]):null});
    return[["ask","blocked"].includes(s)?el("div","cq1",el("p","my1",String(a.task||"")),ansBox(id,a)):null,step,
      el("div","bar",main.map(btn)),wait?el("p","t2",`«${KIND[wait.kind]}»: ${OS[MT.orderState(wait)][1].toLowerCase()}. Состояние шага изменится, когда Claude это сделает`):null,
      CF[id]&&x?confirm1(id,CF[id],x):null,rest.length?fold("cr"+id,"Другие действия",()=>el("ul","crs",rest.map(y=>el("li","",btn(y),y[2]?el("span","t3",y[2]):null)))):null]},"h"+id);
  form(id,slot(r,"f"));
  draw(slot(r,"o"),[os.slice(0,ord+1),ord,Math.floor(Date.now()/6e4)],()=>os.length?blk("Указания",el("ul","fl",os.slice(0,ord).map(o=>orderRow(o))),os.length>ord?bt("Показать ещё",()=>{LIM[id]=ord+10;render()},"b q"):null):null);
  const fe=MT.feed(F).filter(e=>e.agent===id&&e.type!=="order").slice(0,LIM["f"+id]||8);
  draw(slot(r,"l"),[fe.map(e=>[e.at,e.type])],()=>blk("Лента",fe.length?feedList(fe,1):el("p","t2","Записей пока нет"),fe.length>=(LIM["f"+id]||8)?bt("Показать раньше",()=>{LIM["f"+id]=(LIM["f"+id]||8)+20;render()},"b q"):null));
  const fs=F.steps.filter(n=>n.agent===id),out=arr(fs).filter(n=>n.out).sort((p,q)=>(q.t1||0)-(p.t1||0)).slice(0,5);
  draw(slot(r,"s"),[ag,out.map(n=>[n.project,n.id,n.t1]),id],()=>[blk("За 30 дней",kvs([["Запусков",ag.runs||"Не было"],["Успешных",ag.ok===null?(ag.runs?"Мало данных":""):MT.fmt(ag.ok,"pct")],["Ошибок",ag.errors||""],["Среднее время",ag.ms===null?"":MT.fmt(ag.ms,"dur")],["Токены",ag.tokens===null?"":MT.fmt(ag.tokens,"tok")],["В очереди шагов",ag.queue||""]])),
    out.length?blk("Последние итоги",el("ul","fl",out.map(n=>{const k=lnk(n.title||n.id,"#projects-"+slug(n.project));k.onclick=()=>{goSel=n.id};return el("li","orr",el("p","hd",k,el("span","t3",when(n.t1))),el("p","t2 cut2",String(n.out)))}))):null,blk("Чем занимается",el("p","t2",ROLE[id]||""))]);
}
function confirm1(id,k,x){
  const stop=()=>{CF[id]="";render()},ok=(v)=>{CF[id]="";give(id,k,x,{value:v});render()};
  if(k==="prio"){const s=pickOf([["1","Высокий"],["5","Обычный"],["9","Низкий"]],String(near(x.n)),()=>{},{"aria-label":"Приоритет",id:"cpv"});return el("div","cfm",s,el("div","bar",bt("Изменить",()=>ok(+s.value),"b go"),bt("Не менять",stop,"b q")))}
  if(k==="assign"){const s=pickOf([["","Кому передать"],...ORD.slice(1).filter(i=>i!==id).map(i=>[i,NAME[i]])],"",()=>{b.disabled=!s.value},{"aria-label":"Кому передать"}),b=bt("Передать",()=>s.value&&ok(s.value),"b go");b.disabled=true;return el("div","cfm",el("p","",WARN.assign()),s,el("div","bar",b,bt("Не передавать",stop,"b q")))}
  return el("div","cfm",el("p","",WARN[k](x.n)),el("div","bar",bt(KIND[k],()=>ok(""),k==="stop"?"b bad":"b go","cy"+k),bt(k==="stop"?"Не останавливать":"Не повторять",stop,"b q")));
}
/* ---------- раздел ---------- */
function agentsView(){
  const root=$("al"),F=facts(),now=Date.now(),R=MT.range("7"),k=id=>MT.kpi(id,F,R,now),run=ORD.filter(i=>["working","rework"].includes(state(i))),lost=ORD.filter(i=>state(i)==="lost"),ask=k("approve"),c=aid||[...ORD.slice(1)].sort((a,b)=>ro(a)-ro(b))[0],q=ORD.reduce((s,i)=>s+mine(i).filter(y=>NEW(y.n)).length,0),err=k("errors"),tok1=k("tokens");
  draw(slot(root,"n"),[run.length,lost.length,ask.v,q,err.v,tok1.v],()=>el("dl","csm",[["Работают",run.length],["Ждут тебя",ask.v,ask.v?"my1":""],["Нет вестей",lost.length],["Шагов в очереди",q],["Ошибки за 7 дней",err.v,err.v?"er":""],["Токены за 7 дней",MT.fmt(tok1.v,"tok")]].map(([t,v,x])=>el("div","",el("dt","t2",t),el("dd",x||"",String(v))))));
  draw(slot(root,"t"),vw,()=>at(el("div","atb",[["team","Команда"],["feed","Лента событий"]].map(([i,t])=>at(bt(t,()=>{vw=i;render()},"","cv"+i),{"aria-pressed":String(vw===i)}))),{role:"group","aria-label":"Вид"}));
  const a=slot(root,"a"),b=slot(root,"b");a.hidden=vw!=="team";b.hidden=vw!=="feed";
  if(vw==="feed")feedView(b);else teamTable(a,F,c);
  $("ad").classList.toggle("cad",true);let w=slot($("ad"),"p","cpn");draw(slot(w,"tt"),[c,state(c)],()=>el("div","hd",el("h2","",NAME[c]),mst1(state(c))));const p=slot(w,"pp");paintPanel(p,c);
}
const ro=i=>["ask","blocked","lost","working","rework","done","idle"].indexOf(state(i));
const mst1=s=>el("span","t2",["ask","blocked"].includes(s)?el("span","dot"):null,ST[s]);
function teamTable(r,F,c){
  const G=MT.range("30"),rows=ORD.slice(1).map(id=>{const x=mine(id).find(y=>y.n.status==="running")||null;return{id,name:NAME[id],role:ROLE[id],st:state(id),task:x?x.n.title:state(id)==="idle"?"":String((A[id]||{}).task||""),proj:x?pname(x.p):"",model:x?x.n.model:"",at:(A[id]||{}).at||0,...MT.agent(F,id,G)}}),ms=v=>v===null?"":MT.fmt(v,"dur");
  Table(r,{id:"agents",key:x=>x.id,rows,state:"ready",href:x=>"#agents-"+x.id,current:c,cols:[
    {k:"name",t:"Агент",w:170,get:x=>x.name},{k:"st",t:"Состояние",w:120,get:x=>ro(x.id),cell:x=>mst1(x.st),filter:"set",opts:[...new Set(rows.map(x=>x.st))].map(s=>[ro(rows.find(x=>x.st===s).id),ST[s]]),csv:x=>ST[x.st]},
    {k:"task",t:"Задача",w:240,get:x=>x.task},{k:"proj",t:"Проект",w:170,hide:true,get:x=>x.proj},{k:"model",t:"Модель",w:90,hide:true,get:x=>x.model},{k:"queue",t:"В очереди",w:90,num:true,get:x=>x.queue},
    {k:"runs",t:"Запусков",w:90,num:true,hint:"За 30 дней",get:x=>x.runs},{k:"ok",t:"Успешных",w:100,num:true,hint:"Доля запусков без ошибки за 30 дней, от трёх запусков",get:x=>x.ok,cell:x=>x.ok===null?(x.runs?"Мало данных":""):MT.fmt(x.ok,"pct")},{k:"errors",t:"Ошибок",w:80,num:true,get:x=>x.errors},
    {k:"ms",t:"Среднее время",w:120,num:true,get:x=>x.ms,cell:x=>ms(x.ms)},{k:"tokens",t:"Токены",w:100,num:true,hint:"За 30 дней. Подписка не сообщает цену в деньгах",get:x=>x.tokens,cell:x=>x.tokens===null?"":MT.fmt(x.tokens,"tok")},{k:"last",t:"Последний запуск",w:140,get:x=>x.last,cell:x=>when(x.last)}],
    views:[{id:"all",t:"Все"},{id:"busy",t:"Заняты",f:x=>["working","rework","ask","blocked","lost"].includes(x.st)},{id:"need",t:"Требуют внимания",f:x=>["ask","blocked","lost"].includes(x.st)||x.errors>0}],empty:"Агентов нет"});
}
document.head.append(Object.assign(document.createElement("style"),{textContent:`.csm{display:flex;flex-wrap:wrap;margin:0;padding:0 var(--pad);border-bottom:1px solid var(--ln)}.csm>div{padding:10px 20px 10px 0;margin-right:20px;border-right:1px solid var(--ln)}.csm>div:last-child{border:0}.csm dt{font-size:var(--f5)}.csm dd{margin:0;font-size:var(--f2);line-height:26px;font-weight:600;font-variant-numeric:tabular-nums}
#al [data-s=t]{padding:0 var(--pad)}#al [data-s=a],#al [data-s=b]{padding:12px var(--pad)}.cpn{display:grid;gap:20px;align-content:start}.cst{display:grid;gap:4px}.my1{color:var(--my)}.crs{display:grid;gap:8px;margin-top:8px}.crs li{display:grid;gap:4px;justify-items:start}.cfm{border:1px solid var(--bd);border-radius:6px;padding:12px;display:grid;gap:10px}.b.bad{color:var(--er);border-color:var(--er)}
.cseg{width:fit-content}.cif textarea{width:100%}.fl{margin:0;padding:0;list-style:none}.orr{padding:10px 0;border-top:1px solid var(--ln);display:grid;gap:6px}.orr:first-child{border-top:0;padding-top:0}.osg{display:grid;grid-template-columns:repeat(4,1fr);gap:3px;max-width:240px}.osg i{height:3px;background:var(--ln)}.osg i.on{background:var(--t2)}.osg i.ok{background:var(--ok)}
.fr{display:grid;grid-template-columns:48px 1fr;gap:8px;padding:8px 0;border-top:1px solid var(--ln)}.fr time{font-variant-numeric:tabular-nums}.fd{padding:12px 0 6px}.fr .ok,.orr .ok{color:var(--ok)}
@media(min-width:1200px){#agents.cols{grid-template-columns:minmax(0,1fr) 400px}#agents .ls{border-right:1px solid var(--ln)}}@media(min-width:1800px){#agents.cols{grid-template-columns:minmax(0,1fr) 460px}}`}));
VIEW.agents=agentsView;window.agentPanel=agentPanel;window.paintAgent=paintPanel;window.feedView=feedView;window.orderRow=orderRow;
}
