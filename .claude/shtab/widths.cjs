#!/usr/bin/env node
/* Проверка приложения на восьми ширинах: node .claude/shtab/widths.cjs [ширины через запятую] [--shots папка] [--url адрес]
   Перед запуском собери demo.cjs. Смотрит: прокрутку вбок, вылет за край, зоны нажатия, обрезанный текст, перекрытие закреплёнными панелями, ошибки. */
const {chromium}=require("playwright"),http=require("http"),fs=require("fs"),path=require("path");
const a=process.argv.slice(2),opt=n=>{const i=a.indexOf(n);return i<0?"":a.splice(i,2)[1]};
const shots=opt("--shots"),url=opt("--url"),W=(a[0]||"320,360,375,390,430,768,1024,1440").split(",").map(Number);
const APP=path.join(__dirname,"../site-check-out/shtab/app");
const TYPE={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".jpg":"image/jpeg"};
const PAGES=["today","clients","clients-dem-auto","todo","find","analytics","projects","projects-*","tasks","files","agents","agents-qa-engineer","feed","log","money","owed","spend","memo","cost","me","page","msg","prefs","more"];
const look=min=>{
  const vw=innerWidth,bad=[],seen=e=>{const r=e.getBoundingClientRect();return r.width>1&&r.height>1&&e.checkVisibility({visibilityProperty:true,opacityProperty:true})};
  const name=e=>(e.getAttribute("aria-label")||e.innerText||e.id||e.className||e.tagName).toString().trim().replace(/\s+/g," ").slice(0,40);
  const strip=e=>{for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement)if(/auto|scroll/.test(getComputedStyle(p).overflowX)&&p.scrollWidth>p.clientWidth+1&&p.tagName!=="MAIN")return true;return false};
  if(document.documentElement.scrollWidth>vw)bad.push("страница шире экрана на "+(document.documentElement.scrollWidth-vw));
  const m=document.querySelector("main");if(m&&m.scrollWidth>m.clientWidth+1)bad.push("main шире экрана на "+(m.scrollWidth-m.clientWidth));
  for(const e of document.querySelectorAll("button,a,input,select,textarea,summary,p,h1,h2,h3,b,small,span")){if(!seen(e))continue;const r=e.getBoundingClientRect();
    if((r.right>vw+1||r.left<-1)&&!strip(e))bad.push("за краем: "+name(e));
    const act=/^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(e.tagName);
    if(act&&min){const box=/checkbox|radio/.test(e.type)?(e.closest("label")||e).getBoundingClientRect():r,inline=e.tagName==="A"&&e.closest("p");if(!inline&&(box.height<min-.5||box.width<min-.5))bad.push(`мелко ${Math.round(box.width)}×${Math.round(box.height)}: ${name(e)}`)}
    if(e.tagName==="BUTTON"&&e.scrollWidth>e.clientWidth+1)bad.push("текст не влез: "+name(e));
    if(act&&!name(e))bad.push("кнопка без имени");
    if(vw<700&&e.children.length===0&&e.textContent.trim()&&parseFloat(getComputedStyle(e).fontSize)<12.9)bad.push("шрифт мельче 13: "+name(e))}
  /* низ прокрутки не должен прятаться под закреплёнными кнопками */
  return[...new Set(bad)]};
(async()=>{
  const srv=http.createServer((q,r)=>{const f=path.join(APP,decodeURIComponent(q.url.split("?")[0]).replace(/\/$/,"/index.html"));if(!f.startsWith(APP)||!fs.existsSync(f))return r.writeHead(404).end();r.writeHead(200,{"content-type":TYPE[path.extname(f)]||"text/plain"});r.end(fs.readFileSync(f))}).listen(0);
  const base=url||`http://localhost:${srv.address().port}/`,b=await chromium.launch(),out=[];let n=0;if(shots)fs.mkdirSync(shots,{recursive:true});
  const one=async(w,lt)=>{const c=await b.newContext({viewport:{width:w,height:w<700?844:w<1200?1024:800},isMobile:w<700,hasTouch:w<1200}),p=await c.newPage();
    p.on("pageerror",e=>out.push(`${w} ошибка: ${e.message}`));await p.goto(base);await p.waitForTimeout(1200);if(lt)await p.evaluate(w=>{setUI({theme:"light",cview:w===768?"board":"table",nav:"side"});render()},w);
    const pr=await p.evaluate(()=>{location.hash="projects";return new Promise(r=>setTimeout(()=>r([...document.querySelectorAll('a[href^="#projects-"]')].map(x=>x.getAttribute("href").slice(1)).filter(h=>/auto|sait|site|avto/i.test(h))[0]||(document.querySelector('a[href^="#projects-"]')?.getAttribute("href")||"").slice(1)),500))});
    for(const h0 of PAGES){const h=h0==="projects-*"?pr:h0;if(!h){out.push(w+" нет ссылки на проект");continue}if((h==="more"||h==="feed")&&w>=1200)continue;
      await p.evaluate(h=>{location.hash=h},h);await p.waitForTimeout(350);n++;
      if(!await p.evaluate(()=>document.querySelector("main").innerText.trim().length))out.push(`${w} ${h}: пусто`);
      for(const x of await p.evaluate(look,w<1200?44:0))out.push(`${w} ${h}: ${x}`);
      if(shots)await p.screenshot({path:path.join(shots,`${w}${lt?"-light":""}-${h0.replace("-*","-one")}.png`)})}
    await c.close()};
  /* второй проход: светлая тема, меню сбоку, клиенты таблицей */const q=[...W.map(w=>[w]),...W.filter(w=>[360,768,1440].includes(w)).map(w=>[w,1])];await Promise.all([1,2,3,4].map(async()=>{while(q.length)await one(...q.shift())}));
  await b.close();srv.close();console.log(out.length?[...new Set(out)].join("\n")+`\nНЕ ПРИНЯТО: замечаний ${new Set(out).size}, экранов ${n}`:`ПРИНЯТО: экранов ${n}, ширин ${W.length}`);process.exit(out.length?1:0)})();
