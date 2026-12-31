/* Пульт агентов: команда, лента событий, карточка агента с указаниями. Состояния показывает только по отметкам в базе: их ставит Claude после настоящего действия */
{
const MT=window.Metrics,DR={},CF={},FT={},FL={a:"",p:"",t:"",lim:60},LIM={};
const KIND={say:"Указание",after:"Задача после шага",status:"Вопрос о состоянии",pause:"Пауза",resume:"Продолжить",stop:"Остановить",retry:"Повторить шаг",assign:"Передать другому",prio:"Приоритет"};
const OS={unsent:["er","Не отправлено"],sent:["","Отправлено"],seen:["","Прочитано"],work:["tx","Выполняется"],done:["ok","Готово"],refused:["er","Нельзя"],error:["er","Ошибка"]};
const HOLD=n=>!!n.hold&&["planned","ready"].includes(n.status),NEW=n=>["planned","ready","waiting"].includes(n.status);
const LIVE=["new","planning","planned","review","running","paused","needs"];
/* все шаги агента в живых проектах: сначала идущий, затем ближайшие, затем сделанные */
const mine=id=>P.filter(p=>LIVE.includes(p.status)).flatMap(p=>nodes(p).filter(n=>n.agent===id).map(n=>({p,n}))).sort((a,b)=>rank(a.n)-rank(b.n));
const rank=n=>n.status==="running"?0:n.status==="failed"?1:n.status==="ready"?2:NEW(n)?3:4,PK={};
const pick=id=>{const l=mine(id);return l.find(x=>x.p.id+"/"+x.n.id===PK[id])||l[0]||null};
const nst=n=>HOLD(n)?"на паузе":n.kind==="check"&&n.verdict==="fix"&&["done","failed"].includes(n.status)?"есть замечания":NS[n.status]||String(n.status||"");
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
const WARN={stop:n=>n.status==="running"?"Claude остановит агента. Сделанное останется в файлах, но итога шага не будет, расход засчитается. Шаг встанет на паузу":"Шаг не будет выполнен, следующие шаги пойдут без его итога",assign:()=>"Шаг сделает другой агент. Прежний его не получит",retry:()=>"Агент сделает шаг заново. Прошлый итог сохранится, проверки после него пройдут ещё раз"};
async function give(id,kind,x,o={}){
  const r=await order({kind,to:id,project:x?x.p.id:"",step:x?x.n.id:"",text:o.text||"",value:o.value===undefined?"":o.value});
  if(!r)say("Указание не сохранилось. Текст остался в поле");else if(r==="sent")say("Отправлено: "+KIND[kind].toLowerCase());else say("Сохранено, но не отправлено: Claude Code не отвечает");
  return r;
}
/* ---------- указания ---------- */
/* ответ на «Нельзя» и «Ошибка» даётся один раз: пока отправляется, кнопки закрыты, после отправки у исходной записи стоит offerAt */
const OB=new Set(),OF={};
const again=async(o,k,x={})=>{
  if(OB.has(o.id)||o.offerAt)return false;OB.add(o.id);render();
  const r=await order({kind:k,to:o.to,project:o.project||"",step:o.step||"",text:o.text||"",value:x.value??""});
  if(r){o.offerAt=Date.now();await save("orders/"+o.id,{offerAt:o.offerAt})}
  OB.delete(o.id);say(!r?"Указание не сохранилось. Нажми ещё раз":r==="sent"?"Отправлено: "+KIND[k].toLowerCase():"Сохранено, но не отправлено: Claude Code не отвечает");render();return r;
};
const offer=(o,k)=>{
  const p=P.find(p=>p.id===o.project),n=p&&nodes(p).find(n=>n.id===o.step);
  if(n&&WARN[k]){PK[o.to]=p.id+"/"+n.id;CF[o.to]=k;OF[o.to]={o,k};location.hash="agents-"+o.to;render()}else again(o,k);
};
function orderRow(o,full){
  const s=MT.orderState(o),[c,t]=OS[s],idx={sent:1,seen:2,work:3,done:4}[s]||0,at0={sent:o.sent>1?o.sent:o.at,seen:o.seenAt,work:o.startAt,done:o.doneAt}[s]||o.at,late=s==="sent"&&Date.now()-(o.sent>1?o.sent:o.at)>12e4;
  const seg=el("div","osg",[1,2,3,4].map(i=>el("i",i<=idx?(s==="done"?"ok":"on"):"")));seg.setAttribute("aria-hidden","true");
  const head=o.kind==="say"||o.kind==="after"?String(o.text||KIND[o.kind]):KIND[o.kind]+(o.value!==""&&o.value!==undefined?": "+(NAME[o.value]||o.value):"");
  return el("li","orr",el("p",full?"pre":"cut2",head),["unsent","refused","error"].includes(s)?null:seg,el("p","hd",mst(c,t+(s==="unsent"?"":" "+when(at0))),full&&NAME[o.to]?el("span","t3",NAME[o.to]):null),
    late?el("p","t3","Пока не прочитано. Возможно, сессия Claude Code закрыта: открой её, и указание дойдёт"):null,o.result?el("p","t2 pre",String(o.result)):null,o.refused?el("p","t2 pre",String(o.refused)):null,o.error?el("p","t2 pre",String(o.error)):null,
    s==="unsent"?el("div","bar",bt("Отправить ещё раз",async e=>{const b=e&&e.currentTarget;if(b)b.disabled=true;const r=await reorder(o);say(r==="sent"?"Отправлено":"Не отправлено: Claude Code не отвечает");if(b)b.disabled=false},"b","or"+o.id)):null,
    s==="refused"&&!o.offerAt&&arr(o.offer).length?el("div","bar",arr(o.offer).filter(k=>KIND[k]).map(k=>at(bt(k==="after"?"Поставить задачей после шага":KIND[k],()=>offer(o,k),"b","oo"+k+o.id),{disabled:OB.has(o.id)?"":null}))):null,
    s==="error"&&!o.offerAt?el("div","bar",at(bt("Повторить",()=>again(o,o.kind,{value:o.value}),"b","oe"+o.id),{disabled:OB.has(o.id)?"":null})):null,
    o.offerAt&&["refused","error"].includes(s)?el("p","t3","Отправлено новым указанием "+when(o.offerAt)):null);
}
/* вмешательства в один шаг: те же записи, что в карточке агента */
window.stepOrders=(p,s)=>{const l=facts().O.filter(o=>o.project===p&&o.step===s).sort((a,b)=>(b.at||0)-(a.at||0));return l.length?blk("Твои указания",el("ul","fl",l.slice(0,8).map(o=>orderRow(o,true)))):null};
/* ---------- лента ---------- */
const evRow=(e,own)=>{const x=el("li","fr",el("time","t3",hm(e.at)),el("div","",el("p","",own?null:el("b","",(NAME[e.agent]||"Руководитель")+". "),el("span",{error:"er",acterr:"er",fix:"my1",ok:"ok",done:"ok"}[e.type]||"t2",MT.TYPES[e.type]),e.st?": "+e.st:""),e.text&&!["start","again"].includes(e.type)?el("p","t2 cut2",e.text):null,e.project&&e.pt?lnk(e.pt,"#projects-"+slug(e.project),"t3"):null));const l=x.querySelector("a");if(l&&e.step)l.onclick=()=>{goSel=e.step};return x};
function feedList(l,own){const o=[];let d="";for(const e of l){const t=dm(e.at);if(t!==d){d=t;o.push(el("li","fd t3",day(e.at)?"Сегодня":t))}o.push(evRow(e,own))}return el("ul","fl",o)}
function feedView(root){
  const F=facts(),R=rng(),all0=MT.feed(F,true).filter(e=>e.at>=R.from&&e.at<R.to&&(!FL.a||e.agent===FL.a)&&(!FL.p||e.project===FL.p)),all=all0.filter(e=>(!FL.t||(FL.t==="-act"?!/^act/.test(e.type):e.type===FL.t))&&(!FL.s||e.st===FL.s)),sts=[...new Set(all0.map(e=>e.st).filter(Boolean))].sort(),top=all.slice(0,FL.lim),set=(k,v)=>{FL[k]=v;FL.lim=60;render()};
  const nf=[FL.a,FL.p,FL.s,FL.t].filter(Boolean).length;draw(slot(root,"ff"),[F.P.length,sts,nf],()=>fold("ffl","Отбор"+(nf?", включено "+nf:""),()=>el("div","ffl",pickOf([["","Все агенты"],...ORD.map(i=>[i,NAME[i]])],FL.a,v=>set("a",v),{"aria-label":"Агент"}),pickOf([["","Все проекты"],...F.P.map(p=>[p.id,pname(p)])],FL.p,v=>set("p",v),{"aria-label":"Проект"}),pickOf([["","Все шаги"],...[...new Set([...sts,FL.s].filter(Boolean))].map(x=>[x,x])],FL.s||"",v=>set("s",v),{"aria-label":"Шаг"}),pickOf([["","Все события"],["-act","Без действий"],...Object.entries(MT.TYPES)],FL.t,v=>set("t",v),{"aria-label":"Вид события"}),pickOf(MT.PERIODS.filter(x=>x[0]!=="own"||R.id==="own"),R.id,v=>{setPeriod(v);FL.lim=60;render()},{"aria-label":"Период"}))),"ff");
  draw(slot(root,"fb"),[FL,all.length,top.map(e=>[e.at,e.type,e.agent])],()=>[el("p","t3","Начало и итог шагов, замечания, твои указания и действия агентов из записи Claude Code"),top.length?feedList(top):el("p","t2","За этот период событий нет"),all.length>top.length?bt("Показать раньше",()=>{FL.lim+=60;render()},"b"):null]);
}
/* ---------- карточка агента ---------- */
function form(id,root){
  draw(root,[id,!!pick(id)],()=>{
    const d=DR[id]??={t:"",k:"say"},x0=pick(id),t=at(inp(d.t,()=>{},{rows:2,maxlength:2000,placeholder:"Что изменить или сделать"}),{id:"ci-"+id,"aria-label":"Указание агенту"}),e=at(el("p","er"),{role:"alert"}),b=at(el("button","b go","Отправить"),{type:"submit"}),
      seg=el("div","seg cseg",...[["say","Сейчас"],["after","После шага"]].map(([k,n])=>{const q=bt(n,()=>{d.k=k;for(const y of seg.children)y.setAttribute("aria-pressed",String(y===q));hint()});return at(q,{"aria-pressed":String(d.k===k),disabled:k==="after"&&!x0?"":null})})),hn=el("p","t3");
    const hint=()=>{const x=pick(id);hn.textContent=!x?"Шага в работе нет: Claude получит задание и решит, как его запустить":d.k==="after"?"Станет отдельным шагом сразу после выбранного":x.n.status==="running"?"Агент прочтёт между своими действиями, не посреди команды":NEW(x.n)?"Добавится к заданию, когда шаг начнётся":"Шаг уже закончен: Claude предложит повторить его или поставить новую задачу"};hint();
    const fit=()=>{t.style.height="auto";t.style.height=Math.min(140,Math.max(56,t.scrollHeight+2))+"px"};t.oninput=()=>{d.t=t.value;fit()};let busy1=false,w0=0;new ResizeObserver(()=>{if(t.offsetWidth!==w0){w0=t.offsetWidth;if(w0)fit()}}).observe(t);
    const f=el("form","stk2 cif",el("h3","","Дать указание"),t,el("div","bar cir",seg,b),hn,e);
    f.onsubmit=async ev=>{ev.preventDefault();const x=t.value.trim();if(!x){e.textContent="Напиши, что сделать";t.focus();return}if(busy1)return;busy1=true;b.disabled=true;e.textContent="";const r=await give(id,d.k,pick(id),{text:x});if(r&&t.value.trim()===x){t.value="";d.t="";fit()}busy1=false;b.disabled=false};
    return f},"cif"+id);
}
const chkSeg=(o,v,f)=>at(seg(o,v,f,"Что показать"),{class:"seg cseg"});
function agentPanel(id){const r=el("div","cpn");paintPanel(r,id);return r}
function paintPanel(r,id){
  const F=facts(),a=A[id]||{},s=state(id),l=mine(id),x=pick(id),ag=MT.agent(F,id,MT.range("30")),os=F.O.filter(o=>o.to===id).sort((p,q)=>(q.at||0)-(p.at||0)),ord=LIM[id]||3,wait=x&&os.find(o=>same(o,x)&&["pause","resume","stop","retry","assign","prio"].includes(o.kind)&&["sent","seen","work"].includes(MT.orderState(o)));
  if(r.dataset.id!==id){r.dataset.id=id;r.replaceChildren();CF[id]=""}
  draw(slot(r,"h","stk2"),[id,a.task,s,a.at,l.map(y=>[y.p.id,y.n.id,y.n.status,y.n.hold]),PK[id],CF[id],wait&&[wait.id,MT.orderState(wait)],said[id]===a.at,ago(a.at),P.filter(toAcc).map(p=>p.id)],()=>{
    const step=x?el("div","cst",l.length>1?pickOf(l.slice(0,30).map(y=>[y.p.id+"/"+y.n.id,`${y.n.title}, ${nst(y.n)}`]),x.p.id+"/"+x.n.id,v=>{PK[id]=v;CF[id]="";render()},{"aria-label":"Шаг"}):el("p","",el("b","",x.n.title)),el("p","t2",lnk(pname(x.p),"#projects-"+slug(x.p.id)),` · ${nst(x.n)}`+(x.n.status==="running"&&x.n.t0?", идёт "+ago(x.n.t0):"")+(x.n.model?` · ${x.n.model}`:"")+(x.n.runs>1?` · попытка ${x.n.runs}`:"")),steps(a).length&&x.n.status==="running"?el("p","",steps(a).at(-1)):null,x.n.err&&x.n.status!=="done"?el("p","er",x.n.err):null):el("p","t2",s==="idle"?"Сейчас без шага в проектах":String(a.task||""));
    const list=can(x,id),main=list.filter(y=>!y[2]).slice(0,3),rest=list.filter(y=>!main.includes(y)),go=k=>{delete OF[id];if(WARN[k]||k==="prio"){CF[id]=CF[id]===k?"":k;render()}else give(id,k,x)};
    const btn=y=>at(bt(y[1],()=>go(y[0]),"b","cc"+y[0]+id),{disabled:y[2]||wait&&(wait.kind==="stop"||y[0]!=="stop"&&y[0]!=="status")?"":null,"aria-expanded":WARN[y[0]]||y[0]==="prio"?String(CF[id]===y[0]):null});
    const acc=P.filter(p=>toAcc(p)&&nodes(p).some(n=>n.agent===id));
    return[acc.length?el("div","crw",acc.slice(0,3).map(p=>(()=>{const z=lnk("","#projects-"+slug(p.id),"crv");z.append(el("span","dot"),el("span","cut","Проверить результат: "+pname(p)),ic("go"));return z})())):null,["ask","blocked"].includes(s)?el("div","cq1",el("p","cqt",el("span","dot"),el("span","",String(a.task||""))),ansBox(id,a)):null,step,
      el("div","bar",main.map(btn)),wait?el("p","t2",`«${KIND[wait.kind]}»: ${OS[MT.orderState(wait)][1].toLowerCase()}. Состояние шага изменится, когда Claude это сделает${wait.kind==="stop"?"":". Остановить можно и сейчас"}`):null,
      CF[id]&&x?confirm1(id,CF[id],x):null,rest.length?fold("cr"+id,"Другие действия",()=>el("ul","crs",rest.map(y=>el("li","",btn(y),y[2]?el("span","t3",y[2]):null)))):null]},"h"+id);
  form(id,slot(r,"f"));
  draw(slot(r,"o"),[os.slice(0,ord+1),ord,os.map(o=>OB.has(o.id)),Math.floor(Date.now()/6e4)],()=>os.length?blk("Указания",el("ul","fl",os.slice(0,ord).map(o=>orderRow(o))),os.length>ord?bt("Показать ещё",()=>{LIM[id]=ord+10;render()},"b q"):null):null);
  const fe=MT.feed(F).filter(e=>e.agent===id&&e.type!=="order").slice(0,LIM["f"+id]||8);
  const ft=window.actsView&&FT[id]||"feed";draw(slot(r,"lt"),[id,ft,!!window.actsView],()=>window.actsView?chkSeg({feed:"Лента",acts:"Действия"},ft,k=>{FT[id]=k;render()}):null);
  const va=slot(r,"va"),sl=slot(r,"l");va.hidden=ft!=="acts";sl.hidden=ft==="acts";if(ft==="acts")window.actsView(va,{agent:id});
  draw(sl,[fe.map(e=>[e.at,e.type]),!!window.actsView],()=>blk(window.actsView?"":"Лента",fe.length?feedList(fe,1):el("p","t2","Записей пока нет"),fe.length>=(LIM["f"+id]||8)?bt("Показать раньше",()=>{LIM["f"+id]=(LIM["f"+id]||8)+20;render()},"b q"):null));
  const hl=LIM["h"+id]||10,done1=F.steps.filter(n=>n.agent===id&&["done","failed","cancelled"].includes(n.status)&&(n.t1||n.out||n.err)).sort((p,q)=>(q.t1||0)-(p.t1||0)),out=done1.slice(0,hl);
  draw(slot(r,"s"),[ag,out.map(n=>[n.project,n.id,n.t1,n.status,n.verdict]),done1.length,id],()=>[blk("За 30 дней",kvs([["Закончено запусков",ag.runs||"Не было"],["Успешных",ag.okTxt],["Ошибок",ag.errors||""],["Среднее время",ag.ms===null?"":MT.fmt(ag.ms,"dur")],["Расход лимита (токены)",ag.tokens===null?"":MT.fmt(ag.tokens,"tok")],["В очереди шагов",ag.queue||""]])),
    blk("История задач",out.length?el("div","hsl",out.map(n=>{const k=lnk(n.pt||"Открыть проект","#projects-"+slug(n.project));k.onclick=()=>{goSel=n.id};return fold("hs"+n.project+"/"+n.id,el("span","hsr",el("span","hd",el("b","",n.title||n.id),el("span","t3",when(n.t1))),el("span","hd",mst(n.verdict==="fix"?"my":n.status==="failed"?"er":n.status==="done"?"ok":"",n.verdict==="fix"?"Есть замечания":n.status==="failed"?"Ошибка":n.status==="cancelled"?"Отменён":n.verdict==="ok"?"Проверка пройдена":"Готово"),el("span","t3",[n.ms?MT.fmt(n.ms,"dur"):"",n.tokens?MT.fmt(+n.tokens,"tok"):"",n.runs>1?`попыток ${n.runs}`:""].filter(Boolean).join(", ")))),()=>el("div","stk2",n.err&&n.status==="failed"?el("p","er pre",String(n.err)):null,el("p","pre",String(n.out||"Итог не записан")),el("p","t2","Проект: ",k)))})):el("p","t2","Законченных шагов пока нет"),done1.length>hl?bt("Показать ещё "+Math.min(10,done1.length-hl),()=>{LIM["h"+id]=hl+10;render()},"b q","chm"):null),blk("Чем занимается",el("p","t2",ROLE[id]||""))]);
}
function confirm1(id,k,x){
  const stop=()=>{CF[id]="";delete OF[id];render()},ok=v=>{const f=OF[id];CF[id]="";delete OF[id];if(f&&f.k===k&&same(f.o,x))again(f.o,k,{value:v});else give(id,k,x,{value:v});render()};
  if(k==="prio"){const s=pickOf([["1","Высокий"],["5","Обычный"],["9","Низкий"]],String(near(x.n)),()=>{},{"aria-label":"Приоритет",id:"cpv"});return el("div","cfm",s,el("div","bar",bt("Изменить",()=>ok(+s.value),"b go"),bt("Не менять",stop,"b q")))}
  if(k==="assign"){const s=pickOf([["","Кому передать"],...ORD.slice(1).filter(i=>i!==id).map(i=>[i,NAME[i]])],"",()=>{b.disabled=!s.value},{"aria-label":"Кому передать"}),b=bt("Передать",()=>s.value&&ok(s.value),"b go");b.disabled=true;return el("div","cfm",el("p","",WARN.assign()),s,el("div","bar",b,bt("Не передавать",stop,"b q")))}
  return el("div","cfm",el("p","",WARN[k](x.n)),el("div","bar",bt(KIND[k],()=>ok(""),k==="stop"?"b bad":"b go","cy"+k),bt(k==="stop"?"Не останавливать":"Не повторять",stop,"b q")));
}
/* ---------- раздел ---------- */
function agentsView(){
  const root=$("al"),F=facts(),now=Date.now(),R=MT.range("7"),k=id=>MT.kpi(id,F,R,now),z=sit(),run=z.run,lost=[...z.lost,...z.lostP],ask={v:z.ask.length+z.wait.length+z.acc.length},c=aid||[...ORD.slice(1)].sort((a,b)=>ro(a)-ro(b))[0],q=ORD.reduce((s,i)=>s+mine(i).filter(y=>NEW(y.n)).length,0),err={v:z.err.length+z.errP.length},tok1=k("tokens");
  draw(slot(root,"n"),[run.length,lost.length,ask.v,q,err.v,tok1.v],()=>numRow([["Ждут тебя",ask.v,ask.v?"my":"",ask.v?waitSheet:null],["В работе",run.length],["Ошибки",err.v,err.v?"er":""],["Нет вестей",lost.length,lost.length?"er":""],["Шагов в очереди",q],["Расход лимита за 7 дней (токены)",tok1.v===null?"Нет данных":MT.fmt(tok1.v,"tok")]]));
  /* задания одной роли, которые ещё не начаты */draw(slot(root,"j","jbs"),jobK(),()=>jobW().map(jobCard));
  teamTable(slot(root,"a"),F,c);
  $("ad").classList.toggle("cad",true);let w=slot($("ad"),"p","cpn");draw(slot(w,"tt"),[c,state(c)],()=>el("div","hd",el("h2","",NAME[c]),agSt(c)));const p=slot(w,"pp");paintPanel(p,c);
}
const ro=i=>["ask","blocked","lost","working","rework","done","idle"].indexOf(state(i));
function teamTable(r,F,c){
  const G=MT.range("30"),rows=ORD.slice(1).map(id=>{const x=mine(id).find(y=>y.n.status==="running")||null;return{id,name:NAME[id],role:ROLE[id],st:state(id),task:x?x.n.title:state(id)==="idle"?"":String((A[id]||{}).task||""),proj:x?pname(x.p):"",model:x?x.n.model:"",at:(A[id]||{}).at||0,...MT.agent(F,id,G)}}),ms=v=>v===null?"":MT.fmt(v,"dur");
  Table(r,{id:"agents",key:x=>x.id,rows,state:"ready",href:x=>"#agents-"+x.id,current:c,menu:x=>[["Дать указание",()=>giveTo(x.id),"","rmgive"],["Написать в чат",()=>writeTo(x.id),"","rmchat"]],cols:[
    {k:"name",t:"Агент",w:170,get:x=>x.name},{k:"st",imp:.4,t:"Состояние",w:120,get:x=>ro(x.id),cell:x=>agSt(x.id),filter:"set",opts:[...new Set(rows.map(x=>x.st))].map(s=>[ro(rows.find(x=>x.st===s).id),cap(ST[s])]),csv:x=>cap(ST[x.st])},
    {k:"task",t:"Задача",w:240,get:x=>x.task},{k:"proj",t:"Проект",w:170,hide:true,get:x=>x.proj},{k:"model",t:"Модель",w:90,hide:true,get:x=>x.model},{k:"queue",t:"В очереди",w:90,num:true,get:x=>x.queue},
    {k:"runs",t:"Запусков",w:90,num:true,hint:"Законченные за 30 дней, идущий сейчас не входит",get:x=>x.runs},{k:"ok",t:"Успешных",w:124,num:true,hint:"Доля запусков без ошибки за 30 дней, от трёх запусков",get:x=>x.ok,cell:x=>x.okTxt==="Мало данных"?at(el("span","nil","–"),{title:"Мало данных: доля появится с трёх запусков"}):x.okTxt,csv:x=>x.okTxt},{k:"errors",t:"Ошибок",w:80,num:true,get:x=>x.errors,cell:x=>x.errors?el("span","er",String(x.errors)):""},
    {k:"ms",t:"Среднее время",w:120,num:true,get:x=>x.ms,cell:x=>ms(x.ms),csv:x=>ms(x.ms)},{k:"tokens",t:"Расход, токены",w:124,num:true,hint:"За 30 дней. Подписка не сообщает цену в деньгах",get:x=>x.tokens,cell:x=>x.tokens===null?"":MT.fmt(x.tokens,"tok")},{k:"last",t:"Последний запуск",w:140,get:x=>x.last,cell:x=>when(x.last),csv:x=>when(x.last)}],
    views:[{id:"all",t:"Все"},{id:"busy",t:"Заняты",f:x=>["working","rework","ask","blocked","lost"].includes(x.st)},{id:"need",t:"Требуют внимания",f:x=>["ask","blocked","lost"].includes(x.st)||x.errors>0}],empty:"Агентов нет"});
}
document.head.append(Object.assign(document.createElement("style"),{textContent:`#al{display:grid;grid-template-rows:auto auto minmax(0,1fr)}#al>[data-s=n]{grid-row:1}#al>[data-s=j]{grid-row:2;max-height:240px;overflow:auto}#al>[data-s=a]{grid-row:3}#al>[data-s=a]{min-height:0}.hsl details{padding:0}.hsl summary{padding:10px 0}.hsr{display:inline-grid;gap:2px;width:calc(100% - 20px);vertical-align:top}.hsr .hd{min-height:0;font-weight:400}.hsr b{font-weight:500}.crw{display:grid}.crv{display:flex;align-items:center;gap:8px;min-height:32px;margin:0 -8px;padding:0 8px;border-radius:6px;text-decoration:none;font-weight:500}.crv:hover{background:var(--on)}.crv:active{background:var(--ln)}.crv .ic{width:16px;height:16px;margin-left:auto;color:var(--t2)}.cqt{display:flex;gap:8px;font-weight:500;line-height:20px}#ad .crv .dot,#ad .cqt .dot{margin-right:0}.cqt .dot{margin-top:7px}.cq1+.cst{margin-top:8px}.fl>.fd{color:var(--t3)}.cir{justify-content:space-between}
/* группы панели: внутри 8, между ними 20 и линия */
.cpn{display:grid;gap:20px;align-content:start}[data-s=pp]>[data-s=h],.cpn>[data-s=h]{gap:8px}[data-s=pp]>:is([data-s=f],[data-s=o],[data-s=lt],[data-s=s]):not(:empty),.cpn>:is([data-s=f],[data-s=o],[data-s=lt],[data-s=s]):not(:empty){border-top:1px solid var(--ln);padding-top:20px}[data-s=h]>details{border:0}[data-s=h]>details>summary{padding:4px 0;min-height:32px}.cst{display:grid;gap:4px}.my1{color:var(--my)}.cq1{display:grid;gap:8px}.crs{display:grid;gap:8px;margin-top:8px}.crs li{display:grid;gap:4px;justify-items:start}.cfm{border:1px solid var(--bd);border-radius:6px;padding:12px;display:grid;gap:10px}.b.bad{color:var(--er);border-color:var(--er)}
.cseg{width:fit-content}.cif textarea{width:100%;min-height:56px;height:56px;max-height:140px;resize:none}.cif{gap:8px}.fl{margin:0;padding:0;list-style:none}.orr{padding:10px 0;border-top:1px solid var(--ln);display:grid;gap:4px}.orr p{margin:0;overflow-wrap:anywhere}.orr:first-child{border-top:0;padding-top:0}.osg{display:grid;grid-template-columns:repeat(4,1fr);gap:3px;max-width:240px}.osg i{height:3px;background:var(--ln)}.osg i.on{background:var(--t2)}.osg i.ok{background:var(--ok)}
.fr{display:grid;grid-template-columns:48px 1fr;gap:8px;padding:8px 0;border-top:1px solid var(--ln)}.fr time{font-variant-numeric:tabular-nums}.fd{padding:12px 0 6px}.fr .ok,.orr .ok{color:var(--ok)}
@media(max-width:1199px){.crv,[data-s=h]>details>summary{min-height:44px}.cir .seg{flex:1}}@media(min-width:1200px){#agents.cols{grid-template-columns:minmax(0,1fr) 400px}#agents .ls{border-right:1px solid var(--ln)}}@media(min-width:1800px){#agents.cols{grid-template-columns:minmax(0,1fr) 460px}}`}));
/* на экране одно и то же число у телефона, компьютера и показателей */
MT.M.agentsOn.f=()=>{const a=sit().run;return{v:a.length,rows:a.map(id=>({id})),kind:"agent"}};MT.M.approve.f=()=>{const z=sit(),r=[...z.wait,...z.acc,...z.ask.map(id=>({id,agent:1}))];return{v:r.length,rows:r,kind:"wait"}};
window.pickStep=(id,p,n)=>{PK[id]=p+"/"+n;CF[id]=""};VIEW.agents=agentsView;window.agentPanel=agentPanel;window.paintAgent=paintPanel;window.feedView=feedView;window.orderRow=orderRow;
}
