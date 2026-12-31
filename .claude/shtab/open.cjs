/* node .claude/shtab/open.cjs: собирает app/, открытую демо-версию приложения для сайта. Компании вымышленные, ничего не отправляет и не сохраняет */
require('./demo.cjs');
const fs=require('fs'),path=require('path'),R=path.join(__dirname,'../..'),A=path.join(R,'.claude/site-check-out/shtab/app'),O=path.join(R,'app');
fs.mkdirSync(O,{recursive:true});
const one=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Не нашёл место: '+a);return s.replace(a,()=>b)};
const cut=s=>s.replace(/\s*\\u003cimg src=x[^>]*>/g,'').replace(/\\u003c\/?b>/g,'');
fs.writeFileSync(path.join(O,'data.js'),'/* Вымышленные данные демо. Собирает .claude/shtab/open.cjs */\n'+cut(fs.readFileSync(path.join(A,'mock.js'),'utf8'))+`
/* демо не стареет: даты сдвигаются к сегодняшнему дню */
{const d=Date.now()-${Date.now()},day=t=>{const x=new Date(t);return x.getFullYear()+'-'+(x.getMonth()+1)+'-'+x.getDate()};
const mv=o=>{for(const k in o){const v=o[k];if(typeof v==='number'&&v>1.6e12)o[k]=v+d;else if(v&&typeof v==='object')mv(v)}};mv(S);
S.settings.leads.daily={[day(Date.now())]:4};S.leads['dem-auto'].deal.due=new Date(Date.now()+1728e5).toISOString().slice(0,10);
/* в демо никто не отвечает и ничего не уходит */
const use=claude.use;claude.use=async n=>{const r=await use(n);if(n!=='comments'||!r)return r;return{...r,sendToClaude:async t=>{const x=await r.sendToClaude(t);setTimeout(()=>{S.chat['d'+Date.now()]={from:'claude',text:'Это демо. В личном приложении Юрия здесь отвечает Claude и запускает агентов',at:Date.now()};fire()},700);return x}}};
addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href^="tel:"],a[href*="wa.me"]');if(a){e.preventDefault();const s=document.getElementById('demo');s.textContent='Демо: номер вымышленный, поэтому ничего не открыто и не отправлено';}},true)}
`);
let h=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
h=one(h,'<script src="profiles.js">','<script src="data.js"></script>\n<script src="../profiles.js">');
h=one(h,'new URL("demo.html"','new URL("../demo.html"');
h=one(h,'</style>\n</head>',`/* полоса демо */
html{padding-top:30px;background:var(--on)}#demo{position:fixed;z-index:20;inset:0 0 auto;height:30px;padding:0 12px;font-size:13px;line-height:30px;text-align:center;background:var(--on);color:var(--t2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#td0{height:max(480px,calc(100dvh - 82px - var(--ks,72px)))}@media(min-width:1200px){.side #nv{top:30px}}
@media(max-width:1199px){.chat{top:calc(var(--top) + 30px)}body{height:calc(100dvh - 30px)}.fs .fnd{top:30px}}
</style>
<meta name="robots" content="noindex">
</head>`);
h=one(h,'<body>',`<body>
<div id="demo" role="status">Демо: компании, цифры и работа агентов вымышлены</div>
<noscript><h1>Приложение Юрия: клиенты и ИИ-агенты, демо</h1><p>Рабочее место веб-разработчика из Алматы. Очередь клиентов на сегодня, готовое сообщение и живой черновик сайта для каждой компании, путь клиента от находки до оплаты, расчёт, договор и счёт, проекты команды ИИ-агентов с графом шагов, анкета для портфолио. Данные вымышлены. Снимки экранов:</p>${['1-segodnya','2-klient','3-proekt','4-agenty','5-obo-mne','6-telefon'].map((f,i)=>`<img src="shots/${f}.jpg" alt="${['Сегодня','Клиент','Проект','Агенты','Обо мне','Телефон'][i]}">`).join('')}</noscript>`);
h=h.replace(/<title>.*?<\/title>/,'<title>Приложение Юрия: демо</title>');
fs.writeFileSync(path.join(O,'index.html'),h);fs.copyFileSync(path.join(__dirname,'core.js'),path.join(O,'core.js'));for(const f of['metrics.js','path.js','table.js','chart.js','analytics.js','desk.js','work.js','console.js','board.js'])if(fs.existsSync(path.join(A,f)))fs.copyFileSync(path.join(A,f),path.join(O,f));
console.log('app/ собрана');
