/* «Сегодня»: полоса показателей и настраиваемые блоки. Проект: шкала времени. Числа считает metrics.js */
{
const MT=window.Metrics,KD=["revenue","due","replied","approve"],WD=[{id:"money",w:1},{id:"projects",w:1}];
let ed=false,was=null,drag="",addK=false;
const phone1=()=>innerWidth<700;
const kpis=()=>(Array.isArray(UI.kpis)?UI.kpis:KD).filter(k=>MT.M[k]).slice(0,8);
const wid=()=>(Array.isArray(UI.widgets)?UI.widgets:WD).filter(w=>w&&W[w.id]);
const openK=(k,t)=>openRows(k.kind||"lead",k.rows,t||k.t);
const none1=t=>el("p","t2",t);
const mini=(a,f,none)=>a.length?el("ul","fl",a.slice(0,6).map(f)):none1(none);
const row1=(a,b,c)=>el("li","dkr",a,b?el("span","t2",b):null,c||null);

/* блоки: название и содержимое. Мало данных: строка словами, а не пустой график */
const W={
  money:["Получено",(F,R)=>chart("revenue","money","Получено",F,R)],
  leads:["Новые клиенты",(F,R)=>chart("newLeads","n","Новые клиенты",F,R)],
  tokens:["Расход токенов",(F,R)=>chart("tokens","tok","Токены агентов",F,R)],
  stages:["Где клиенты сейчас",F=>hb("",MT.B.stage(F),"n",x=>x.sum?MT.fmt(x.sum,"money"):"")],
  sources:["Откуда клиенты",(F,R)=>hb("",MT.B.source(F,R),"n",x=>`написал ${x.wrote}, ответили ${x.replied}, сделок ${x.deals}`)],
  projects:["Проекты в работе",F=>mini(F.P.filter(p=>["new","planning","planned","review","running","paused","needs"].includes(p.status)),p=>{const[d,al]=MT.count(p),n={length:al};return row1(lnk(pname(p),"#projects-"+slug(p.id)),n.length?`${d} из ${n.length}`:"план готовится",n.length?pgb(d,n.length):null)},"Проектов в работе нет")],
  due:["Ближайшие сроки",F=>{const t0=new Date().setHours(0,0,0,0),a=[...F.L.filter(l=>stg(l)===4&&l.deal&&l.deal.due).map(l=>({at:Date.parse(l.deal.due),t:"Сдать: "+l.name,h:"#clients-"+slug(l.id)})),...F.T.filter(x=>!x.done&&x.at).map(x=>({at:x.at,t:x.text,h:"#today"}))].filter(x=>x.at).sort((a,b)=>a.at-b.at);return mini(a,x=>row1(lnk(x.t,x.h),x.at<t0?el("span","er","просрочено, "+dm(x.at)):day(x.at)?"сегодня":dm(x.at)),"Сроков нет. Поставь срок сделке или задаче")}],
  alerts:["Требует внимания",F=>mini(MT.alerts(F),a=>row1(lnk(a.name,(a.kind==="lead"?"#clients-":"#projects-")+slug(a.id)),a.text),"Всё идёт по плану")],
  feed:["Последние события",F=>{const a=MT.feed(F).slice(0,6);return a.length?el("ul","fl",a.map(e=>row1(el("span","",(NAME[e.agent]||"Руководитель")+": "+MT.TYPES[e.type].toLowerCase()+(e.st?" «"+e.st+"»":e.text?". "+e.text.slice(0,90):"")),when(e.at)))):none1("Событий пока нет")}]
};
const pgb=(a,b)=>{const m=el("div","mt",el("i"));m.firstChild.style.width=(b?a/b*100:0)+"%";return m};
function chart(id,unit,t,F,R){const r=R.id==="day"?MT.range("7"):R,s=MT.series([id],F,r),u=s.filter(b=>b.v[id]>0).length,sum=s.reduce((a,b)=>a+b.v[id],0);
  if(u<3)return none1(sum?`За период: ${MT.fmt(sum,unit)}. График появится, когда наберётся три даты с данными`:"За период записей нет");
  const x=Chart.labels(s);return Chart.auto({title:Chart.weekly(t+": "+MT.fmt(sum,unit),s),unit,h:180,x,series:[{t,v:s.map(b=>b.v[id])}],onPick:i=>{const k=MT.kpi(id,F,{...s[i],id:"b",prev:null});if(k.rows.length)openK(k,k.t+", "+x[i])}})}
const hb=(t,g,unit,extra)=>{const a=g.filter(x=>x.v>0).slice(0,6);return a.length?Chart.hbars({title:t,unit,x:a.map(x=>x.t),series:[{t,v:a.map(x=>x.v)}],extra:a.map(extra),onPick:i=>openRows("lead",a[i].rows,a[i].t)}):none1("За период записей нет")};

function kpiStrip(root){if(!root)return;const l=kpis();root.hidden=!l.length&&!ed;kpiRow(root,l,!ed)}
/* готовые числа той же полосой: [подпись, число, цвет, действие, пояснение] */
const numRow=(l,c="")=>el("div","kst "+c,el("div","kin",l.map(([t,v,x,f,h])=>{const b=el(f?"button":"div","kp");if(f){b.type="button";b.onclick=f}if(h)b.title=h;b.append(el("span","t2 cut",t),el("span","kv1",el("b",x||"",String(v))));return b})));
/* та же полоса с выбранными показателями: «Финансы» */
function kpiRow(root,l,set){
  const F=facts(),R=rng();
  draw(root,[l,R,F.rev||0,phone1(),new Date().getHours(),!!set],()=>l.length?el("div","kst",el("div","kin",l.map(id=>{const k=MT.kpi(id,F,R),has=k.rows.length>0,d=MT.dtext(k),b=el(has?"button":"div","kp");if(has){b.type="button";b.onclick=()=>openK(k)}b.title=k.hint;
    b.append(el("span","t2 cut",k.t),el("span","kv1",el("b",k.v===null?"asn t3":"",k.v===null?"Нет данных":k.txt),d||k.v===null?el("span","t3 cut",k.v===null?k.why:d):null));b.setAttribute("aria-label",`${k.t}: ${k.txt}. ${k.v===null?k.why+". ":d?d+" к прошлому периоду. ":""}${k.hint}`);return b})),
    pickOf(MT.PERIODS.filter(x=>x[0]!=="own"||R.id==="own"),R.id,v=>{setPeriod(v);render()},{"aria-label":"Период показателей",class:"kper"}),set?bt("Настроить",start,"b q kset","dkset"):null):null,"kpi");
}
/* ---------- настройка ---------- */
const start=()=>{was={k:kpis(),w:wid()};ed=true;addK=false;render();const w=document.querySelector("main>section.now .dse")?.parentElement?.parentElement;if(w){w.scrollIntoView({block:"start"})}},put=x=>setUI({widgets:x}),mv=(i,d)=>{const a=wid().map(x=>({...x})),j=i+d;if(j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];put(a);render()};
function setup(){
  const k=kpis(),free=Object.keys(W).filter(x=>!wid().some(w=>w.id===x)),e=el("p","t3","До восьми показателей. Сейчас выбрано "+k.length);
  const G={money:"Деньги",crm:"Клиенты",work:"Проекты и задачи",ai:"Агенты"};
  return el("div","dse",el("div","bar",bt("Готово",()=>{ed=false;was=null;render()},"b go","dkok"),bt("Отменить",()=>{setUI({kpis:was.k,widgets:was.w});ed=false;was=null;render()},"b"),bt("Вернуть как было вначале",()=>{setUI({kpis:KD,widgets:WD});render()},"b q")),
    free.length?el("div","bar",el("span","t2","Добавить блок:"),...free.map(x=>bt(W[x][0],()=>{put([...wid(),{id:x,w:1}]);render()},"b q","dka"+x))):null,
    fold("dkk","Показатели вверху",()=>el("div","stk2",e,Object.entries(G).map(([g,t])=>el("fieldset","dkf",el("legend","t2",t),Object.values(MT.M).filter(x=>x.g===g).map(x=>{const c=chk(x.t,k.includes(x.id),on=>{const z=kpis().filter(y=>y!==x.id);if(on){if(z.length>=8){say("Больше восьми не поместится. Убери один из выбранных");render();return}z.push(x.id)}setUI({kpis:z});render()});c.title=x.hint;return c}))))));
}
function deskWidgets(root){
  const F=facts(),R=rng(),l=wid();/* под настройкой мало блоков: без запаса высоты её не подвинуть к шапке */root.style.minHeight=ed?"calc(100dvh - 60px)":"";
  draw(slot(root,"hd"),[ed,l.map(w=>w.id),kpis()],/* полоса показателей пуста: кнопка настройки остаётся здесь */()=>ed?setup():kpis().length?null:el("div","dkh",el("span"),bt("Настроить",start,"b q","dkset")),"dkhd");
  const g=slot(root,"g","dkg"),keep=new Set(l.map(w=>w.id));for(const x of[...g.children])if(!keep.has(x.dataset.s))x.remove();
  l.forEach((w,i)=>{const b=slot(g,w.id,"dkw");if(g.children[i]!==b)g.insertBefore(b,g.children[i]);b.classList.toggle("w2",w.w===2);
    draw(slot(b,"t"),[ed,i,l.length,w.w],()=>{const h=el("div","dkt",el("h2","",W[w.id][0]));if(!ed)return h;
      const nm=W[w.id][0],b1=(t,f,off)=>at(bt(t,f,"b q"),{"aria-label":t+": "+nm,disabled:off?"":null});h.append(el("div","bar",phone1()?null:at(el("span","dkm t3","Перетащить"),{"aria-hidden":"true"}),b1("Выше",()=>mv(i,-1),!i),b1("Ниже",()=>mv(i,1),i===l.length-1),phone1()?null:b1(w.w===2?"Уже":"Шире",()=>{put(l.map(x=>x.id===w.id?{...x,w:x.w===2?1:2}:x));render()}),b1("Скрыть",()=>{put(l.filter(x=>x.id!==w.id));render()})));return h},"dkt"+w.id);
    b.draggable=ed&&!phone1();b.ondragstart=e=>{drag=w.id;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",w.id)};b.ondragend=()=>{drag="";for(const x of g.children)x.classList.remove("dov")};
    b.ondragover=e=>{if(!drag||drag===w.id)return;e.preventDefault();for(const x of g.children)x.classList.toggle("dov",x===b)};b.ondrop=e=>{if(!drag||drag===w.id)return;e.preventDefault();const a=wid().map(x=>({...x})),m=a.splice(a.findIndex(x=>x.id===drag),1)[0];a.splice(a.findIndex(x=>x.id===w.id)+(l.findIndex(x=>x.id===drag)<i?1:0),0,m);drag="";put(a);render()};
    draw(slot(b,"c"),[F.rev||0,R,phone1(),dk()],()=>safe("dkw-"+w.id,()=>W[w.id][1](F,R)))});
}
/* ---------- шкала времени проекта ---------- */
function timeline(p,pickStep){
  const a=nodes(p).filter(n=>n.t0),later=nodes(p).filter(n=>!n.t0&&n.status!=="cancelled"),now=Date.now();if(!a.length)return none1("Ни один шаг ещё не начинался");
  const end=n=>n.status==="running"?now:n.t1||n.t0,lo=Math.min(...a.map(n=>n.t0)),hi=Math.max(...a.map(end),lo+6e4),run=a.some(n=>n.status==="running"),X=t=>(t-lo)/(hi-lo)*100;
  return el("div","tln",el("div","tlh t3",el("span"),el("div","",el("span","",when(lo)),el("span","",run?"сейчас":when(hi)))),el("ol","fl",a.sort((x,y)=>x.t0-y.t0).map(n=>{const i=el("i",n.status==="failed"?"er":n.verdict==="fix"?"fix":n.status==="running"?"run":n.status==="cancelled"?"off":"ok"),d=end(n)-n.t0,b=el("button","tlr",el("span","tln1",el("span","cut",n.title),el("span","t3 cut",NAME[n.agent]||"Руководитель")),el("span","tlt",i),el("span","t2 n",d<1e3?"сразу":MT.fmt(d,"dur")));
    b.type="button";i.style.left=X(n.t0)+"%";i.style.width=Math.max(.6,X(end(n))-X(n.t0))+"%";b.title=`${n.title}: ${NS[n.status]||n.status}, ${when(n.t0)}${n.t1?" – "+when(n.t1):""}`;b.onclick=()=>pickStep&&pickStep(n.id);return el("li","",b)})),
    later.length?el("p","t2",`Ещё не начаты: ${later.map(n=>n.title).join(", ")}. Сроков у шагов нет: они начнутся после предыдущих`):null);
}
document.head.append(Object.assign(document.createElement("style"),{textContent:`.kst{display:flex;align-items:stretch;border-bottom:1px solid var(--ln)}.kin{display:flex;flex:1;overflow-x:auto}.kp{flex:1 0 150px;display:grid;gap:2px;align-content:center;padding:10px 16px;border:0;border-right:1px solid var(--ln);background:none;color:inherit;font:inherit;text-align:left;min-height:64px}.kin>.kp:first-child{padding-left:var(--pad)}button.kp:hover{background:var(--sf)}button.kp:active{background:var(--on)}.kv1 .my{color:var(--my)}.kv1 .er{color:var(--er)}.kp>span:first-child,.kv1 .t3{font-size:var(--f5)}.kv1{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 10px}.kv1 b{font-size:var(--f2);line-height:26px;font-weight:600;font-variant-numeric:tabular-nums}.kv1 b.asn{font-size:var(--f3);font-weight:500}.kper{align-self:center;margin:0 0 0 12px;width:auto}.kset{align-self:center;margin:0 8px 0 4px}.kst>.kper:last-child{margin-right:12px}
.dkh{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:44px;padding:0 var(--pad);border-top:1px solid var(--ln)}.dse{padding:12px var(--pad);border-top:1px solid var(--ln);display:grid;gap:12px}.dkf{border:0;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:4px 16px}.dkf legend{padding:6px 0}
.dkg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;padding:8px var(--pad) 32px;align-items:start}.dkw{border-top:1px solid var(--ln);padding-top:12px}.dkw.w2{grid-column:1/-1}.dkw.dov{border-top:2px solid var(--ac,var(--tx));padding-top:11px}.dkt{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:4px 12px;margin-bottom:8px}.dkt h2{font-size:var(--f4);line-height:20px}.dkw[draggable=true] .dkm{cursor:grab;padding:0 6px;align-self:center}.dkw figcaption b:empty{display:none}
.dkr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;padding:9px 0;border-top:1px solid var(--ln)}.dkr:first-child{border-top:0}.dkr .mt{grid-column:1/-1}
.tln{display:grid;gap:8px}.tlh,.tlr{display:grid;grid-template-columns:240px minmax(0,1fr) 64px;gap:12px;align-items:center}.tlh>div{display:flex;justify-content:space-between;font-size:var(--f5)}.tlr{width:100%;min-height:40px;border:0;background:none;color:inherit;font:inherit;text-align:left;padding:4px 0}.tlr:hover{background:var(--on)}.tln1{display:grid}.tln1 .t3{font-size:var(--f5)}.tlt{position:relative;height:12px;background:linear-gradient(var(--ln),var(--ln)) center/100% 1px no-repeat}.tlt i{position:absolute;top:0;height:12px;border-radius:4px;background:var(--ok);min-width:3px}.tlt .run{background:var(--tx)}.tlt .er{background:var(--er)}.tlt .fix{background:var(--my)}.tlt .off{background:var(--bd)}.tlr .n{text-align:right;font-size:var(--f5)}
@media(max-width:699px){.kst{display:flex;flex-wrap:wrap;border:0}.kin{flex:1 0 100%}.kset{margin:8px 0 0}.kin{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--ln);border-radius:14px;overflow:hidden}.kin>.kp:first-child{padding-left:12px}.kp{min-height:76px;border-bottom:1px solid var(--ln);padding:10px 12px}.kp:nth-child(even){border-right:0}#mv .k3 .kin{grid-template-columns:repeat(3,1fr)}.k3 .kp:nth-child(even){border-right:1px solid var(--ln)}.k3 .kp{border-bottom:0}.kper,.kst>.kper:last-child{margin:8px 0 0;flex:1;width:auto}.dkg{grid-template-columns:minmax(0,1fr);padding:8px 0 0}.dkh,.dse{padding-left:0;padding-right:0}.tlh{grid-template-columns:1fr}.tlh>span{display:none}.tlr{grid-template-columns:minmax(0,1fr) auto;min-height:56px}.tlt{grid-column:1/-1;grid-row:2}}`}));
Object.assign(window,{kpiStrip,kpiRow,numRow,deskWidgets,timeline});
}
