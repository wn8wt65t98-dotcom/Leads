/* Обзор проекта и настоящие действия агентов. Считает metrics.js, здесь показ. Чего не записано, о том так и сказано */
{
const MT=window.Metrics,LIMA={},TYP={};
const cell=(t,v,sub,o={})=>{const b=el(o.go?"button":"div","kp"),x=el("b",(o.c||"")+(o.long?" wlg":""),v||"Не указано");if(!v)x.className="asn t3";if(o.go){b.type="button";b.onclick=o.go}b.append(...[el("span","t2 cut",t),x,sub?el("span","t3 cut",sub):null].filter(Boolean));b.title=o.hint||[t,v,sub].filter(Boolean).join(": ");return b};
const days=x=>{const d=Math.round((new Date(x).setHours(0,0,0,0)-new Date().setHours(0,0,0,0))/864e5);return d===0?"сегодня":d===1?"завтра":d>0?"через "+d+" "+pl(d,"день","дня","дней"):"просрочен на "+-d+" "+pl(-d,"день","дня","дней")};
const phase=(p,o)=>p.status==="done"?(p.accepted?"Принят":"Готов, ждёт приёмки"):p.status==="cancelled"?"Остановлен":p.status==="paused"?"Пауза":p.status==="review"?"План на проверку":p.status==="needs"?"Ждёт твоего решения":o.run.length?o.run[0].title:p.status==="failed"?"Не получилось":o.all?"Между шагами":"План готовится";
const wait=(p,o)=>o.done<o.all&&!o.run.length&&!o.next;
const live=p=>["new","planning","planned","review","running","paused","needs"].includes(p.status);
const step=(p,n)=>()=>{sel=n.id;location.hash="projects-"+slug(p.id);if(window.goHod)window.goHod(p);render()};

/* полоса под названием */
function projectHead(root,p){
  const F=facts(),o=MT.overview(F,p),r=o.risk[0];
  draw(root,[p.id,p.status,p.accepted,F.rev||0,dk(),Math.floor(Date.now()/6e4),phone()],()=>el("div","kst pjs",el("div","kin",
    cell("Этап",phase(p,o),o.all?`${o.done} из ${o.all} ${pl(o.all,"шага","шагов","шагов")}`+(o.run.length>1?`, идут ${o.run.length}`:""):"",{long:1}),
    cell("Срок",o.due?dm(o.due):"",o.due?(live(p)||o.left>0?days(o.due):""):o.lead?"Поставь в сделке клиента":"",{c:o.due&&live(p)&&o.due<new Date().setHours(0,0,0,0)?"er":"",go:o.lead?()=>{location.hash="clients-"+slug(o.lead.id)}:null}),
    live(p)||r?cell("Риск",r?r.t:"Не видно","",{long:1,c:r&&r.lv>=3?"er":""}):null,
    live(p)?cell("Дальше",o.next?o.next.title:o.run.length?"После текущего шага":wait(p,o)?"Ждёт твоего решения":"Шагов больше нет",o.next?NAME[o.next.agent]||"Руководитель":"",{long:1,go:o.next?step(p,o.next):null}):null,
    o.lead?cell("Получено",MT.fmt(o.paid,"money"),o.shared?"за все проекты клиента":o.left>0?"осталось "+MT.fmt(o.left,"money"):"",{}):null,
    o.profit!==null?cell("Прибыль",MT.fmt(o.profit,"money"),"расходы "+MT.fmt(o.spent,"money"),{hint:"Оплаты клиента минус расходы, записанные на проект"}):o.lead||o.spent!==null?cell("Расходы",o.spent===null?"":MT.fmt(o.spent,"money"),o.spent===null?"Внеси, чтобы увидеть прибыль":"",{go:()=>{location.hash="spend"}}):null)),"pjs");
}
/* вкладка «Обзор» */
const li=(a,b,c)=>el("li","pjr",el("div","",a,b?el("p","t2 cut2",b):null),c?el("span","t3",c):null);
const list=(a,none)=>a.length?el("ul","fl",a):el("p","t2",none);
function projectOverview(root,p){
  const F=facts(),o=MT.overview(F,p),l=o.lead,td=l?F.T.filter(x=>x.lead===l.id&&!x.done):[],K=F.K.filter(k=>k.project===p.id),ev=MT.feed(F).filter(e=>e.project===p.id).slice(0,6),fl=[...(Array.isArray(p.files)?p.files:[])].length;
  draw(root,[p.id,p.status,p.accepted,F.rev||0,dk(),Math.floor(Date.now()/6e4)],()=>{
    const go=(t,n)=>{const b=bt(t,step(p,n),"pjb");return b},nx=l?nextOf(l):null;
    const need=[...o.block.map(n=>li(go(n.title,n),n.err||(n.hold?"На паузе: продолжить можно в «Агентах»":"Нужно решение"),NAME[n.agent])),...o.risk.filter(r=>!/^Не получилось/.test(r.t)).map(r=>li(el("span",r.lv>=3?"er":"",r.t)))];
    return el("div","pjo",
      el("div","stk",
        need.length>1||o.block.length?blk("Требует внимания",list(need,"")):null,
        live(p)?blk("Сейчас и дальше",list([...o.run.map(n=>li(go(n.title,n),NAME[n.agent],"идёт "+(n.t0?ago(n.t0):""))),...(o.next?[li(go(o.next.title,o.next),NAME[o.next.agent]||"Руководитель","следующий")]:[])],!o.all?"План ещё не готов":wait(p,o)?"Остальные шаги начнутся после твоего решения":"Все шаги закончены")):null,
        blk("Проверка",list(o.qa.map(n=>li(go(n.title,n),n.out||"",n.verdict==="fix"?"есть замечания":"принято")),"Проверок ещё не было"),p.rounds?el("p","t3","Кругов исправлений: "+p.rounds):null),
        blk("Последние события",list(ev.map(e=>li(el("span","",(NAME[e.agent]||"Руководитель")+": "+MT.TYPES[e.type].toLowerCase()+(e.st?" «"+e.st+"»":"")),e.st?"":e.text,when(e.at))),"Событий пока нет"))),
      el("div","stk",
        blk("Клиент",l?el("div","stk2",lnk(l.name,"#clients-"+slug(l.id)),kvs([["Этап",stName(l)],["Дальше",nx?nx.what+(nx.at?", "+dm(nx.at):""):""],["Срок сдачи",o.due?dm(o.due):""]]),td.length?el("ul","fl",td.slice(0,5).map(x=>li(el("span","",x.text),"",x.at?dm(x.at):""))):null):el("p","t2","Проект не связан с клиентом: деньги и срок не видны")),
        blk("Деньги",l||K.length?el("div","stk2",kvs([["Сумма сделки",o.sum?MT.fmt(o.sum,"money"):""],["Получено",l?MT.fmt(o.paid,"money")+(o.shared?", за все проекты клиента":""):""],["Осталось",o.left>0?MT.fmt(o.left,"money"):""],["Расходы",o.spent===null?"Не внесены":MT.fmt(o.spent,"money")],["Прибыль",o.profit===null?"":MT.fmt(o.profit,"money")+(o.paid>0?` (${Math.round(o.profit/o.paid*100)}% от оплат)`:"")]]),K.length?el("ul","fl",K.slice(0,5).map(k=>li(el("span","",k.text||k.kind),"",MT.fmt(k.sum,"money")))):null):el("p","t2","Свяжи проект с клиентом или внеси расход")),
        blk("Работа агентов",kvs([["Токены",o.tokens?MT.fmt(o.tokens,"tok"):""],["Время шагов",o.ms?MT.fmt(o.ms,"dur"):""],["Файлов",fl||""],["Цена","Подписка её не сообщает"]]))));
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
document.head.append(Object.assign(document.createElement("style"),{textContent:`.pjs{border:1px solid var(--ln);border-radius:6px}.pjs .kp:last-child{border-right:0}.pjs .kin>*{flex:1 1 150px;align-content:start;gap:2px}.pjs .kp>span{font-size:var(--f5);line-height:18px}.pjs .kp>b{font-size:var(--f2);line-height:26px;font-weight:600;font-variant-numeric:tabular-nums}.pjs .kp>b.asn{font-size:var(--f3);line-height:20px;font-weight:500}.pjs .kp>b.wlg{font-size:var(--f3);line-height:20px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.pjs .er{color:var(--er)}
.pjo{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:28px 40px;align-items:start;padding-top:16px}.pjr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;align-items:baseline;padding:10px 0;border-top:1px solid var(--ln)}.pjr:first-child{border-top:0}.pjr p{margin:0}.pjb{border:0;background:none;padding:0;font:inherit;color:inherit;text-align:left;font-weight:500}.pjb:hover{text-decoration:underline;text-underline-offset:3px}.wfl{overflow-wrap:anywhere}
@media(max-width:1199px){.pjo{gap:24px}.pjb{min-height:44px}}@media(max-width:899px){.pjo{grid-template-columns:minmax(0,1fr)}}@media(max-width:699px){.pjs .t3.cut{white-space:normal}.pjs .kin{grid-template-columns:1fr 1fr}.pjs{border:0}}`}));
Object.assign(window,{projectHead,projectOverview,actsView});
}
