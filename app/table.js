/* Одна таблица на все разделы: поиск, порядок, фильтры, виды, столбцы, выделение, правка в ячейке, страницы, выгрузка. До 699px те же строки карточками.
   Table(root, {id, cols, rows, key, views, actions, expand, card, href, open, empty, state, error, retry, current, pick, rev, tools})
   Настройки живут в UI.tables[id], свои виды в UI.views[id]. Помощники el, at, bt, draw, slot, sheet, setUI, saveFile даёт основной код */
(function(w){
const ST=new Map(),col=new Intl.Collator("ru",{numeric:true,sensitivity:"base"}),SIZES=[25,50,100];
const low=s=>String(s??"").toLowerCase().replace(/ё/g,"е"),no=v=>v===null||v===undefined||v===""||typeof v==="number"&&Number.isNaN(v);
const cfg=id=>({...((w.UI.tables||{})[id]||{})}),own=id=>{const x=(w.UI.views||{})[id];return Array.isArray(x)?x:[]};
const put=(id,x)=>{w.setUI({["tables/"+id]:{...cfg(id),...x}});w.render()};
const phone=()=>innerWidth<700,day=x=>{const[y,m,d]=String(x).split("-").map(Number);return y?new Date(y,m-1,d).getTime():0};
const iso=t=>{const d=new Date(t);return String(d.getDate()).padStart(2,"0")+"."+String(d.getMonth()+1).padStart(2,"0")+"."+d.getFullYear()};
const word=(n,a,b,c)=>{const x=n%100,y=n%10;return x>10&&x<20?c:y===1?a:y>1&&y<5?b:c};
const isDate=c=>c.date||c.filter==="date";
/* словами: для фильтра, выгрузки и карточки */
const txt=(c,r)=>{if(c.csv)return String(c.csv(r)??"");const v=c.get(r);if(no(v))return"";if(isDate(c))return iso(v);const o=(c.opts||[]).find(o=>Array.isArray(o)&&String(o[0])===String(v));return o?String(o[1]):String(v)};
const cell=(c,r)=>{if(c.cell){const x=c.cell(r);return x==null?"":x}const v=c.get(r);return no(v)?"":isDate(c)?w.near1(v):c.num&&typeof v==="number"?v.toLocaleString("ru-RU"):String(v)};
const optsOf=(o,c)=>{if(c.opts)return c.opts.map(x=>Array.isArray(x)?x:[x,x]);const m=new Map();for(const r of o.rows){const v=c.get(r);if(!no(v)&&!m.has(String(v)))m.set(String(v),txt(c,r));if(m.size>60)break}return[...m].sort((a,b)=>col.compare(a[1],b[1]))};
const okF=(c,f,r)=>{const v=c.get(r);if(f.in)return f.in.includes(String(v??""));if(f.t)return low(txt(c,r)).includes(low(f.t));if(no(v))return false;if(isDate(c))return(!f.a||v>=day(f.a))&&(!f.b||v<day(f.b)+864e5);return(!f.a||+v>=+f.a)&&(!f.b||+v<=+f.b)};
const onF=f=>f&&(f.in&&f.in.length||f.t||f.a||f.b);
const nameF=(o,c,f)=>f.in?optsOf(o,c).filter(x=>f.in.includes(String(x[0]))).map(x=>x[1]).join(", ")||"нет в списке":f.t?"«"+f.t+"»":(f.a?"от "+(isDate(c)?iso(day(f.a)):f.a):"")+(f.b?" до "+(isDate(c)?iso(day(f.b)):f.b):"");

/* ---------- окно у кнопки ---------- */
let P=null;
function shut(back){if(!P)return;const p=P;P=null;p.d.remove();if(back!==false&&p.a.isConnected)p.a.focus();else if(back!==false&&p.a.dataset.k){const e=document.querySelector(`[data-k="${p.a.dataset.k}"]`);if(e)e.focus()}}
function place(){if(!P)return;const r=P.r,d=P.d,W=d.offsetWidth,H=d.offsetHeight;d.style.left=Math.max(8,Math.min(innerWidth-W-8,P.right?r.right-W:r.left))+"px";d.style.top=Math.max(8,r.bottom+4+H>innerHeight-8?Math.min(r.bottom+4,innerHeight-H-8):r.bottom+4)+"px"}
function pop(a,title,fn,right){
  if(phone()){w.sheet(title,()=>0,()=>{const b=w.el("div","stk2 popb");const re=()=>b.replaceChildren(...[fn(re,()=>w.unlay())].flat().filter(Boolean));re();return b});return}
  const same=P&&P.a.dataset.k&&P.a.dataset.k===a.dataset.k;shut(false);if(same)return;
  const d=w.el("div","pop");w.at(d,{role:"dialog","aria-label":title});const re=()=>{const f=document.activeElement,k=d.contains(f)?f.dataset.k||f.id:"";d.replaceChildren(...[fn(re,shut)].flat().filter(Boolean));if(k){const e=[...d.querySelectorAll("button,input,select")].find(x=>(x.dataset.k||x.id)===k);if(e)e.focus()}place()};
  document.body.append(d);P={d,a,r:a.getBoundingClientRect(),right};re();const f=d.querySelector("input:not([type=checkbox]):not(:disabled),select:not(:disabled),button:not(:disabled)");if(f)f.focus();
}
addEventListener("pointerdown",e=>{if(P&&!P.d.contains(e.target)&&!(e.target.closest&&e.target.closest("button")===P.a))shut(false)},true);
addEventListener("keydown",e=>{if(!P)return;if(e.key==="Escape"){e.preventDefault();e.stopPropagation();shut()}else if((e.key==="ArrowDown"||e.key==="ArrowUp")&&P.d.contains(e.target)&&e.target.tagName==="BUTTON"){const b=[...P.d.querySelectorAll("button:not(:disabled)")],i=b.indexOf(e.target)+(e.key==="ArrowDown"?1:-1);if(b[i]){e.preventDefault();b[i].focus()}}},true);
/* клавиша Tab увела фокус из окна: оно закрывается */
addEventListener("focusin",e=>{if(P&&!P.d.contains(e.target)&&e.target!==P.a)shut(false)});
addEventListener("resize",()=>shut(false));addEventListener("hashchange",()=>shut(false));

/* ---------- строки ---------- */
function rowsOf(o,s,c0){
  const v=views(o).find(x=>x.id===c0.view)||views(o)[0]||{},F=Object.entries(c0.f||{}).filter(x=>onF(x[1])).map(([k,f])=>[o.cols.find(c=>c.k===k),f]).filter(x=>x[0]);
  const srt=c0.sort,key=JSON.stringify([v.id,F.map(x=>[x[0].k,x[1]]),srt,s.q,o.pick&&o.pick.n,o.rev]);if(s.m&&s.m.key===key&&s.m.rows===o.rows&&s.m.day===new Date().getDate())return s.m.out;
  let l=o.rows;if(o.pick)l=l.filter(o.pick.has);else if(v.f)l=l.filter(r=>v.f(r));
  for(const[c,f]of F)l=l.filter(r=>okF(c,f,r));
  if(s.q.trim()){const q=low(s.q.trim()).split(/\s+/);if(s.tr!==o.rows||s.tv!==o.rev){s.tr=o.rows;s.tv=o.rev;s.tx=new Map()}l=l.filter(r=>{let t=s.tx.get(r);if(t===undefined)s.tx.set(r,t=low(o.cols.map(c=>txt(c,r)).join("\n")+(o.find?"\n"+o.find(r):"")));return q.every(x=>t.includes(x))})}
  const c=srt&&o.cols.find(c=>c.k===srt[0]),d=srt&&srt[1]<0?-1:1;
  if(c){const z=l.map(r=>[c.sort?c.sort(r):c.get(r),r]);z.sort((a,b)=>{const x=a[0],y=b[0];if(no(x)||no(y))return no(x)-no(y);return(typeof x==="number"&&typeof y==="number"?x-y:col.compare(String(x),String(y)))*d});l=z.map(x=>x[1])}
  s.m={key,rows:o.rows,out:l,day:new Date().getDate()};return l;
}
const views=o=>[...(o.views||[{id:"all",t:"Все"}]),...own(o.id).map(x=>({...x,own:true}))];
const colsOf=(o,c)=>{const k=[...(c.order||[]).map(k=>o.cols.find(x=>x.k===k)).filter(Boolean)],a=[...k,...o.cols.filter(x=>!k.includes(x))],f=o.cols[0];return[f,...a.filter(x=>x!==f)]};
const shown=(o,c)=>colsOf(o,c).filter((x,i)=>!i||!((c.hide||{})[x.k]??x.hide));
const VS=["f","sort","order","hide","w"],CS=["order","hide","w"],some=(ks,c)=>Object.fromEntries(ks.map(k=>[k,c[k]??null])),pickS=c=>some(VS,c||{});
/* одинаковые настройки сравниваем без порядка ключей: база его не обещает */
const same1=x=>JSON.stringify(x,(k,v)=>v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(q=>[q,v[q]])):v);

function Table(root,o){
  if(w.held())return;let s=ST.get(o.id);if(!s)ST.set(o.id,s={q:"",page:0,sel:new Set(),open:new Set(),cur:[0,0]});
  s.o=o;const c=cfg(o.id),ph=phone(),key=o.key||(r=>r.id),all=rowsOf(o,s,c),size=ph?s.lim||30:SIZES.includes(c.size)?c.size:50,pages=Math.max(1,Math.ceil(all.length/size));if(s.page>=pages)s.page=pages-1;
  const pg=ph?all.slice(0,size):all.slice(s.page*size,s.page*size+size),cs=shown(o,c),set=x=>{s.page=0;put(o.id,x)},sel=()=>o.rows.filter(r=>s.sel.has(String(key(r)))),V=views(o),vw=V.find(x=>x.id===c.view)||V[0]||{},nF=Object.values(c.f||{}).filter(onF).length;
  root.classList.add("tbl");const load=o.state==="load"&&!o.rows.length;
  /* виды */
  const dirty=vw.own?same1(pickS(c))!==same1(pickS(vw.s)):!!(nF||c.sort),goV=v=>{s.sel.clear();s.open.clear();/* столбцы готовых видов общие. Уходя в свой вид, откладываем их в base, на обратном пути возвращаем */const n=cfg(o.id),base=vw.own?n.base:some(CS,n);set(v.own?{...pickS(v.s),view:v.id,base:base||null}:{...(vw.own?some(CS,n.base||{}):{}),base:null,view:v.id,f:null,sort:v.sort||null})};
  const saveV=()=>{const l=own(o.id).map(x=>x.id===vw.id?{...x,s:pickS(cfg(o.id))}:x);w.setUI({["views/"+o.id]:l});w.render();w.say("Вид сохранён")};
  const newV=e=>pop(e.currentTarget,"Новый вид",(re,end)=>{const i=w.at(w.el("input"),{maxlength:40,id:"tvn","aria-label":"Название вида",placeholder:"Например: Ждут расчёт"}),er=w.at(w.el("p","er"),{role:"alert"}),f=w.el("form","stk2",w.el("p","t2","Запомнит фильтры, порядок и столбцы"),i,er,w.el("div","bar",w.at(w.el("button","b go","Сохранить вид"),{type:"submit"})));f.onsubmit=ev=>{ev.preventDefault();const t=i.value.trim();if(!t){er.textContent="Напиши название";i.focus();return}const id="v"+Date.now().toString(36);w.setUI({["views/"+o.id]:[...own(o.id),{id,t,s:pickS(cfg(o.id))}],["tables/"+o.id]:{...cfg(o.id),view:id,base:vw.own?cfg(o.id).base||null:some(CS,cfg(o.id))}});end();w.render();w.say("Вид сохранён")};return f});
  const delV=()=>{const l=own(o.id),x=l.find(y=>y.id===vw.id);w.setUI({["views/"+o.id]:l.filter(y=>y!==x),["tables/"+o.id]:{...cfg(o.id),...some(CS,cfg(o.id).base||{}),base:null,f:null,sort:null,view:null}});w.render();w.say("Вид удалён","Вернуть",()=>{w.setUI({["views/"+o.id]:[...own(o.id),x]});w.render()})};
  w.draw(w.slot(root,"v","tbv"),[V.map(v=>[v.id,v.t]),vw.id,dirty,o.pick&&o.pick.n,ph,!!o.lead],()=>[o.lead?w.el("div","tbld",o.lead()):null].concat(o.pick?w.el("div","bar tpk",w.el("b","",o.pick.title),w.bt(o.pick.backT||"Назад",o.pick.back,"b","tbback"),w.bt("Показать все",o.pick.clear,"b q","tball")):[w.at(w.el("div","tvs",V.map(v=>w.at(w.bt(v.t,()=>goV(v),"tvb","tv"+v.id),{"aria-pressed":String(v.id===vw.id)}))),{role:"group","aria-label":"Виды"}),dirty&&vw.own?w.bt("Сохранить",saveV,"b q","tvs"):null,w.bt(ph?"Новый вид":"+ вид",newV,"b q","tnewv"),vw.own?w.bt("Удалить вид",delV,"b q","tvdel"):null]));
  /* поиск и кнопки: поле поиска не перерисовывается */
  const bar=w.slot(root,"q","tbq");
  w.draw(w.slot(bar,"s","tbs"),1,()=>{const i=w.at(w.el("input"),{type:"search",placeholder:"Найти","aria-label":"Найти в таблице","data-k":"tq"+o.id});i.value=s.q;let t=0;i.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{s.q=i.value;s.page=0;s.lim=0;w.render()},s.o.rows.length>500?140:0)};return i},"q");
  const doExp=l=>{const z=shown(o,cfg(o.id)),d=new Date();w.saveFile(`${o.file||o.id}-${iso(d).split(".").reverse().join("-")}.csv`,w.Metrics.csv(z.map(x=>x.t),l.map(r=>z.map(x=>x.num&&!x.csv?(no(x.get(r))?"":x.get(r)):txt(x,r)))))};
  const expB=(end,c="b q")=>w.at(w.bt("Выгрузить",()=>{if(end)end();doExp(rowsOf(s.o,s,cfg(o.id)))},c,"tbx"),{disabled:all.length?null:"",title:"Файл для Excel: строки, которые сейчас показаны"});
  w.draw(w.slot(bar,"b","bar"),[nF,ph,w.mob(),all.length>0,!!o.actions,s.on,c.sort,(o.tools||[]).map(x=>x.k)],()=>[w.bt("Фильтр"+(nF?" "+nF:""),filt,"b","tbf"),ph?w.bt("Порядок",sortP,"b","tbo"):w.bt("Столбцы",colP,"b","tbc"),ph&&o.actions?w.bt(s.on?"Готово":"Выбрать",()=>{s.on=!s.on;if(!s.on)s.sel.clear();w.render()},"b","tbsel"):null,w.mob()&&!ph?null:expB(),...(o.tools||[]).map(x=>w.bt(x.t,x.run,x.c||"b go",x.k)),w.mob()&&!ph?w.at(w.bt("⋯",e=>pop(e.currentTarget,"Ещё",(re,end)=>expB(end,"mr"),true),"b","tbm1"),{"aria-label":"Ещё действия с таблицей"}):null]);
  function filt(e){pop(e.currentTarget,"Фильтр",re=>{const c1=cfg(o.id),f=c1.f||{},up=(k,x)=>{const g={...(cfg(o.id).f||{})};if(onF(x))g[k]=x;else delete g[k];set({f:g})};let t=0;const later=g=>{clearTimeout(t);t=setTimeout(g,250)};
    return[w.el("div","tfl",s.o.cols.filter(x=>x.filter).map(x=>{const y=f[x.k]||{},on=()=>(cfg(o.id).f||{})[x.k]||{};if(x.filter==="set"){const op=optsOf(s.o,x);return w.el("details","tfd",w.el("summary","",x.t+(onF(y)?": "+y.in.length:"")),w.el("div","tfo",op.length?op.map(([v,l])=>w.chk(String(l),(y.in||[]).includes(String(v)),z=>{const i=(on().in||[]).filter(q=>q!==String(v));if(z)i.push(String(v));up(x.k,{in:i})})):w.el("p","t3","Значений пока нет")))}
      const i=(k,l,type)=>{const n=w.at(w.el("input"),{type,"aria-label":x.t+", "+l,placeholder:type==="date"?null:l,id:"tf-"+x.k+k});n.value=y[k]||"";n.oninput=()=>later(()=>up(x.k,{...on(),[k]:n.value.trim()}));return n};return w.el("div","tff",w.el("span","t2",x.t),x.filter==="text"?i("t","содержит","search"):w.el("div","tfr",i("a","от",x.filter==="date"?"date":"number"),i("b","до",x.filter==="date"?"date":"number")))})),w.el("div","bar",w.bt("Сбросить",()=>{set({f:null});re()},"b q","tfx"))]})}
  function sortP(e){pop(e.currentTarget,"Порядок",(re,end)=>s.o.cols.flatMap(x=>[[1,isDate(x)?"сначала раньше":x.num?"по возрастанию":"от А до Я"],[-1,isDate(x)?"сначала позже":x.num?"по убыванию":"от Я до А"]].map(([d,t])=>{const cur=c.sort&&c.sort[0]===x.k&&c.sort[1]===d;return w.at(w.bt(`${x.t}: ${t}`,()=>{end();set({sort:cur?null:[x.k,d]})},"mr"),{"aria-pressed":String(!!cur)})})))}
  function colP(e){pop(e.currentTarget,"Столбцы",re=>{const c1=cfg(o.id),l=colsOf(o,c1),mv=(i,d)=>{const a=l.map(x=>x.k),off=x=>(c1.hide||{})[x.k]??x.hide;let j=i+d;/* видимый столбец перешагивает скрытые: иначе нажатие ничего не меняет на экране */if(!off(l[i]))while(l[j+d]&&j+d>0&&off(l[j]))j+=d;if(j<1||j>=a.length)return;a.splice(j,0,a.splice(i,1)[0]);put(o.id,{order:a});re()},wd=(x,d)=>{put(o.id,{w:{...(cfg(o.id).w||{}),[x.k]:Math.max(70,Math.min(600,((cfg(o.id).w||{})[x.k]||x.w||140)+d))}});re()};
    return[w.el("p","t3","Порядок и ширину можно менять и мышью, прямо в шапке"),w.el("div","tcl",l.map((x,i)=>w.el("div","tcr",i?w.chk(x.t,!((c1.hide||{})[x.k]??x.hide),on=>{put(o.id,{hide:{...(cfg(o.id).hide||{}),[x.k]:!on}});re()}):w.el("span","tc0",x.t),w.at(w.bt("Выше",()=>mv(i,-1),"b q","cu"+x.k),{disabled:i<2?"":null,"aria-label":"Выше: "+x.t}),w.at(w.bt("Ниже",()=>mv(i,1),"b q","cd"+x.k),{disabled:!i||i===l.length-1?"":null,"aria-label":"Ниже: "+x.t}),w.at(w.bt("Уже",()=>wd(x,-20),"b q","cn"+x.k),{"aria-label":"Уже: "+x.t}),w.at(w.bt("Шире",()=>wd(x,20),"b q","cw"+x.k),{"aria-label":"Шире: "+x.t})))),w.bt("Вернуть как было",()=>{put(o.id,{order:null,hide:null,w:null});re()},"b q","tcx")]},true)}
  w.draw(w.slot(root,"f","tbch"),[c.f,ph],()=>nF?[...Object.entries(c.f).filter(x=>onF(x[1])).map(([k,f])=>{const x=o.cols.find(y=>y.k===k);if(!x)return null;const b=w.bt(`${x.t}: ${nameF(o,x,f)} ×`,()=>{const g={...c.f};delete g[k];set({f:g})},"tch","tch"+k);return w.at(b,{"aria-label":"Убрать фильтр «"+x.t+"»"})}),w.bt("Сбросить",()=>set({f:null}),"b q","tchx")]:null);
  if(o.error)w.draw(w.slot(root,"e","tbe"),o.error,()=>[w.at(w.el("p","er",o.error),{role:"alert"}),o.retry?w.bt("Повторить",o.retry,"b"):null]);else w.draw(w.slot(root,"e","tbe"),0,()=>null);
  /* тело */
  const wrap=w.slot(root,"b","tbw");if(s.ed&&s.ed.el.isConnected){s.late=true;return foot()}s.ed=null;
  const had=document.activeElement&&wrap.contains(document.activeElement)&&/^T[DH]$/.test(document.activeElement.tagName);
  const none=()=>{const f=o.rows.length&&(o.pick||nF||s.q||vw.f);return w.el("div","pd tb0",w.el("p","t2",f?"По этим условиям ничего нет":typeof o.empty==="string"?o.empty:(o.empty||{}).t||"Записей пока нет"),f&&!o.pick&&(nF||s.q)?w.bt("Сбросить",()=>{s.q="";const i=bar.querySelector("input");if(i)i.value="";set({f:null})},"b","tb0x"):!f&&o.empty&&o.empty.l?w.bt(o.empty.l,o.empty.f,"b go","tb0a"):null)};
  const drew=w.draw(wrap,[load,ph,cs.map(x=>x.k),c.w,c.sort,s.sel.size,!!s.on,o.current,all.length?0:[o.rows.length,s.q,nF],pg.map(r=>[key(r),s.sel.has(String(key(r))),s.open.has(String(key(r)))&&(o.rev||1),cs.map(x=>[x.get(r),x.csv?x.csv(r):0]),o.sig?o.sig(r):0])],()=>load?w.at(w.el("div","tsk",Array.from({length:8},()=>w.el("i"))),{role:"status","aria-label":"Загружаю"}):!pg.length?none():ph?cards():grid());
  if(drew&&had)focusCell();
  function tick(r,on,shift){const k=String(key(r));if(shift&&s.last){const a=all.map(x=>String(key(x))),i=a.indexOf(s.last),j=a.indexOf(k);if(i>=0)for(const x of a.slice(Math.min(i,j),Math.max(i,j)+1))s.sel.add(x)}on?s.sel.add(k):s.sel.delete(k);s.last=k;w.render()}
  function box(r,l){const i=w.at(w.el("input"),{type:"checkbox","aria-label":"Выбрать: "+l,"data-k":"ts"+key(r),tabindex:ph?null:-1});i.checked=s.sel.has(String(key(r)));i.onclick=e=>tick(r,i.checked,e.shiftKey);if(s.on)return i;const lb=w.el("label","tkl");lb.append(i);return lb}
  function cards(){return w.el("div","mls tcs",pg.map(r=>{const l=txt(cs[0],r),body=o.card?o.card(r):null;let x=body;if(!x){const hr=o.href&&o.href(r),nm=hr?w.lnk(l,hr,"cl"):w.el("span","",l);nm.classList.add("nm");if(hr&&o.open)nm.onclick=()=>o.open(r);x=w.el("article","cd tcd",nm,w.el("dl","tdl",cs.slice(1).map(y=>[y,cell(y,r)]).filter(([y,v])=>v!==""&&txt(y,r)!=="").slice(0,5).flatMap(([y,v])=>[w.el("dt","",y.t),w.el("dd","",v)])));if(o.expand)x.append(w.el("div","bar tce",w.bt("Подробнее",()=>w.sheet(l,()=>[key(r),s.o.rev],()=>s.o.expand(s.o.rows.find(z=>key(z)===key(r))||r)),"b q","te"+key(r))))}
    return s.on?w.el("label","tcw"+(s.sel.has(String(key(r)))?" on":""),box(r,l),w.at(x,{inert:""})):x}))}
  function grid(){
    const kw=w.mob()?44:40,ew=w.mob()?44:32,W=x=>(c.w||{})[x.k]||x.w||140,lead=(o.actions?kw:0)+(o.expand?ew:0),t=w.at(w.el("table"),{role:"grid","aria-label":o.title||"Таблица","aria-rowcount":all.length,"aria-colcount":cs.length}),tot=lead+cs.reduce((a,x)=>a+W(x),0);t.style.width=tot+"px";t.style.setProperty("--l1",(o.actions?kw:0)+"px");t.style.setProperty("--l2",lead+"px");
    const g=w.el("colgroup");if(o.actions)g.append(w.at(w.el("col"),{style:"width:"+kw+"px"}));if(o.expand)g.append(w.at(w.el("col"),{style:"width:"+ew+"px"}));for(const x of cs)g.append(w.at(w.el("col"),{style:`width:${W(x)}px`}));
    const hr=w.el("tr");if(o.actions){const i=w.at(w.el("input"),{type:"checkbox","aria-label":"Выбрать строки на странице","data-k":"tsall"}),n=pg.filter(r=>s.sel.has(String(key(r)))).length;i.checked=n===pg.length;i.indeterminate=n>0&&n<pg.length;i.onclick=()=>{for(const r of pg)i.checked?s.sel.add(String(key(r))):s.sel.delete(String(key(r)));w.render()};const lb=w.el("label","tkl");lb.append(i);hr.append(w.el("th","tk",lb))}
    if(o.expand)hr.append(w.el("th","tx1",w.el("span","vh","Подробнее")));
    cs.forEach((x,n)=>{const d=c.sort&&c.sort[0]===x.k?c.sort[1]:0,b=w.bt("",()=>set({sort:!d?[x.k,1]:d>0?[x.k,-1]:null}),"ths","th"+x.k),th=w.at(w.el("th",(n?"":"t1 ")+(x.num?"r":"")),{scope:"col","aria-sort":d?d>0?"ascending":"descending":"none",title:x.hint||null}),rz=w.at(w.el("span","rz"),{"aria-hidden":"true"});b.append(w.el("span","cut",x.t),d?w.el("i","ar"+(d<0?" dn":"")):"");th.append(b,rz);
      rz.onpointerdown=e=>{e.preventDefault();e.stopPropagation();th.draggable=false;const x0=e.clientX,w0=W(x);let z=w0;const cg=g.children[n+(o.actions?1:0)+(o.expand?1:0)];rz.setPointerCapture(e.pointerId);rz.onpointermove=q=>{z=Math.max(70,Math.min(600,w0+q.clientX-x0));cg.style.width=z+"px";t.style.width=tot-w0+z+"px"};rz.onpointerup=rz.onpointercancel=()=>{rz.onpointermove=null;th.draggable=!!n;if(z!==w0)setTimeout(()=>put(o.id,{w:{...(cfg(o.id).w||{}),[x.k]:Math.round(z)}}),80)}};rz.onclick=e=>e.stopPropagation();rz.ondblclick=()=>{const z={...(cfg(o.id).w||{})};delete z[x.k];put(o.id,{w:z})};
      if(n){th.draggable=true;th.ondragstart=e=>{s.drag=x.k;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",x.t)};th.ondragover=e=>{if(s.drag&&s.drag!==x.k){e.preventDefault();const r=th.getBoundingClientRect();th.dataset.d=e.clientX<r.left+r.width/2?"l":"r"}};th.ondragleave=()=>delete th.dataset.d;th.ondragend=()=>{s.drag=""};th.ondrop=e=>{e.preventDefault();const a=colsOf(o,cfg(o.id)).map(y=>y.k),k=s.drag,af=th.dataset.d==="r";delete th.dataset.d;s.drag="";if(!k||k===x.k)return;a.splice(a.indexOf(k),1);a.splice(a.indexOf(x.k)+(af?1:0),0,k);put(o.id,{order:a})}}
      hr.append(th)});
    const tb=w.el("tbody");pg.forEach((r,i)=>{const k=String(key(r)),on=s.sel.has(k),tr=w.at(w.el("tr",on?"on":""),{"aria-selected":o.actions?String(on):null,"data-r":i});if(o.current!=null&&String(o.current)===k)w.at(tr,{"aria-current":"true"});const nm=txt(cs[0],r);
      if(o.actions)tr.append(w.el("td","tk",box(r,nm)));if(o.expand){const op=s.open.has(k),b=w.at(w.bt("",()=>{op?s.open.delete(k):s.open.add(k);w.render()},"tex","te"+k),{"aria-expanded":String(op),"aria-label":"Подробнее: "+nm,tabindex:-1});tr.append(w.el("td","tx1",b))}
      cs.forEach((x,n)=>{const td=w.at(w.el(n?"td":"th",(n?"":"t1 ")+(x.num?"r n":"")+(x.edit?" ed":"")),{"data-c":n,"data-col":x.k,tabindex:i===s.cur[0]&&n===s.cur[1]||i===0&&n===0&&s.cur[0]>=pg.length?0:-1,scope:n?null:"row",title:x.edit?"Двойное нажатие или Enter: изменить":null}),v=cell(x,r),hr=!n&&o.href&&o.href(r);
        if(hr){const a=w.at(w.lnk("",hr,"tnm"),{tabindex:-1});a.append(...[v].flat());if(o.open)a.onclick=()=>o.open(r);td.append(w.el("div","cut",a))}else td.append(w.el("div","cut",v));if(x.edit)td.ondblclick=()=>edit(td,r,x);tr.append(td)});tb.append(tr);
      if(s.open.has(k)&&o.expand){const td=w.at(w.el("td","txp"),{colspan:cs.length+(o.actions?2:1)});td.append(w.el("div","txi",o.expand(r)));tb.append(w.el("tr","txr",td))}});
    t.append(g,w.el("thead","",hr),tb);
    /* свойства onfocusin у элементов нет: только addEventListener */
    t.addEventListener("focusin",e=>{const td=e.target.closest("[data-c]"),tr=td&&td.closest("[data-r]");if(tr){const old=t.querySelector("[data-c][tabindex='0']");if(old&&old!==td)old.tabIndex=-1;td.tabIndex=0;s.cur=[+tr.dataset.r,+td.dataset.c]}});
    t.onclick=e=>{if(!o.href||e.detail>1||e.target.closest("a,button,input,select,textarea,label,.txr,.ed,.tk")||String(getSelection()))return;const tr=e.target.closest("tr[data-r]");if(tr){const r=pg[+tr.dataset.r];if(o.open)o.open(r);location.hash=o.href(r).slice(1)}};
    t.onkeydown=e=>{const td=e.target;if(!td.matches||!td.matches("[data-c]"))return;let[i,n]=s.cur;const r=pg[i],x=cs[n],K=e.key;if(K==="ArrowDown")i++;else if(K==="ArrowUp")i--;else if(K==="ArrowRight")n++;else if(K==="ArrowLeft")n--;else if(K==="Home")n=0;else if(K==="End")n=cs.length-1;else if(K==="PageDown"||K==="PageUp"){e.preventDefault();s.page=Math.max(0,Math.min(pages-1,s.page+(K==="PageDown"?1:-1)));s.cur=[0,n];w.render();return}
      else if(K==="Enter"||K==="F2"){e.preventDefault();if(x.edit)edit(td,r,x);else if(o.href&&K==="Enter"){if(o.open)o.open(r);location.hash=o.href(r).slice(1)}return}else if(K===" "&&o.actions){e.preventDefault();tick(r,!s.sel.has(String(key(r))),e.shiftKey);return}else if(K==="+"&&o.expand){td.closest("tr").querySelector(".tex").click();return}else return;
      e.preventDefault();s.cur=[Math.max(0,Math.min(pg.length-1,i)),Math.max(0,Math.min(cs.length-1,n))];focusCell()};
    return t;
  }
  function focusCell(){const e=wrap.querySelector(`tr[data-r="${s.cur[0]}"] [data-c="${s.cur[1]}"]`)||wrap.querySelector("[data-c]");if(e)e.focus()}
  function edit(td,r,x){
    if(s.ed)return;const E=x.edit,v0=E.get?E.get(r):x.get(r),i=E.type==="select"?w.pickOf(typeof E.opts==="function"?E.opts(r):E.opts,String(v0??""),()=>done()):w.at(w.el("input"),{type:E.type==="date"?"date":"text",maxlength:200});if(E.type!=="select")i.value=E.type==="date"?(v0?w.isoD(v0):""):String(v0??"");const was=i.value,er=w.at(w.el("p","er tee"),{role:"alert"});w.at(i,{"aria-label":x.t+": "+txt(o.cols[0],r)});let busy=false;
    const end=f=>{s.ed=null;s.late=false;if(td.isConnected)td.classList.remove("eding");w.seenDrop(wrap);w.render();if(f)focusCell()};
    async function done(f=true){if(busy||!s.ed)return;if(i.value===was&&!er.textContent)return end(f);busy=true;i.setAttribute("aria-busy","true");let z;try{z=await E.save(r,i.value)}catch{z=false}busy=false;i.removeAttribute("aria-busy");if(z===false||typeof z==="string"){er.textContent=z||"Не сохранилось. Нажми Enter, чтобы повторить";i.setAttribute("aria-invalid","true");if(f)i.focus();return}end(f)}
    td.classList.add("eding");td.replaceChildren(i,er);s.ed={el:i};i.onkeydown=e=>{e.stopPropagation();if(e.key==="Escape"){e.preventDefault();end(true)}else if(e.key==="Enter"){e.preventDefault();done()}};i.onblur=()=>setTimeout(()=>{if(s.ed&&s.ed.el===i&&document.activeElement!==i&&!er.textContent)done(false)},0);i.focus();if(i.select&&E.type!=="date"&&E.type!=="select")i.select();
  }
  function foot(){
    const n=s.sel.size,all1=all.length,nt=typeof o.note==="function"?o.note(all):o.note;w.draw(w.slot(root,"p","tbp"),[all1,s.page,size,ph,load,o.rows.length,nt],()=>load||!all1&&!nt?null:[w.el("p","t2 n",ph?`${Math.min(size,all1)} из ${all1}`:all1?`${s.page*size+1}–${Math.min(all1,(s.page+1)*size)} из ${all1}`:""),nt?w.el("p","t3",nt):null,ph?all1>size?w.bt("Показать ещё",()=>{s.lim=size+30;w.render()},"b","tmore"):null:w.el("div","bar",pages>1?[w.at(w.bt("Назад",()=>{s.page--;wrap.scrollTop=0;w.render()},"b","tprev"),{disabled:s.page?null:"","aria-label":"Предыдущая страница"}),w.at(w.bt("Дальше",()=>{s.page++;wrap.scrollTop=0;w.render()},"b","tnext"),{disabled:s.page<pages-1?null:"","aria-label":"Следующая страница"})]:null,all1>25?w.pickOf(SIZES.map(z=>[z,"По "+z]),size,z=>set({size:+z}),{"aria-label":"Строк на странице","data-k":"tsize",style:"width:auto"}):null)]);
    /* полоса выделения встаёт на место шапки */
    const B=w.slot(root,"m","tbm");B.hidden=!n;w.draw(B,[n,all1,ph],()=>n?[w.el("b","n",`${word(n,"Выбрана","Выбрано","Выбрано")} ${n}`),...(o.actions||[]).map(a=>a.opts?w.bt(a.t,e=>pop(e.currentTarget,a.t,(re,end)=>[a.hint?w.el("p","t3",a.hint):null,...a.opts.map(([v,t])=>w.bt(t,()=>{end();run(a,v)},"mr","ta"+a.k+v))]),"b","ta"+a.k):w.bt(a.t,()=>run(a),"b","ta"+a.k)),w.bt("Выгрузить",()=>doExp(sel()),"b","tax"),n<all1?w.bt(`Выбрать все ${all1}`,()=>{for(const r of all)s.sel.add(String(key(r)));w.render()},"b q","taall"):null,w.bt("Снять",()=>{s.sel.clear();w.render()},"b q","tano")]:null);
  }
  async function run(a,v){const l=sel();const r=await a.run(l,v);if(r!==false){s.sel.clear();s.on=false;w.render()}}
  foot();
}
w.Table=Table;w.pop=pop;w.popShut=shut;w.tableState=id=>ST.get(id);
})(window);
