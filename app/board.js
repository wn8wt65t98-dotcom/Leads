/* Доска сделок: шесть этапов столбцами. Карточку переносят мышью или меню «Этап», оба пути идут через обычную смену этапа */
{
const MT=window.Metrics,LM={};let from="";
const money=l=>{const d=C0.deal(l);return stg(l)>=4?d.sum:MT.offer(l)};
function board(root,list){
  const F=facts(),risk=MT.risk(F),cols=C0.STAGES.map((t,i)=>({t,i,rows:list.filter(l=>stg(l)===i&&!l.stop).sort((a,b)=>(risk[b.id]||0)-(risk[a.id]||0)||(a.prio||2)-(b.prio||2)||(b.score||0)-(a.score||0))}));
  draw(root,[cols.map(c=>c.rows.slice(0,LM[c.i]||30).map(l=>[l.id,l.name,nextOf(l),money(l),risk[l.id],l.prio])),cols.map(c=>c.rows.length),dk()],()=>{const w=el("div","brd",cols.map(c=>{
    const sum=c.rows.reduce((s,l)=>s+(money(l)||0),0),lim=LM[c.i]||30,b=el("section","brc",el("div","brh",el("h2","",c.t),el("span","t3",String(c.rows.length)),sum?el("span","t2",MT.fmt(sum,"money")):null),
      el("div","brl",c.rows.length?c.rows.slice(0,lim).map(l=>card(l,risk[l.id])):el("p","t3 bre","Пусто"),c.rows.length>lim?bt("Показать ещё "+Math.min(30,c.rows.length-lim),()=>{LM[c.i]=lim+30;render()},"b q"):null));
    b.setAttribute("aria-label",c.t+", клиентов "+c.rows.length);
    b.ondragover=e=>{if(!from)return;e.preventDefault();b.classList.add("on")};b.ondragleave=e=>{if(!b.contains(e.relatedTarget))b.classList.remove("on")};
    b.ondrop=e=>{e.preventDefault();b.classList.remove("on");const l=lead(from);from="";if(l&&stg(l)!==c.i)toStage(l,c.i)};return b}));/* пустой этап узкий, место отдаём занятым */if(!mob())w.style.gridTemplateColumns=cols.map(c=>c.rows.length?"minmax(220px,1fr)":"200px").join(" ");return w},"brd");
}
function card(l,r){
  const n=nextOf(l),m=money(l),a=lnk(l.name,"#clients-"+slug(l.id),"brn"),s=at(bt("Этап",e=>pop(e.currentTarget,"Перенести: "+l.name,(re,end)=>C0.STAGES.map((t,i)=>at(bt(t,()=>{end();const x=lead(l.id);if(x&&stg(x)!==i)toStage(x,i)},"mr","bst"+i),{disabled:i===stg(l)?"":null}))),"b q bstg"),{"aria-label":"Сменить этап: "+l.name}),
    e=el("article","brk"+(r>=2?" hot":""),a,m?el("b","n",MT.fmt(m,"money")):null,n?el("p","t2",n.what,n.at?el("span",n.late?"my1":"t3",", "+(n.late?"просрочено, ":"")+(day(n.at)?"сегодня":dm(n.at))):null):null,l.prio===1?el("p","t3","Высокий приоритет"):null,s);
  a.draggable=false;e.draggable=true;e.ondragstart=x=>{from=l.id;x.dataTransfer.effectAllowed="move";x.dataTransfer.setData("text/plain",l.id);e.classList.add("mv")};e.ondragend=()=>{from="";e.classList.remove("mv")};return e;
}
document.head.append(Object.assign(document.createElement("style"),{textContent:`.brd{display:grid;grid-template-columns:repeat(6,minmax(200px,1fr));gap:0;overflow-x:auto;height:100%;min-height:420px}.brc{display:flex;flex-direction:column;border-right:1px solid var(--ln);min-width:0}.brc:last-child{border:0}.brc.on{background:var(--sf)}.brh{display:flex;gap:8px;align-items:baseline;padding:12px;border-bottom:1px solid var(--ln);font-size:var(--f5)}.brh h2{font-size:var(--f4);line-height:20px}.brh .t2{margin-left:auto}.brl{overflow-y:auto;padding:8px;display:grid;gap:8px;align-content:start;flex:1}.bre{padding:8px 4px}
.brk{background:var(--sf);border:1px solid var(--ln);border-radius:6px;padding:10px;display:grid;gap:4px;cursor:grab;font-size:var(--f5)}.brk:hover{border-color:var(--bd)}.brk.mv{opacity:.5}.brn{font-weight:600;font-size:var(--f4);text-decoration:none;overflow-wrap:anywhere}.brk .bstg{justify-self:start;min-height:32px;height:32px;padding:0 6px;margin:2px 0 -4px -6px;font-size:var(--f5);color:var(--t2)}@media(min-width:1200px) and (hover:hover){.brk{position:relative}.brk .bstg{position:absolute;right:6px;bottom:6px;margin:0;padding:0 10px;background:var(--on);color:var(--tx);opacity:0}.brk:hover .bstg,.brk:focus-within .bstg{opacity:1}}@media(max-width:1199px){.brk .bstg{height:44px;min-width:56px;text-align:left;justify-content:flex-start}.brd{grid-template-columns:repeat(6,240px)}}`}));
window.board=board;
}
