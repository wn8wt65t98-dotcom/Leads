/* Раздел «Аналитика»: деньги, клиенты, проекты, агенты. Считает только metrics.js, здесь показ. Каждое число открывает свои строки */
{
const MT=window.Metrics;MT.M.tokens.t="Расход лимита (токены)";MT.M.tokStep.t="Расход лимита на готовый шаг (токены)";const TABS=[["money","Деньги"],["crm","Клиенты"],["work","Проекты"],["ai","Агенты"]];
const SETS={
  money:["revenue","spent","profit","due","late","expProfit","margin","costproj","costoper","aiCost","pipeline","forecast","avg","perClient"],
  crm:["newLeads","wrote","replied","answerRate","opened","won","conv","lost","toFirst","toDeal","stale"],
  work:["projects","projDone","projTime","onTime","overDeals","qaPass","rework","tasksDone"],
  ai:["success","deliver","qaPass","accept","retry","humanRate","stepTime","wait","costTask","costAcc","runs","errors","tokens","tokStep","human"]
};
/* отбор: одна ниша, один источник или один проект. Действует на всё, что ниже */
let FQ={crm:"",ai:"",money:""};
let tab=(()=>{try{return localStorage.getItem("hq.an")||"money"}catch{return"money"}})(),more=false;if(!SETS[tab])tab="money";
const MON=["янв","фев","мар","апр","мая","июн","июл","авг","сен","окт","ноя","дек"],MF=["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
const dm=x=>{const d=new Date(x);return d.getDate()+" "+MON[d.getMonth()]},xs=b=>Chart.labels(b),xf=b=>b.map(q=>q.by==="month"?MF[new Date(q.from).getMonth()]+" "+new Date(q.from).getFullYear():q.by==="week"?dm(q.from)+" – "+dm(q.to-1):dm(q.from));
const iso=x=>{const d=new Date(x);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const open=(k,t)=>openRows(k.kind||"lead",k.rows,t||k.t);
const cmp=()=>UI.compare!==false;

/* одно число: название, значение, изменение, пояснение */
function stat(id,F,R){
  const k=MT.kpi(id,F,R),d=cmp()?MT.dtext(k):"",has=k.rows&&k.rows.length,b=el(has?"button":"div","ast");if(has){b.type="button";b.onclick=()=>open(k)}
  b.title=k.hint;b.append(el("span","t2",k.t+(k.now&&R.id!=="day"?", сейчас":"")),el("b",k.v===null?"t3 asn":"",k.v===null?"Нет данных":k.txt),el("span","t3",k.v===null?k.why:d?(d+(k.unit!=="pct"&&k.dir&&k.prev?`, было ${k.prevTxt}`:"")):""));
  /* прибыль без расходов не считаем: сразу кнопка, чтобы их внести */if(["profit","margin"].includes(id)&&k.v===null&&/асход/.test(k.why||"")){b.replaceChildren(el("span","t2",k.t),bt("Внести расход",()=>costSheet(),"b","ansp"+id),el("span","t3",k.why));return b}
  b.setAttribute("aria-label",`${k.t}: ${k.txt}. ${k.v===null?k.why:d}. ${k.hint}`);return b;
}
const line=t=>el("p","t2 aln",t);
const box=(t,...k)=>el("section","abx",t?el("h2","",t):null,...k);
/* данные с отбором: те же расчёты на части строк */
function cutF(F){
  const q=FQ[tab];if(!q)return F;const[k,v]=[q[0],q.slice(2)];
  if(k==="n"||k==="s"){const L=F.L.filter(l=>k==="n"?l.niche===v:(String(l.source||"").trim()||"Не указан")===v),s=new Set(L.map(l=>l.id));return{...F,L,pay:F.pay.filter(p=>s.has(p.lead)),K:tab==="money"?[]:F.K}}
  if(k==="p"){const P=F.P.filter(p=>p.id===v);return{...F,P,steps:F.steps.filter(n=>n.project===v),waits:F.waits.filter(n=>n.project===v),O:F.O.filter(o=>o.project===v),K:F.K.filter(x=>x.project===v)}}
  if(k==="m")return{...F,steps:F.steps.filter(n=>(n.model||"не указана")===v),waits:[],P:[],K:[],O:[]};return F;
}
function pickF(F){
  if(tab==="crm"){const g=(f)=>[...new Set(F.L.map(f).filter(Boolean))].sort(),N=C0.NICHES||{};return[["","Все клиенты"],...g(l=>l.niche).map(x=>["n:"+x,"Ниша: "+(N[x]?N[x].name.split(",")[0]:x)]),...g(l=>String(l.source||"").trim()||"Не указан").map(x=>["s:"+x,"Источник: "+x])]}
  if(tab==="ai")return[["","Все проекты и модели"],...F.P.filter(p=>F.steps.some(n=>n.project===p.id)).map(p=>["p:"+p.id,pname(p)]),...[...new Set(F.steps.map(n=>n.model).filter(Boolean))].map(m=>["m:"+m,"Модель: "+m])];
  return null;
}
/* график по времени или честная строка, если точек мало */
function trend(title,list,unit,F,R){
  const ev=MT.series(list.map(x=>x[0]),F,R).filter(b=>list.some(x=>b.v[x[0]]>0)).length,by=unit==="n"||ev<8?"week":"",s=MT.series(list.map(x=>x[0]),F,R,0,by),used=s.filter(b=>list.some(x=>b.v[x[0]]>0)).length,tot=list.map(([id,t])=>[t,s.reduce((a,b)=>a+b.v[id],0)]);
  if(used<3){const z=tot.filter(x=>x[1]>0);return box(title,line(z.length?z.map(([t,v])=>t+": "+MT.fmt(v,unit)).join(". ")+". График появится, когда наберётся хотя бы три даты с данными":"За период записей нет"))}
  const ser=list.map(([id,t])=>({t,v:s.map(b=>b.v[id])}));
  if(cmp()&&R.prev&&list.length===1){const p=MT.series([list[0][0]],F,{...R.prev,id:"prev"},0,by);if(p.length===s.length&&p.some(b=>b.v[list[0][0]]>0))ser.push({t:"Прошлый период",v:p.map(b=>b.v[list[0][0]]),dash:s.length>62,color:"var(--t3)"})}
  return el("section","abx",Chart.auto({title:Chart.weekly(title,s),unit,x:xs(s),full:xf(s),series:ser,onPick:i=>{const a=list.map(x=>MT.kpi(x[0],F,{...s[i],id:"b",prev:null})),r=a.flatMap(k=>k.rows);if(r.length)openRows(a.length>1?"cash":a[0].kind||"lead",r,(a.length>1?title:a[0].t)+", "+xf(s)[i])}}));
}
const bars=(title,g,unit,o={})=>{const a=g.filter(x=>x.v>0||o.zero).slice(0,8);return a.some(x=>x.v>0)?el("section","abx",Chart.hbars({title,unit,x:a.map(x=>o.name?o.name(x.t):x.t),series:[{t:title,v:a.map(x=>x.v)}],extra:o.extra?a.map(o.extra):null,note:o.note,onPick:i=>openRows(o.kind||"lead",a[i].rows,title+": "+(o.name?o.name(a[i].t):a[i].t))})):box(title,line(o.none||"За период записей нет"))};

const PST={new:"План готовится",planning:"План готовится",planned:"Запланирован",review:"Посмотри план",running:"В работе",paused:"Пауза",needs:"Ждёт решения",done:"Готов",cancelled:"Остановлен",failed:"Не получился"};
/* сверка: одно число двумя путями и записи, которые стоит проверить */
function check(F){const m=MT.money(F),n=m.bad.reduce((a,b)=>a+b.rows.length,0);return box("Сверка денег",line("За всё время. Одно и то же число посчитано двумя способами"),el("ul","fl",...m.eq.map(e=>el("li","ckr",el("span","",e.t,el("span","t3"," "+e.how)),el("span",e.ok?"ok":"er",e.ok?"Сходится: "+MT.fmt(e.a,"money"):MT.fmt(e.a,"money")+" и "+MT.fmt(e.b,"money")))),...m.bad.map(b=>el("li","ckr",bt(b.t,()=>openRows(b.kind,b.rows,b.t),"pjb"),el("span",b.lv>2?"er":"my1",String(b.rows.length))))),n?null:el("p","t3","Повторов, переплат и записей без даты нет"))}
/* определения показателей этой вкладки */
function defs(){sheet("Как считается",()=>tab,()=>el("div","stk",el("p","t2",MT.SRCM[tab==="work"?"work":tab]+(tab==="ai"?". Четыре первых показателя отвечают на разные вопросы: запуск мог закончиться без сбоя, но без результата, а результат мог не пройти проверку или не понравиться тебе":"")),el("dl","dfl",SETS[tab].flatMap(id=>{const k=MT.M[id];return[el("dt","",k.t+(k.now?", на сейчас":"")),el("dd","t2",k.hint)]}))),()=>{})}
/* движение денег: приход минус расход, нарастающим итогом */
function cash(F,R){const c=MT.cash(F,R),u=c.filter(b=>b.in||b.out).length;if(!F.K.length)return box("Движение денег",line("Внеси расходы в «Финансах», и здесь появится, сколько остаётся после них"));if(u<2)return box("Движение денег",line("За период мало записей: график появится со второй даты"));
  return el("section","abx",Chart.line({step:true,title:Chart.weekly("Движение денег: осталось с начала периода",c),unit:"money",h:200,x:xs(c),full:c.map((b,i)=>xf(c)[i]+`: пришло ${MT.fmt(b.in,"money")}, ушло ${MT.fmt(b.out,"money")}`),series:[{t:"Осталось",v:c.map(b=>b.sum)}],note:"Оплаты минус расходы, которые внесены здесь. Это не остаток на счёте"}))}
/* от 1200 две независимые колонки, внутри каждой блоки идут подряд без дыр. Числа: какие блоки стоят справа */
const colQ=matchMedia("(min-width:1200px)"),RIGHT={money:[1,2,3],crm:[2,3,4],work:[1],ai:[1,2,4]};
const cols=a=>{const r=RIGHT[tab];return colQ.matches?[el("div","agc",a.filter((x,i)=>!r.includes(i))),el("div","agc",a.filter((x,i)=>r.includes(i)))]:a};
const BODY={
  money:(F,R)=>[trend("Получено и расходы",F.K.length?[["revenue","Получено"],["spent","Расходы"]]:[["revenue","Получено"]],"money",F,R),
    bars("Кто заплатил",MT.B.clients(F,R),"money",{kind:"pay",none:"Оплат за период нет"}),cash(F,R),bars("На что ушли расходы",MT.B.costs(F,R),"money",{kind:"cost",none:"Расходы не внесены. Добавить можно в «Финансах»"}),FQ.money?null:check(F)].filter(Boolean),
  crm:(F,R)=>{const f=MT.B.funnel(F,R),z=f[0].v,src=MT.B.source(F,R);return[bars("Путь от первого сообщения до оплаты",f,"n",{zero:1,none:"За период новых сообщений нет",extra:x=>x===f[0]||z<10?"":Math.round(x.v/z*100)+"% от написанных",note:z&&z<10?`Написано ${z}: проценты появятся с десяти`:""}),
    trend("Новые клиенты",[["newLeads","Новые клиенты"]],"n",F,R),bars("Почему отказались",MT.B.why(F,R),"n",{none:"Отказов за период нет"}),bars("Откуда клиенты",src,"n",{extra:x=>`написал ${x.wrote}, ответили ${x.replied}, сделок ${x.deals}`}),
    bars("Где клиенты сейчас",MT.B.stage(F),"n",{zero:1,extra:x=>x.sum?MT.fmt(x.sum,"money"):""})]},
  work:(F,R)=>{const p=F.P.filter(x=>MT.doneP(x)>=R.from&&MT.doneP(x)<R.to&&MT.born(x)).map(x=>({t:pname(x),v:MT.doneP(x)-MT.born(x),rows:[x]})).sort((a,b)=>b.v-a.v),c=F.P.filter(x=>MT.rootOf(F.P,x)===x.id).map(x=>[x,MT.project(F,x)]).filter(x=>x[1].paid||x[1].spent);
    return[bars("Время готовых проектов",p,"dur",{kind:"project",none:"За период готовых проектов нет"}),bars("Состояние проектов",MT.B.projects(F),"n",{kind:"project",name:x=>PST[x]||x}),
    box("Деньги по проектам",c.length?el("div","ctb",el("div","ctw",tbl(["Проект","Оплачено клиентом","Расходы","Прибыль"],c.map(([x,m])=>[lnk(pname(x),"#projects-"+slug(x.id)),MT.fmt(m.paid,"money")+(m.shared?" на все проекты":""),m.spent===null?"Не внесены":MT.fmt(m.spent,"money"),m.shared?"Оплаты не отнесены":m.paid===null||m.spent===null?"":MT.fmt(m.paid-m.spent,"money")])))):line("Свяжи проект с клиентом или внеси расход, и здесь появится сравнение"))]},
  ai:(F,R)=>{const g=MT.B.agents(F,R);return[bars("Расход лимита (токены) по агентам",g.map(x=>({...x,v:x.tokens||0})).sort((a,b)=>b.v-a.v),"tok",{kind:"step",name:x=>NAME[x]||x,extra:x=>`запусков ${x.runs}, ошибок ${x.errors}`+(x.ms?", в среднем "+MT.fmt(x.ms,"dur"):""),none:"Расход за период неизвестен",note:"Подписка не сообщает цену запуска, поэтому расход показан в токенах"}),
    bars("Расход лимита (токены) по проектам",grp(F,R,n=>n.pt||"Без названия"),"tok",{kind:"step",extra:x=>`запусков ${x.runs}`,none:"Расход за период неизвестен"}),bars("Расход лимита (токены) по моделям",grp(F,R,n=>n.model||"не указана"),"tok",{kind:"step",extra:x=>`запусков ${x.runs}`,none:"Расход за период неизвестен"}),
    trend("Запуски агентов",[["runs","Запуски"]],"n",F,R),bars("Отчего срывались запуски",MT.B.fails(F,R),"n",{kind:"step",extra:x=>[...new Set(x.rows.map(n=>NAME[n.agent]||n.agent))].join(", "),none:"Сбоев за период нет"})]}
};
const grp=(F,R,f)=>{const m=new Map();for(const n of F.steps)if(n.at>=R.from&&n.at<R.to){const k=f(n);if(!m.has(k))m.set(k,{t:k,v:0,runs:0,rows:[]});const g=m.get(k);g.v+=+n.tokens||0;g.runs+=Math.max(1,+n.runs||0);g.rows.push(n)}return[...m.values()].sort((a,b)=>b.v-a.v)};
function tbl(hd,rows){const t=el("table"),r=(c,x)=>el("tr","",...x.map(y=>el(c,"",y)));t.append(el("thead","",r("th",hd)),el("tbody","",...rows.map(x=>r("td",x))));return t}

function controls(R,F0){
  const pf=pickF(F0);if(pf&&!pf.some(x=>x[0]===FQ[tab]))FQ[tab]="";
  const per=el("div","seg",...MT.PERIODS.map(([id,t])=>at(bt(t,()=>{if(id==="own")setPeriod("own",iso(R.from||Date.now()-30*864e5),iso(R.to-1));else setPeriod(id);render()},"","anp"+id),{"aria-pressed":String(R.id===id)})));at(per,{role:"group","aria-label":"Период"});/* справа есть ещё периоды: край тает, у конца прокрутки затухания нет */const fd=()=>per.classList.toggle("fade",per.scrollLeft+per.clientWidth<per.scrollWidth-4);per.addEventListener("scroll",fd,{passive:true});new ResizeObserver(fd).observe(per);
  const dt=(id,v,l)=>{const i=at(el("input"),{type:"date",id,value:v,"aria-label":l,max:iso(Date.now())});i.value=v;i.onchange=()=>{const a=$("ana").value,b=$("anb").value;if(a&&b){setPeriod("own",a,b);render()}};return i};
  const c=at(el("input"),{type:"checkbox",id:"ancmp"});c.checked=cmp();c.disabled=!R.prev;c.onchange=()=>{setUI({compare:c.checked});render()};
  const own=R.id==="own"?el("div","adt",dt("ana",iso(R.from),"С"),el("span","t3","по"),dt("anb",iso(R.to-1),"По")):null;
  /* телефон: одна строка, остальное внутри «Фильтра» */
  if(phone())return el("div","act m1",pickOf(MT.PERIODS,R.id,id=>{id==="own"?setPeriod("own",iso(R.from||Date.now()-30*864e5),iso(R.to-1)):setPeriod(id);render()},{"aria-label":"Период",id:"anps"}),at(bt("Фильтр"+(FQ[tab]?", 1":""),()=>flt(F0),"b","anf"),{"aria-haspopup":"dialog"}),own);
  return el("div","act",per,own,pf&&pf.length>2?pickOf(pf,FQ[tab],v=>{FQ[tab]=v;render()},{"aria-label":"Отбор",class:"afq"}):null,el("label","t2 acm",c,"Сравнить с прошлым"),bt("Выгрузить",()=>exp(R),"b q"),bt("Как считается",defs,"b q","andf"));
}
/* всё, что нужно реже чисел */
function flt(F0){sheet("Фильтр",()=>[tab,FQ[tab],cmp(),UI.period],()=>{const R=rng(),pf=pickF(F0);return el("div","stk",pf&&pf.length>2?fld(tab==="crm"?"Ниша или источник":"Проект или модель",pickOf(pf,FQ[tab],v=>{FQ[tab]=v;render()},{class:"afq",id:"anq"})):null,(c=>{c.querySelector("input").disabled=!R.prev;return c})(chk("Сравнить с прошлым периодом",cmp(),x=>{setUI({compare:x});render()})),
  el("div","bar sb",bt("Показать",()=>unlay(),"b go","anok")),el("div","afl",bt("Выгрузить таблицу",()=>unlay(()=>exp(R)),"b","anx1"),bt("Как считается",defs,"b","andf")))})}
function exp(R){const F=cutF(facts());saveFile("analitika-"+tab+"-"+iso(Date.now())+".csv",MT.csv(["Показатель","Значение","Единица","Прошлый период","Пояснение"],SETS[tab].map(id=>{const k=MT.kpi(id,F,R);const few=k.few&&k.v!==null&&/из/.test(k.txt);return[k.t,k.v===null?"":few?k.txt:Math.round(k.v*100)/100,few?"запусков":{money:"₸",pct:"%",days:"дней",dur:"мс",tok:"токенов",x:"раз"}[k.unit]||"шт.",k.prev===null?"":/из/.test(k.prevTxt)?k.prevTxt:Math.round(k.prev*100)/100,k.v===null?k.why:k.hint]})))}
function paint(root){
  const F0=facts(),R=rng();/* раздел мог открыться по ссылке «Расход» */
  let z="";try{z=localStorage.getItem("hq.an")}catch{}if(z&&SETS[z]&&z!==tab){tab=z;more=false}const F=cutF(F0);
  draw(root,[tab,more,FQ[tab],R,cmp(),F.rev||0,innerWidth<700,colQ.matches,UI.theme],()=>{
    const seg=el("div","atb",...TABS.map(([id,t])=>at(bt(t,()=>{tab=id;more=false;try{localStorage.setItem("hq.an",id)}catch{}render()},"","ant"+id),{"aria-pressed":String(tab===id)})));at(seg,{role:"group","aria-label":"Вид аналитики"});
    const all=SETS[tab],n=more?all.length:4,part=(arr0,lim,t)=>arr0>=lim?el("p","t3",t):null;
    return[el("div","anw",seg,controls(R,F0),el("div","asg",...all.slice(0,n).map(id=>stat(id,F,R))),
      bt(more?"Свернуть":"Ещё показатели, "+(all.length-4),()=>{more=!more;render()},"b q","anm"),el("div","agr",...cols(BODY[tab](F,R))),part(F.P.length,100,"Посчитано по последним 100 проектам: более старые не загружаются"))]});
}
document.head.append(Object.assign(document.createElement("style"),{textContent:`.anw{padding:0 var(--pad) var(--pad);display:grid;gap:16px}.atb{display:flex;gap:4px;border-bottom:1px solid var(--ln);overflow-x:auto;margin:0 calc(-1*var(--pad));padding:0 var(--pad) 0 calc(var(--pad) - 12px)}.atb button{border:0;background:none;height:40px;padding:0 12px;color:var(--t2);white-space:nowrap;border-bottom:2px solid transparent}.atb button[aria-pressed=true]{color:var(--tx);border-color:var(--ac,var(--tx))}
.act{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}.act .seg{display:flex;flex-wrap:nowrap;overflow-x:auto;max-width:100%;border:1px solid var(--ln);border-radius:6px;background:none;padding:0}.act .seg button{border:0;background:none;padding:0 12px;min-height:var(--ctl);white-space:nowrap;color:var(--t2);width:auto;flex:none;border-radius:0}.act .seg button[aria-pressed=true]{background:var(--sl);color:var(--tx)}.afq{width:auto;max-width:260px}#sh .afq{width:100%;max-width:none}.afl{display:grid;grid-template-columns:1fr 1fr;gap:8px}.act.m1 #anps{flex:1 1 0;width:auto}.act.m1 .adt{flex:1 0 100%}.adt{display:flex;gap:8px;align-items:center}.adt input{width:auto}.acm{display:flex;gap:8px;align-items:center}.acm input{width:16px;height:16px;accent-color:var(--ac,var(--tx))}
.ctw{overflow-x:auto}[data-k=anm]{justify-self:start;margin-left:-10px}.asg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid var(--ln)}.ast{display:grid;gap:2px;align-content:start;text-align:left;border:0;border-bottom:1px solid var(--ln);background:none;color:inherit;font:inherit;padding:10px 16px 10px 0;min-height:68px}.ast+.ast:not(:nth-child(4n+1)){padding-left:16px;border-left:1px solid var(--ln)}button.ast:hover{background:var(--sf)}.ast b{font-size:var(--f2);line-height:26px;font-weight:600;font-variant-numeric:tabular-nums}.ast b.asn{font-size:var(--f3);font-weight:500}.ast span{font-size:var(--f5)}
.agr{display:grid;grid-template-columns:minmax(0,1fr);gap:28px 32px;align-items:start}.agc{display:grid;gap:28px;align-content:start}.abx{border-top:1px solid var(--ln);padding-top:14px}.abx h2{font-size:var(--f4);line-height:20px;margin-bottom:8px}.aln{max-width:62ch}.aln+.fl{margin-top:8px}.ckr{display:flex;justify-content:space-between;gap:16px;padding:8px 0;border-top:1px solid var(--ln);font-variant-numeric:tabular-nums}.ckr>:last-child{text-align:right}.ckr>*{min-width:0}.ckr .ok{color:var(--ok)}.dfl{margin:0}.dfl dt{font-weight:500;margin-top:14px}.dfl dd{margin:2px 0 0}
@media(min-width:1200px){.agr{grid-template-columns:minmax(0,3fr) minmax(0,2fr)}}@media(max-width:1199px){.atb button,.act .seg button{min-height:48px}.acm{min-height:44px}.acm input{width:22px;height:22px}}@media(max-width:699px){.act .seg{border:0;background:var(--sf);border-radius:10px}.anw{padding:0 0 16px}.atb{margin:0;padding:0;border:0;gap:0;background:var(--sf);border-radius:10px}.atb button{flex:1 1 auto;min-height:44px;padding:0 6px;border:0;border-radius:10px}.atb button[aria-pressed=true]{background:var(--sl)}.asg{grid-template-columns:1fr 1fr}.ast,.ast+.ast:not(:nth-child(4n+1)){border-left:0;padding:12px 10px 12px 0}.ast:nth-child(even),.ast+.ast:nth-child(even){padding-left:12px;border-left:1px solid var(--ln)}.act .seg.fade{-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 40px),transparent);mask-image:linear-gradient(to right,#000 calc(100% - 40px),transparent)}.adt{width:100%}.adt input{flex:1}}`}));
VIEW.analytics=()=>paint($("anx"));MV.analytics=()=>paint(slot($("mv"),"an"));
}
