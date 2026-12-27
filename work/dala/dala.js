/* DALA: каталог, страницы средств, корзина */
const P={"saumal":{"n":"Крем «Саумал»","w":"Саумал","v":[["50\u00a0мл",12900]],"m":12,"o":0},"kobik":{"n":"Пенка «Көбік»","w":"Көбік","v":[["150\u00a0мл",7900]],"m":16,"o":1},"tuz":{"n":"Скраб «Тұз»","w":"Тұз","v":[["200\u00a0мл",9900]],"m":54,"o":2},"zhebir":{"n":"Тоник «Жебір»","w":"Жебір","v":[["150\u00a0мл",8900],["250\u00a0мл",12900]],"m":84,"o":3},"zhusan":{"n":"Масло «Жусан»","w":"Жусан","v":[["30\u00a0мл",14900],["50\u00a0мл",21900]],"m":9,"o":4},"shyrgana":{"n":"Бальзам «Шырғанақ»","w":"Шырғанақ","v":[["15\u00a0мл",3900]],"m":32,"o":5}},SETS={"utro": ["kobik", "zhebir", "saumal"], "vecher": ["kobik", "zhusan", "shyrgana"]},WM="<svg viewBox=\"0 -676 3115 692\" class=\"wm\" role=\"img\" aria-label=\"DALA\"><clipPath id=\"wr\"><path d=\"M0 -251H900V20H0z\"/></clipPath><path fill=\"currentColor\" d=\"M65 0V-20L145 -50V-610L65 -640V-660H333Q444 -660 522 -621Q599 -582 640 -514Q680 -446 680 -360Q680 -253 635 -172Q590 -91 510 -46Q431 0 326 0ZM323 -613H223V-47H334Q415 -47 474 -82Q533 -117 566 -180Q598 -244 598 -329Q598 -415 566 -479Q534 -543 472 -578Q411 -613 323 -613ZM881 0V-20L940 -44L1196 -665H1231L1484 -46L1548 -20V0H1315V-20L1401 -46L1323 -241H1076L999 -45L1085 -20V0ZM1094 -288H1304L1198 -551ZM1752 0V-20L1831 -50V-610L1752 -640V-660H1999V-640L1909 -610V-47H2163L2223 -218H2240V0ZM2415 0V-20L2474 -44L2730 -665H2765L3018 -46L3082 -20V0H2849V-20L2935 -46L2857 -241H2610L2533 -45L2619 -20V0ZM2628 -288H2838L2732 -551Z\"/><path fill=\"currentColor\" stroke=\"currentColor\" stroke-width=\"16\" clip-path=\"url(#wr)\" d=\"M323 -613H223V-47H334Q415 -47 474 -82Q533 -117 566 -180Q598 -244 598 -329Q598 -415 566 -479Q534 -543 472 -578Q411 -613 323 -613Z\"/></svg>";
(()=>{const {$,$$,fmt,pl,esc}=Kit,R=document.documentElement.dataset.root||"",IMG=R+"../assets/img/";
const FREE=25000,SH={almaty:1500,kz:2500},MAX=20;
const price=(id,v)=>P[id].v[v][1],thumb=id=>`${IMG}dala2-${id}-p-s.webp`;
/* корзина живёт в браузере покупателя: {id, v: номер объёма, q: штук} */
let C=[];const load=()=>{try{C=JSON.parse(localStorage.getItem("dala_cart")||"[]").filter(x=>P[x.id]&&P[x.id].v[x.v]&&x.q>=1).map(x=>({id:x.id,v:x.v,q:Math.min(MAX,Math.floor(x.q))}))}catch(e){C=[]}};
const cnt=()=>C.reduce((s,x)=>s+x.q,0),sum=()=>C.reduce((s,x)=>s+price(x.id,x.v)*x.q,0),find=(id,v)=>C.find(x=>x.id===id&&x.v===v);
function save(){try{localStorage.setItem("dala_cart",JSON.stringify(C))}catch(e){}head()}
function head(){const n=cnt();$("#cnt").textContent=n;$("#cw1").textContent=pl(n,"средство","средства","средств")}
function put(id,v,q){const x=find(id,v);if(x)x.q=Math.max(0,Math.min(MAX,x.q+q));else if(q>0)C.push({id,v,q:Math.min(MAX,q)});C=C.filter(x=>x.q);save()}
let tt;function toast(id,text){const n=cnt(),t=$("#tst");t.innerHTML=`<img src="${thumb(id)}" alt=""><p>${text}<small>${n} ${pl(n,"средство","средства","средств")}, ${fmt(sum())}</small></p><a class="btn" href="${R}cart/">Оформить</a>`;t.classList.add("on");clearTimeout(tt);const hide=()=>{if(t.matches(":hover")||t.contains(document.activeElement))tt=setTimeout(hide,2500);else t.classList.remove("on")};tt=setTimeout(hide,5000)}
load();head();addEventListener("pageshow",e=>{if(e.persisted){load();head();sync()}});addEventListener("storage",e=>{if(e.key==="dala_cart"){load();head();sync()}});
let sync=()=>{};

/* ---------- первый экран: выбор места ---------- */
if($("#dy")){const sc=$("#sc"),hl=$("#hl");
const wake=p=>{const s=$("source[data-srcset]",p),i=$("img[data-src]",p);if(s){s.srcset=s.dataset.srcset;s.removeAttribute("data-srcset")}if(i){i.src=i.dataset.src;i.removeAttribute("data-src")}return $("img",p)};
let want="zhusan";Kit.pick($("#dy"),async(id,b)=>{want=id;const p=$(`[data-s=${id}]`,sc),im=wake(p);hl.href=id+"/";hl.textContent=`${P[id].n}, ${P[id].v[1]?"от ":""}${fmt(price(id,0))}`;b.scrollIntoView({block:"nearest",inline:"center",behavior:"smooth"});
try{await im.decode()}catch(e){}if(want!==id)return;$$("picture",sc).forEach(x=>{x.classList.toggle("on",x===p);$("img",x).alt=x===p?`${P[id].n}, упаковка в степи`:""})});
$$("#dy button").forEach(b=>b.addEventListener("pointerenter",()=>wake($(`[data-s=${b.dataset.v}]`,sc)),{once:true}));
{const a=$("[aria-pressed=true]",$("#dy"));$("#dy").scrollLeft=a.offsetLeft-20}
const h=$(".hp"),mq=matchMedia("(max-width:760px)"),f=()=>h.hidden=!mq.matches;f();mq.addEventListener("change",f)}

/* ---------- каталог ---------- */
const gr=$("#gr");if(gr){const cards=$$(".p",gr),base=cards.slice();let skin="",cat="",so="",q="";
/* казахские буквы можно не набирать: «коб», «шырганак» и «туз» тоже находят */
const nz=s=>s.toLowerCase().replace(/ё/g,"е").replace(/[ғ]/g,"г").replace(/[қ]/g,"к").replace(/[ұүў]/g,"у").replace(/ө/g,"о").replace(/і/g,"и").replace(/ә/g,"а").replace(/ң/g,"н").replace(/һ/g,"х").replace(/[^a-zа-я0-9 ]/g," ");
const words=new Map(cards.map(c=>[c,nz(c.dataset.q)])),vi=c=>{const b=$(".vol [aria-pressed=true]",c);return b?+b.dataset.v:0};
function paint(c){const id=c.dataset.id,v=vi(c),x=find(id,v),n=P[id].n;$("[data-pr]",c).textContent=fmt(price(id,v));const box=$("[data-ad]",c),f=box.contains(document.activeElement)&&document.activeElement.dataset.a;
box.innerHTML=x?`<span class="qt" role="group" aria-label="${n}, количество"><button type="button" data-a="-1" aria-label="Меньше">−</button><span>${x.q}</span><button type="button" data-a="1" aria-label="Больше">+</button></span>`:`<button type="button" class="add" data-a="1" aria-label="${n}, ${P[id].v[v][0]}: в корзину">В корзину</button>`;
if(f)($(`[data-a="${f}"]`,box)||$("[data-a]",box)).focus({preventScroll:true})}
sync=()=>cards.forEach(paint);sync();
gr.addEventListener("click",e=>{const c=e.target.closest(".p");if(!c)return;const a=e.target.closest("[data-a]"),b=e.target.closest(".vol button");
if(b){$$(".vol button",c).forEach(x=>x.setAttribute("aria-pressed",x===b));paint(c)}
if(a){const id=c.dataset.id,v=vi(c),was=find(id,v),d=+a.dataset.a;put(id,v,d);a.focus();paint(c);if(d>0&&!was)toast(id,`${P[id].n}, ${P[id].v[v][0]}`)}
const l=e.target.closest("a.im,h3 a");if(l&&"startViewTransition" in document)$(".im",c).style.viewTransitionName="prod"});
addEventListener("pageshow",()=>$$(".im",gr).forEach(x=>x.style.viewTransitionName=""));
function show(){const t=nz(q).split(/\s+/).filter(Boolean);let a=base.filter(c=>(!skin||c.dataset.skin.split(" ").includes(skin))&&(!cat||c.dataset.cat===cat)&&t.every(w=>(" "+words.get(c)).includes(" "+w)));
const pr=c=>price(c.dataset.id,0);if(so==="up")a.sort((x,y)=>pr(x)-pr(y));if(so==="down")a.sort((x,y)=>pr(y)-pr(x));if(so==="main")a.sort((x,y)=>P[y.dataset.id].m-P[x.dataset.id].m);
gr.style.gridAutoFlow=so?"row":"";gr.classList.toggle("even",!!so);base.forEach(c=>c.hidden=!a.includes(c));a.forEach(c=>gr.append(c));const n=a.length;$("#no").hidden=!!n;gr.hidden=!n;$("#nt").textContent=q.trim()?`По запросу «${q.trim()}» ничего нет. На полке шесть средств: масло, крем, тоник, бальзам, скраб и пенка`:"Такого сочетания нет: для этой кожи средств в разделе пока не сделали";$("#lv").textContent=n?`${n} ${pl(n,"средство","средства","средств")}`:"Ничего не нашлось";$("#qx").hidden=!q}
Kit.pick($("#sk"),v=>{skin=v;show()});Kit.pick($("#ct"),v=>{cat=v;show()});$("#so").onchange=e=>{so=e.target.value;show()};
$("#q").addEventListener("input",e=>{q=e.target.value;show()});$("#fd").addEventListener("submit",e=>{e.preventDefault();$("#q").blur()});$("#qx").onclick=()=>{$("#q").value=q="";show();$("#q").focus()};
/* после «назад» браузер возвращает поля, товары подстраиваем под них */
addEventListener("pageshow",()=>{so=$("#so").value;q=$("#q").value;if(so||q)show()});
$("#nr").onclick=()=>{q=skin=cat="";$("#q").value="";["#sk","#ct"].forEach(s=>$$("button",$(s)).forEach((b,i)=>b.setAttribute("aria-pressed",!i)));show();$("#q").focus()}}

/* ---------- наборы и состав ---------- */
$$("[data-set]").forEach(b=>b.onclick=()=>{const s=SETS[b.dataset.set];s.forEach(id=>put(id,0,1));sync();toast(s[0],b.dataset.set==="utro"?"Утренний набор в корзине":"Вечерний набор в корзине")});
if($("#pk"))Kit.pick($("#pk"),v=>$$("[data-c]").forEach(x=>x.hidden=x.dataset.c!==v));

/* ---------- страница средства ---------- */
const one=$("main[data-id]");if(one){const id=one.dataset.id;let v=0,q=1;const b=$("#pa"),draw=()=>{$("#qn").textContent=q;b.textContent=`В корзину, ${fmt(price(id,v)*q)}`;$("[data-q='-1']").disabled=q<2};draw();
if($(".vol[role]"))Kit.pick($(".vol"),x=>{v=+x;draw()});$$("[data-q]").forEach(x=>x.onclick=()=>{q=Math.max(1,Math.min(MAX,q+ +x.dataset.q));draw()});
b.onclick=()=>{put(id,v,q);toast(id,`${P[id].n}, ${P[id].v[v][0]}${q>1?`, ${q} шт.`:""}`);q=1;draw()}}

/* ---------- корзина и оформление ---------- */
const cw=$("#cw");if(cw){let F={to:"almaty",pay:"link",n:"",t:"",city:"",adr:""};try{F={...F,...JSON.parse(sessionStorage.getItem("dala_form")||"{}")}}catch(e){}
if(!SH[F.to])F.to="almaty";
const keep=()=>{try{sessionStorage.setItem("dala_form",JSON.stringify(F))}catch(e){}},ship=()=>sum()>=FREE?0:SH[F.to];
const line=(x,i)=>`<li class="li"><img src="${thumb(x.id)}" alt="" width="600" height="909"><div><a href="../${x.id}/">${P[x.id].n}</a><small>${P[x.id].v[x.v][0]}, ${fmt(price(x.id,x.v))}</small></div><b>${fmt(price(x.id,x.v)*x.q)}</b><div class="q"><span class="qt" role="group" aria-label="${P[x.id].n}, количество"><button type="button" data-m="${i}" aria-label="Меньше">−</button><span>${x.q}</span><button type="button" data-p="${i}" aria-label="Больше"${x.q>=MAX?" disabled":""}>+</button></span><button type="button" class="rm" data-r="${i}" aria-label="Убрать ${P[x.id].n}">Убрать</button></div></li>`;
const totals=()=>{const s=sum(),n=cnt(),d=ship();return `${WM}<ul><li><span>${n} ${pl(n,"средство","средства","средств")}</span><span>${fmt(s)}</span></li><li><span>Доставка ${F.to==="almaty"?"по Алматы":"по Казахстану"}</span><span>${d?fmt(d):"бесплатно"}</span></li></ul><div class="fr">${s>=FREE?`Заказ от ${fmt(FREE)}, доставка бесплатная`:`До бесплатной доставки ${fmt(FREE-s)}`}<i style="--v:${Math.min(100,s/FREE*100)}%"></i></div><p class="to">Итого<b>${fmt(s+d)}</b></p><button class="btn" form="of">Оформить заказ</button><p class="dnote">Это демо: заказ никуда не отправится, оплаты нет</p>`};
const empty=()=>{cw.innerHTML=`<h1>Корзина</h1><div class="emp" style="margin-top:28px"><p>Пока пусто. Начните с масла «Жусан» или с утреннего набора</p><a class="btn" href="../#shop">Открыть каталог</a></div>`};
function build(){if(!C.length)return empty();
cw.innerHTML=`<h1>Корзина</h1><div class="cg2"><div class="cl1"><ul id="ls"></ul><form id="of" novalidate>
<fieldset><legend>Куда привезти</legend><div class="rd"><label><input type="radio" name="to" value="almaty"><span>Алматы<small>курьер, ${fmt(SH.almaty)}</small></span></label><label><input type="radio" name="to" value="kz"><span>Другой город Казахстана<small>почта, ${fmt(SH.kz)}</small></span></label></div>
<div class="ff" style="margin-top:18px"><div class="f al" id="fc"><label for="city">Город</label><input id="city" autocomplete="address-level2"><em>Напишите город</em></div><div class="f al"><label for="adr">Улица, дом, квартира</label><input id="adr" autocomplete="street-address"><em>Напишите адрес с номером дома</em></div></div></fieldset>
<fieldset><legend>Кому</legend><div class="ff"><div class="f"><label for="n">Имя</label><input id="n" autocomplete="name"><em>Напишите имя</em></div><div class="f"><label for="t">Телефон с WhatsApp</label><input id="t" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7 701 000 00 00"><em>Нужен номер из 11 цифр</em></div></div></fieldset>
<fieldset><legend>Как оплатить</legend><div class="rd"><label><input type="radio" name="pay" value="link"><span>По ссылке<small>менеджер пришлёт в WhatsApp</small></span></label><label><input type="radio" name="pay" value="cash"><span>Курьеру<small>только в Алматы</small></span></label></div></fieldset></form></div>
<div class="cl2"><div class="rcp" id="rc" aria-live="polite"></div></div></div>`;
Kit.phone($("#t"));["n","t","city","adr"].forEach(k=>{const i=$("#"+k);i.value=F[k];["input","change"].forEach(z=>i.addEventListener(z,()=>{F[k]=i.value;keep();if(i.closest(".f").classList.contains("bad"))check(k)}))});
$$("input[type=radio]").forEach(r=>r.onchange=()=>{F[r.name]=r.value;opts();rc()});opts();ls();rc()}
function opts(){const kz=F.to==="kz";if(kz&&F.pay==="cash")F.pay="link";$$("input[type=radio]").forEach(r=>{r.checked=F[r.name]===r.value;if(r.value==="cash")r.disabled=kz});$("#fc").hidden=!kz;keep()}
const ls=()=>$("#ls").innerHTML=C.map(line).join(""),rc=()=>$("#rc").innerHTML=totals();
const OK={n:v=>/[a-zа-яёәғқңөұүһі]{2}/i.test(v.trim()),t:v=>v.replace(/\D/g,"").length===11,city:v=>F.to!=="kz"||v.trim().length>1,adr:v=>v.trim().length>4&&/\d/.test(v)};
function check(k){const i=$("#"+k),ok=OK[k](i.value),f=i.closest(".f"),e=$("em",f);e.id="e-"+k;f.classList.toggle("bad",!ok);i.setAttribute("aria-invalid",!ok);ok?i.removeAttribute("aria-describedby"):i.setAttribute("aria-describedby",e.id);return ok}
cw.addEventListener("click",e=>{const b=e.target.closest("[data-m],[data-p],[data-r]");if(!b)return;const d=b.dataset,k=d.m??d.p??d.r,x=C[k],w=d.m!==undefined?"m":d.p!==undefined?"p":"r";if(w==="r"||w==="m"&&x.q<2)C.splice(k,1);else x.q+=w==="p"?1:-1;save();if(!C.length){empty();$("a",cw).focus();return}ls();rc();($(`[data-${w}="${k}"]`,cw)||$("#ls button")).focus({preventScroll:true})});
cw.addEventListener("submit",e=>{e.preventDefault();const bad=(F.to==="kz"?["city"]:[]).concat("adr","n","t").filter(k=>!check(k));if(bad.length){$("#"+bad[0]).focus();return}
const list=C.map(x=>`<li><span>${P[x.id].n}, ${P[x.id].v[x.v][0]}${x.q>1?` × ${x.q}`:""}</span><span>${fmt(price(x.id,x.v)*x.q)}</span></li>`).join(""),d=ship(),all=sum()+d,where=(F.to==="almaty"?"Алматы":F.city.trim())+", "+F.adr.trim();
cw.innerHTML=`<div class="okk"><div><h1 tabindex="-1">Заказ собран</h1><p>${esc(F.n.trim())}, это демо: заказ никуда не отправлен, деньги не списаны</p><p>В рабочем магазине он сразу пришёл бы владельцу в Telegram, а вам на ${esc(F.t)} ${F.pay==="link"?"прислали бы ссылку на оплату":"позвонил бы курьер"}</p><div class="ac"><a class="btn" href="../#shop">Вернуться в каталог</a></div></div><div class="rcp">${WM}<ul>${list}<li><span>Доставка</span><span>${d?fmt(d):"бесплатно"}</span></li></ul><div class="fr">${esc(where)}<br>${F.pay==="link"?"Оплата по ссылке":"Оплата курьеру"}</div><p class="to">Итого<b>${fmt(all)}</b></p></div></div>`;
C=[];save();const h=$("h1",cw);h.style.outline="none";h.focus({preventScroll:true});scrollTo(0,0)});
sync=build;build()}
if(location.hash==="#cart")location.replace(R+"cart/")})();
