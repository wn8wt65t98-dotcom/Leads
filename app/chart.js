/* Графики: столбцы, линия, полосы. Одна ось, подсказка мышью, касанием и стрелками, под каждым графиком таблица с теми же числами.
   Тексты попадают на страницу только через textContent */
(function(root){
const NS="http://www.w3.org/2000/svg";
const h=(t,c,...k)=>{const e=document.createElement(t);if(c)e.className=c;for(const x of k.flat())if(x!=null&&x!==false)e.append(x);return e};
const s=(t,a={},...k)=>{const e=document.createElementNS(NS,t);for(const n in a)if(a[n]!=null)e.setAttribute(n,a[n]);e.append(...k);return e};
const F=(v,u)=>root.Metrics.fmt(v,u);
/* короткая подпись оси */
const ax=(v,u)=>u==="money"?v>=1e6?String(Math.round(v/1e5)/10).replace(".",",")+" млн":v>=1e3?Math.round(v/1e3)+" тыс.":String(Math.round(v)):F(v,u);
function top(v){if(!(v>0))return 1;const p=10**Math.floor(Math.log10(v)),x=v/p;return(x<=1?1:x<=2?2:x<=4?4:x<=5?5:x<=8?8:10)*p}
/* подписи отрезков: неделя диапазоном «16–22 дек», месяц словом, день числом */
const MN=["янв","фев","мар","апр","мая","июн","июл","авг","сен","окт","ноя","дек"],ML=["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];
const span=b=>{const a=new Date(b.from),z=new Date(b.to-1),d=x=>x.getDate()+" "+MN[x.getMonth()];return b.by==="month"?ML[a.getMonth()]:b.by!=="week"||a.toDateString()===z.toDateString()?d(a):a.getMonth()===z.getMonth()?a.getDate()+"–"+d(z):d(a)+" – "+d(z)};
const labels=s=>s.map(span),weekly=(t,s)=>s[0]&&s[0].by==="week"?t+", по неделям":t;
const col=(o,i)=>o.series[i].color||(o.series.length===1?"var(--t2)":`var(--c${i+1})`);

function table(o){
  const d=h("details","ctb",h("summary","","Показать таблицей"));let on=false;
  d.addEventListener("toggle",()=>{if(on||!d.open)return;on=true;
    const t=h("table","",h("caption","sr",o.title),h("thead","",h("tr","",h("th","",o.xt||"Дата"),o.series.map(x=>h("th","r",x.t))))),b=h("tbody");
    o.x.forEach((x,i)=>{const r=h("th","",x);r.scope="row";b.append(h("tr","",r,o.series.map(q=>h("td","r",F(q.v[i],o.unit)))))});t.append(b);d.append(h("div","ctw",t))});
  return d;
}
function frame(o){
  const f=h("figure","cht"),tip=h("div","ctip"),box=h("div","cbx");tip.hidden=true;tip.setAttribute("role","status");
  f.append(h("figcaption","",h("b","",o.title),o.series.length>1?h("span","cleg",o.series.map((x,i)=>{const k=h("i",x.dash?"dash":"");k.style.setProperty("--k",col(o,i));return h("span","",k,x.t)})):null),box);
  if(o.note)f.append(h("p","t3 cnt",o.note));f.append(table(o));return{f,tip,box};
}
/* столбцы и линия: общая сетка */
function plot(o,line){
  const{f,tip,box}=frame(o),H=o.h||240,L=(o.unit==="money"||o.unit==="tok"?62:40)+(o.series.some(x=>x.v.some(v=>v<0))?12:0),B=24,T=10,n=o.x.length;let cur=-1,w=0,W=0;
  const V=o.series.flatMap(x=>x.v.map(v=>+v||0)),hi=Math.max(0,...V),lo=Math.min(0,...V),min=lo<0?-top(-lo):0,max=hi>0||!min?top(hi):0,y=v=>T+(H-T-B)*(1-((+v||0)-min)/(max-min));
  const svg=s("svg",{height:H,role:"img",tabindex:0,"aria-label":`${o.title}. ${o.series.map(x=>x.t+": "+o.x.map((t,i)=>t+" "+F(x.v[i],o.unit)).slice(-6).join(", ")).join(". ")}. Стрелками можно посмотреть каждый столбец`});box.append(svg,tip);
  const cx=i=>L+w*(i+.5);
  function show(i){
    cur=i;svg.querySelectorAll(".chov").forEach(x=>x.remove());if(i<0){tip.hidden=true;return}
    svg.prepend(s("rect",line?{class:"chov",x:cx(i)-.5,y:T,width:1,height:H-T-B}:{class:"chov",x:L+w*i,y:T,width:w,height:H-T-B}));
    tip.replaceChildren(h("span","t2",(o.full||o.x)[i]),...o.series.map((x,k)=>{const j=h("i",x.dash?"dash":"");j.style.setProperty("--k",col(o,k));return h("span","crow",o.series.length>1?j:null,h("b","",F(x.v[i],o.unit)),o.series.length>1?h("span","t2",x.t):null)}));
    tip.hidden=false;const tw=tip.offsetWidth;tip.style.left=Math.max(0,Math.min(W-tw,cx(i)-tw/2))+"px";tip.style.top="0px";
  }
  function paint(){
    W=box.clientWidth;if(!W)return;w=(W-L-4)/n;svg.setAttribute("width",W);svg.setAttribute("viewBox",`0 0 ${W} ${H}`);svg.replaceChildren();
    for(const k of max===1&&["n","x"].includes(o.unit)?[0,1]:min<0?[min,0,...(max?[max]:[])]:[0,max/2,max]){svg.append(s("line",{class:"cgr",x1:L,x2:W,y1:y(k),y2:y(k)}));const t=s("text",{class:"cax",x:L-8,y:y(k)+4,"text-anchor":"end"});t.textContent=k<0?"−"+ax(-k,o.unit):ax(k,o.unit);svg.append(t)}
    const lw=Math.max(62,Math.max(...o.x.map(x=>String(x).length))*7.4+14),every=Math.max(1,Math.ceil(n/Math.max(1,Math.floor((W-L)/lw))));
    o.x.forEach((x,i)=>{if((n-1-i)%every)return;const t=s("text",{class:"cax",x:Math.max(o.x[i].length*3.6,Math.min(W-o.x[i].length*3.6,cx(i))),y:H-6,"text-anchor":"middle"});t.textContent=x;svg.append(t)});
    if(line)o.series.forEach((x,k)=>{/* step: остаток меняется ступенькой, между датами он стоит */const p=x.v.map((v,i)=>i&&o.step?`H${cx(i).toFixed(1)}V${y(v).toFixed(1)}`:`${i?"L":"M"}${cx(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");svg.append(s("path",{d:p,class:"cln"+(x.dash?" dash":""),style:`stroke:${x.dash?"var(--t3)":o.series.length===1?"var(--tx)":col(o,k)}`}));const i=n-1;if(!x.dash)svg.append(s("circle",{cx:cx(i),cy:y(x.v[i]),r:4,class:"cdot",style:`fill:${o.series.length===1?"var(--tx)":col(o,k)}`}))});
    else{const m=o.series.length,g=2,bw=Math.max(2,Math.min(24,(w*.7-g*(m-1))/m));
      o.x.forEach((_,i)=>{const on=o.series.map((x,k)=>+x.v[i]>0?k:-1).filter(k=>k>=0),q=on.length;/* столбец один: стоит по центру отрезка */o.series.forEach((x,k)=>{const v=+x.v[i]||0;if(v<=0)return;const X=cx(i)-(bw*q+g*(q-1))/2+on.indexOf(k)*(bw+g),Y=y(v),hh=Math.max(1,H-B-Y),r=Math.min(4,bw/2,hh);
        svg.append(s("path",{d:`M${X} ${Y+hh}V${Y+r}q0 ${-r} ${r} ${-r}h${bw-2*r}q${r} 0 ${r} ${r}V${Y+hh}z`,style:`fill:${m===1&&i===n-1&&!x.color?"var(--tx)":col(o,k)}`}))})})}
    if(cur>=0)show(cur);
  }
  const at=e=>{const r=svg.getBoundingClientRect(),i=Math.floor((e.clientX-r.left-L)/w);return i>=0&&i<n?i:-1};
  svg.addEventListener("pointermove",e=>show(at(e)));svg.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse")show(-1)});
  svg.addEventListener("click",e=>{const i=at(e);show(i);if(i>=0&&o.onPick)o.onPick(i)});if(o.onPick)svg.style.cursor="pointer";
  svg.addEventListener("keydown",e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(d){e.preventDefault();show(cur<0?n-1:Math.max(0,Math.min(n-1,cur+d)))}else if(e.key==="Escape")show(-1);else if((e.key==="Enter"||e.key===" ")&&cur>=0&&o.onPick){e.preventDefault();o.onPick(cur)}});
  svg.addEventListener("blur",()=>show(-1));
  const ro=new ResizeObserver(()=>{if(box.clientWidth!==W)paint()});ro.observe(box);return f;
}
/* полосы: подпись, полоса, число. Каждая строка нажимается */
function hbars(o){
  const x=o.series[0],max=Math.max(1,...x.v.map(v=>+v||0)),few=o.unit==="n"&&max<=3,/* до трёх штук: список, полосы ничего не добавляют */f=h("figure","cht"),l=h("ol","chb"+(few?" few":""));
  f.append(h("figcaption","",h("b","",o.title)));
  o.x.forEach((t,i)=>{const b=h("i"),v=+x.v[i]||0,r=h(o.onPick&&v?"button":"div","chr",h("span","cut",t),few?null:h("span","ctr",b),h("b","r",F(x.v[i],o.unit)),o.extra?h("span","t3 cex",o.extra[i]||""):null);b.style.width=v?Math.max(1,v/max*100)+"%":"0";if(o.color)b.style.background=o.color;r.title=t+(o.extra&&o.extra[i]?": "+o.extra[i]:"");if(r.tagName==="BUTTON"){r.type="button";r.onclick=()=>o.onPick(i)}l.append(h("li","",r))});
  f.append(l);if(o.note)f.append(h("p","t3 cnt",o.note));return f;
}
const css=`.cht{margin:0}.cht figcaption{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:baseline;margin-bottom:8px}.cleg{display:flex;gap:4px 14px;flex-wrap:wrap;color:var(--t2);font-size:var(--f5)}
.cleg>span,.crow{display:flex;align-items:center;gap:6px}.cleg i,.crow i{width:10px;height:10px;border-radius:2px;background:var(--k);flex:none}.cleg i.dash,.crow i.dash{height:0;border-top:2px dashed var(--t3);background:none;border-radius:0}
.cbx{position:relative}.cbx svg{display:block;touch-action:pan-y;outline-offset:2px}.cax{fill:var(--t3);font-size:13px;font-variant-numeric:tabular-nums}.cgr{stroke:var(--ln)}.chov{fill:var(--on)}.cln{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.cln.dash{stroke-dasharray:4 5}.cdot{stroke:var(--bg);stroke-width:2}
.ctip{position:absolute;pointer-events:none;background:var(--sf);border:1px solid var(--bd);border-radius:6px;padding:6px 10px;font-size:var(--f5);max-width:240px;z-index:2;font-variant-numeric:tabular-nums}
.ctb{margin-top:6px;font-size:var(--f5)}.ctb summary{color:var(--t2);padding:6px 0;width:fit-content}.ctw{overflow:auto;max-height:280px}.ctb table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}.ctb th,.ctb td{padding:6px 12px 6px 0;border-top:1px solid var(--ln);font-weight:400;text-align:left}.ctb .r,.chr .r{text-align:right}.cnt{margin-top:6px;font-size:var(--f5)}
.chb{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:minmax(90px,180px) minmax(60px,480px) max-content max-content;justify-content:start;column-gap:12px}.chb.few{grid-template-columns:minmax(90px,240px) max-content max-content}.chb>li{display:grid;grid-column:1/-1;grid-template-columns:subgrid}.chr{display:grid;grid-column:1/-1;grid-template-columns:subgrid;align-items:center;min-height:30px;padding:4px 0;border-radius:4px;border:0;background:none;color:inherit;font:inherit;text-align:left}button.chr:hover{background:var(--on)}.ctr{height:8px;border-radius:2px;background:var(--sf)}button.chr:hover .ctr{background:var(--bg)}.ctr i{display:block;height:8px;border-radius:2px;background:var(--t2)}.chr b{font-variant-numeric:tabular-nums;font-weight:500}.cex{max-width:260px;font-size:var(--f5);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}@media(max-width:1199px){.chr{min-height:44px}}@media(max-width:699px){.chb{grid-template-columns:minmax(90px,150px) minmax(60px,1fr) max-content;justify-content:stretch}.chb.few{grid-template-columns:minmax(0,1fr) max-content}.cex{grid-column:1/-1;max-width:none;white-space:normal;line-height:18px}}@media(max-width:1199px){.ctb summary{padding:12px 0}}`;
document.head.append(Object.assign(document.createElement("style"),{textContent:css}));
root.Chart={labels,weekly,bars:o=>plot(o,false),line:o=>plot(o,true),/* суммы и количества за отрезок: столбцы. Линия соединяла бы дни без событий */
auto:o=>plot(o,o.x.length>62),hbars};
})(window);
