/* Показатели, периоды, ряды, предупреждения и лента. Без DOM и сети. Число всегда считается из строк, которые можно открыть.
   Нет данных: v = null и why словами. Выдуманных чисел нет. Проверка: node .claude/shtab/metrics.test.cjs */
(function(root){
const C=typeof module==="object"&&module.exports?require("./core.js"):root.Core, DAY=864e5;
const arr=x=>Array.isArray(x)?x:[], ob=x=>x&&typeof x==="object"&&!Array.isArray(x)?x:{}, num=x=>Number.isFinite(+x)?+x:0, t=x=>{const n=typeof x==="number"?x:x?Date.parse(x):0;return n>0?n:0};
const day0=x=>{const d=new Date(x);d.setHours(0,0,0,0);return d.getTime()}, shift=(x,n)=>{const d=new Date(x);d.setDate(d.getDate()+n);return d.getTime()};
const sum=(a,f)=>a.reduce((s,x)=>s+num(f(x)),0), med=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),h=s.length>>1;return s.length%2?s[h]:(s[h-1]+s[h])/2};

/* ---------- период: [from, to) и такой же отрезок перед ним ---------- */
const PERIODS=[["day","Сегодня"],["7","7 дней"],["30","30 дней"],["90","90 дней"],["all","Всё время"],["own","Свои даты"]];
function range(id,now=Date.now(),a,b){
  const end=shift(day0(now),1);
  if(id==="all")return{id,from:0,to:end,prev:null,days:0};
  let from,to=end;
  if(id==="own"){let x=t(a)||now,y=t(b)||now;if(x>y)[x,y]=[y,x];from=day0(x);to=shift(day0(y),1)}
  else from=shift(end,-(id==="day"?1:num(id)||30));
  const days=Math.round((to-from)/DAY);
  return{id,from,to,days,prev:{from:shift(from,-days),to:from}};
}
const within=(x,r)=>x>0&&x>=r.from&&x<r.to;
/* запись без даты видна только за всё время */
const inn=(x,r,ok=true)=>x?within(x,r):r.id==="all"&&!!ok;

/* ---------- события из данных ---------- */
const st=l=>ob(l.stAt), first=(...x)=>{const a=x.map(t).filter(Boolean);return a.length?Math.min(...a):0};
const wroteAt=l=>first(l.askedAt,l.wroteAt), repliedAt=l=>first(st(l)["ответили"],l.consentAt), pays=l=>arr(ob(l.deal).pay);
const dealAt=l=>first(st(l)["в работе"],st(l)["оплачено"])||first(...pays(l).map(p=>p.at)), lostAt=l=>t(st(l)["отказ"]);
const isDeal=l=>C.stageOf(l)>=4, isLost=l=>l.status==="отказ", wrote=l=>!!wroteAt(l)||C.stageOf(l)>=1||!!l.consent;
const replied=l=>C.stageOf(l)>=2||!!repliedAt(l)||l.consent===true;
const lastTouch=l=>Math.max(0,...[l.askedAt,l.wroteAt,l.followedAt,l.repliedAt,l.consentAt,...arr(l.calls).map(c=>c.at),...arr(l.ev).map(e=>e.at),...arr(ob(l.quote).sent).map(q=>q.at),...pays(l).map(p=>p.at)].map(t));
const SRC=l=>String(l.source||"").trim()||"Не указан";
const nodes=p=>arr(p.nodes).length||Array.isArray(p.nodes)?arr(p.nodes):Object.values(ob(p.nodes));
const okN=n=>n.status==="done"&&n.verdict!=="fix"||n.status==="reused";
const ACT=["new","planning","planned","review","running","paused","needs"], live=p=>ACT.includes(p.status), born=p=>first(p.created,...nodes(p).map(n=>n.t0));
const doneP=p=>p.status==="done"?t(p.doneAt)||Math.max(0,...nodes(p).map(n=>t(n.t1)))||t(p.at):0;
const paidOf=(l)=>sum(pays(l),p=>p.a);

/* данные раскладываются один раз, показатели берут готовое */
function facts(d){
  const L=arr(d.leads).filter(l=>l&&l.name),P=arr(d.projects).filter(Boolean),T=arr(d.todo).filter(Boolean),K=arr(d.costs).filter(x=>x&&num(x.sum)>0),O=arr(d.orders).filter(Boolean);
  const pay=L.flatMap(l=>pays(l).filter(p=>num(p.a)).map(p=>({at:t(p.at),sum:num(p.a),lead:l.id,name:l.name})));
  const steps=P.flatMap(p=>nodes(p).filter(n=>n.agent&&n.agent!=="lead"&&(num(n.runs)||n.t0)).map(n=>({...n,project:p.id,pt:p.title||p.goal||"",err:arr(n.log).filter(x=>/^Ошибка:/.test(String(x&&x.text))).length,at:t(n.t0)})));
  const wait=(p,n)=>{const b=arr(n.deps).map(i=>nodes(p).find(x=>x.id===i)).filter(Boolean).map(x=>t(x.t1));const a=b.length?Math.max(...b):born(p);return a&&t(n.t0)>=a?t(n.t0)-a:null};
  const waits=P.flatMap(p=>nodes(p).filter(n=>n.agent!=="lead"&&n.t0&&num(n.runs)<=1).map(n=>({at:t(n.t0),ms:wait(p,n),id:n.id,project:p.id}))).filter(x=>x.ms!==null);
  return{L,P,T,K,O,pay,steps,waits,A:ob(d.agents),log:arr(d.log),V:arr(d.activity).filter(Boolean)};
}
/* m(id, название, вид числа, что лучше, пояснение, раздел, строки или число) */
const M={}, m=(id,g,t,unit,good,hint,href,f,x={})=>M[id]={id,g,t,unit,good,hint,href,f,...x};
const NOW={now:true};
const cnt=(rows,why)=>({v:rows.length,rows,why}), no=why=>({v:null,rows:[],why});
const share=(a,b,min,why)=>b.length<min?{...no(why),n:b.length}:{v:a.length/b.length*100,rows:a,n:b.length,a:a.length};

m("leads","crm","Всего клиентов","n","up","Все клиенты в базе, включая отказы","clients",f=>cnt(f.L),NOW);
m("newLeads","crm","Новые клиенты","n","up","Добавлены за период: найдены Claude или внесены вручную","clients",(f,r)=>cnt(f.L.filter(l=>inn(t(l.added),r))));
m("wrote","crm","Написал впервые","n","up","Клиенты, которым за период ушло первое сообщение","clients",(f,r)=>cnt(f.L.filter(l=>inn(wroteAt(l),r,wrote(l)))));
m("replied","crm","Ответили","n","up","Клиенты, которые за период впервые ответили","clients",(f,r)=>cnt(f.L.filter(l=>inn(repliedAt(l),r,replied(l)))));
m("answerRate","crm","Доля ответов","pct","up","Из тех, кому ты впервые написал за период, сколько ответили к этому дню","clients",(f,r)=>{const w=f.L.filter(l=>inn(wroteAt(l),r,wrote(l)));return share(w.filter(replied),w,5,`Мало данных: написано ${w.length}, нужно хотя бы 5`)});
m("conv","crm","Дошли до сделки","pct","up","Из тех, кому ты впервые написал за период, сколько стали сделкой к этому дню","clients",(f,r)=>{const w=f.L.filter(l=>inn(wroteAt(l),r,wrote(l)));return share(w.filter(isDeal),w,5,`Мало данных: написано ${w.length}, нужно хотя бы 5`)});
m("opened","crm","Открыли демо","n","up","Клиенты, которые за период открыли присланный черновик. Считается, только если открытия измеряются","clients",(f,r)=>f.L.some(l=>t(l.openedAt))?cnt(f.L.filter(l=>within(t(l.openedAt),r))):no("Открытий пока не отмечено"));
m("won","crm","Новые сделки","n","up","Клиенты, с которыми договорились за период","clients",(f,r)=>cnt(f.L.filter(l=>isDeal(l)&&inn(dealAt(l),r))));
m("lost","crm","Отказы","n","down","Клиенты, которые отказались за период","clients",(f,r)=>cnt(f.L.filter(l=>isLost(l)&&inn(lostAt(l),r))));
m("active","crm","Сделки в работе","n","up","Договорились, но оплачено ещё не всё","clients",f=>cnt(f.L.filter(l=>C.stageOf(l)===4)),NOW);
m("stale","crm","Без движения 14 дней","n","down","Переписка начата, но две недели ни сообщения, ни звонка, ни записи","clients",(f,r,now)=>cnt(f.L.filter(l=>stale(l,now))),NOW);
m("toFirst","crm","До первого сообщения","days","down","Сколько обычно проходит от добавления клиента до первого сообщения: у половины клиентов быстрее, у половины дольше","clients",(f,r)=>{const a=f.L.filter(l=>within(wroteAt(l),r)&&t(l.added)&&wroteAt(l)>=t(l.added));return a.length<3?no(`Мало данных: клиентов ${a.length}, нужно хотя бы 3`):{v:med(a.map(l=>(wroteAt(l)-t(l.added))/DAY)),rows:a}});
m("toDeal","crm","От сообщения до сделки","days","down","Дни от первого сообщения до договорённости: у половины сделок быстрее, у половины дольше","clients",(f,r)=>{const a=f.L.filter(l=>isDeal(l)&&within(dealAt(l),r)&&wroteAt(l)&&dealAt(l)>=wroteAt(l));return a.length<3?no(`Мало данных: сделок ${a.length}, нужно хотя бы 3`):{v:med(a.map(l=>(dealAt(l)-wroteAt(l))/DAY)),rows:a}});

m("revenue","money","Получено","money","up","Сумма отмеченных оплат за период","money",(f,r)=>{if(!f.pay.length)return{...no("Оплат ещё не было"),kind:"pay"};const a=f.pay.filter(p=>within(p.at,r)||r.id==="all"&&!p.at);return{v:sum(a,p=>p.sum),rows:a,kind:"pay"}});
m("spent","money","Расходы","money","down","Сумма расходов, которые ты внёс за период","money",(f,r)=>{if(!f.K.length)return{...no("Расходы ещё не внесены"),kind:"cost"};const a=f.K.filter(k=>within(t(k.at),r));return{v:sum(a,k=>k.sum),rows:a,kind:"cost"}});
m("profit","money","Прибыль","money","up","Получено минус внесённые расходы. Налоги и подписка входят, только если ты внёс их сам","money",(f,r)=>{if(!f.K.length)return no("Внеси хотя бы один расход, иначе прибыль равна выручке");const a=f.pay.filter(p=>within(p.at,r)||r.id==="all"&&!p.at),b=f.K.filter(k=>within(t(k.at),r));return{v:sum(a,p=>p.sum)-sum(b,k=>k.sum),rows:[...a,...b],kind:"cash"}});
const AI="ИИ и подписки";
m("margin","money","Рентабельность проектов","pct","up","Прибыль от оплат по проектам, где внесены и оплата клиента, и расходы. Проекты без расходов не входят","projects",(f,r)=>{
  const a=f.P.filter(p=>p.lead&&f.K.some(k=>k.project===p.id)).map(p=>({p,x:project(f,p)})).filter(z=>z.x.paid>0&&!z.x.shared&&f.pay.some(y=>y.lead===z.p.lead&&(r.id==="all"||within(y.at,r))));
  const pd=new Set(f.P.filter(p=>p.lead&&f.pay.some(y=>y.lead===p.lead&&(r.id==="all"||within(y.at,r)))).map(p=>p.id));
  if(!a.length)return{...no("Нужен проект, где есть оплата клиента и записан расход"),kind:"project"};
  const i=sum(a,z=>z.x.paid),o=sum(a,z=>z.x.spent);return{v:(i-o)/i*100,rows:a.map(z=>z.p),kind:"project",whole:true,note:`посчитано по ${a.length} из ${pd.size} оплаченных`}});
m("aiCost","money","Расходы на ИИ","money","down","Сколько ты внёс в «Расходы» с видом «ИИ и подписки». Цену отдельного запуска подписка не сообщает","money",(f,r)=>{const all=f.K.filter(k=>k.kind===AI);if(!all.length)return{...no("Внеси подписку в «Расходы», вид «ИИ и подписки»"),kind:"cost"};const a=all.filter(k=>within(t(k.at),r));return{v:sum(a,k=>k.sum),rows:a,kind:"cost"}});
m("due","money","Ждём оплат","money","","Остаток по сделкам в работе","clients",f=>{if(!f.L.some(isDeal))return no("Сделок ещё не было");const a=f.L.filter(l=>isDeal(l)&&C.deal(l).left>0);return{v:sum(a,l=>C.deal(l).left),rows:a}},NOW);
m("pipeline","money","Сумма предложений","money","up","Последние отправленные расчёты клиентам, с которыми ещё не договорились","clients",f=>{const a=f.L.filter(l=>!isDeal(l)&&!isLost(l)&&!l.stop&&offer(l)>0);return a.length?{v:sum(a,offer),rows:a}:no("Отправленных расчётов без ответа нет")},NOW);
m("avg","money","Средняя сделка","money","up","Средняя сумма договорённостей за период","clients",(f,r)=>{const a=f.L.filter(l=>isDeal(l)&&within(dealAt(l),r)&&C.deal(l).sum>0);return a.length?{v:sum(a,l=>C.deal(l).sum)/a.length,rows:a}:no("За период сделок с суммой нет")});
m("perClient","money","Получено с клиента","money","up","Сколько в среднем заплатил клиент, который платил в этом периоде","clients",(f,r)=>{const a=f.pay.filter(p=>within(p.at,r)),n=new Set(a.map(p=>p.lead)).size;return n?{v:sum(a,p=>p.sum)/n,rows:a,kind:"pay"}:no("Оплат за период нет")});
m("forecast","money","Прогноз","money","up","Сумма предложений, умноженная на долю расчётов, которые раньше становились сделкой","clients",f=>{const s=f.L.filter(l=>arr(ob(l.quote).sent).length),z=s.filter(l=>isDeal(l)||isLost(l)),a=f.L.filter(l=>!isDeal(l)&&!isLost(l)&&!l.stop&&offer(l)>0);if(z.length<5)return no(`Мало данных: решений по расчётам ${z.length}, нужно хотя бы 5`);return{v:sum(a,offer)*z.filter(isDeal).length/z.length,rows:a}},NOW);

m("projects","work","Проекты в работе","n","","Проекты, которые ещё не закончены и не остановлены","projects",f=>({...cnt(f.P.filter(live)),kind:"project"}),NOW);
m("projDone","work","Проекты готовы","n","up","Закончены за период","projects",(f,r)=>({...cnt(f.P.filter(p=>within(doneP(p),r))),kind:"project"}));
m("projTime","work","Время проекта","dur","down","От создания до готовности: у половины проектов быстрее, у половины дольше","projects",(f,r)=>{const a=f.P.filter(p=>within(doneP(p),r)&&born(p)&&doneP(p)>=born(p));return a.length?{v:med(a.map(p=>doneP(p)-born(p))),rows:a,kind:"project"}:no("За период готовых проектов нет")});
m("onTime","work","Оплачено до срока","pct","up","Сделки со сроком сдачи: сколько из них полностью оплачены не позже этого срока","clients",(f,r)=>{const a=f.L.filter(l=>C.stageOf(l)===5&&t(ob(l.deal).due)&&within(t(st(l)["оплачено"]),r));return share(a.filter(l=>t(st(l)["оплачено"])<shift(day0(t(l.deal.due)),1)),a,3,`Мало данных: сделок со сроком ${a.length}, нужно хотя бы 3`)});
m("overDeals","work","Сделки с истёкшим сроком","n","down","Срок сдачи прошёл, а сделка ещё в работе","clients",(f,r,now)=>cnt(f.L.filter(l=>overdue(l,now))),NOW);
m("tasksDone","work","Задачи сделаны","n","up","Твои задачи, отмеченные за период","tasks",(f,r)=>({...cnt(f.T.filter(x=>within(t(x.done),r))),kind:"todo"}));
m("tasksLate","work","Просроченные задачи","n","down","Твои задачи со сроком раньше сегодняшнего дня","tasks",(f,r,now)=>({...cnt(f.T.filter(x=>!x.done&&t(x.at)&&t(x.at)<day0(now))),kind:"todo"}),NOW);
m("qaPass","work","Приняли с первого раза","pct","up","Доля первых проверок без замечаний","steps",(f,r)=>{const a=f.steps.filter(n=>n.kind==="check"&&n.verdict&&!n.prev&&within(n.at,r));return{...share(a.filter(n=>n.verdict==="ok"),a,3,`Мало данных: проверок ${a.length}, нужно хотя бы 3`),kind:"step"}});
m("rework","work","Кругов исправлений","x","down","Среднее число кругов на готовый проект","projects",(f,r)=>{const a=f.P.filter(p=>within(doneP(p),r));return a.length?{v:sum(a,p=>p.rounds)/a.length,rows:a,kind:"project"}:no("За период готовых проектов нет")});

m("agentsOn","ai","Агенты работают","n","","Агенты, у которых сейчас идёт работа и есть вести за последние 20 минут","agents",(f,r,now)=>({...cnt(Object.entries(f.A).filter(([,a])=>["working","rework"].includes(a.status)&&now-t(a.at)<12e5).map(([id])=>({id}))),kind:"agent"}),NOW);
m("runs","ai","Запуски агентов","n","","Сколько раз агенты начинали работу, вместе с повторами","steps",(f,r)=>{const a=f.steps.filter(n=>within(n.at,r));return{v:sum(a,n=>Math.max(1,num(n.runs))),rows:a,kind:"step"}});
m("success","ai","Успешные запуски","pct","up","Доля запусков, которые закончились итогом, а не ошибкой. Замечания проверяющего ошибкой не считаются","steps",(f,r)=>{const a=f.steps.filter(n=>within(n.at,r)&&n.status!=="running"),n=sum(a,x=>Math.max(1,num(x.runs))),e=sum(a,x=>x.err);return n<5?{...no(`Мало данных: запусков ${n}, нужно хотя бы 5`),kind:"step"}:{v:Math.max(0,n-e)/n*100,rows:a,kind:"step",n,a:Math.max(0,n-e)}});
m("errors","ai","Ошибки агентов","n","down","Запуски, которые закончились ошибкой","steps",(f,r)=>{const a=f.steps.filter(n=>n.err&&within(n.at,r));return{v:sum(a,n=>n.err),rows:a,kind:"step"}});
m("retry","ai","Шаги с повтором","pct","down","Доля шагов, которые запускали больше одного раза","steps",(f,r)=>{const a=f.steps.filter(n=>within(n.at,r));return{...share(a.filter(n=>num(n.runs)>1),a,5,`Мало данных: шагов ${a.length}, нужно хотя бы 5`),kind:"step"}});
m("human","ai","Твои вмешательства","n","","Указания агентам за период","agents",(f,r)=>({...cnt(f.O.filter(o=>within(t(o.at),r))),kind:"order"}));
m("stepTime","ai","Время одного запуска","dur","down","Среднее по запускам, где время известно","steps",(f,r)=>{const a=f.steps.filter(n=>num(n.ms)>0&&within(n.at,r));return a.length?{v:sum(a,n=>n.ms)/sum(a,n=>Math.max(1,num(n.runs))),rows:a,kind:"step"}:no("Время запусков за период неизвестно")});
m("tokens","ai","Токены","tok","","Сколько текста обработали агенты. Подписка не сообщает цену запуска в деньгах, поэтому денег здесь нет","steps",(f,r)=>{const a=f.steps.filter(n=>num(n.tokens)>0&&within(n.at,r));return a.length?{v:sum(a,n=>n.tokens),rows:a,kind:"step"}:no("Расход за период неизвестен")});
m("tokStep","ai","Токены на готовый шаг","tok","down","Весь расход, поделённый на готовые шаги: неудачи тоже входят в цену","steps",(f,r)=>{const a=f.steps.filter(n=>num(n.tokens)>0&&within(n.at,r)),d=a.filter(n=>n.status==="done");return d.length?{v:sum(a,n=>n.tokens)/d.length,rows:a,kind:"step"}:no("Готовых шагов с известным расходом нет")});
m("wait","ai","Ожидание в очереди","dur","down","От готовности предыдущего шага до запуска следующего: у половины шагов меньше, у половины больше","steps",(f,r)=>{const a=f.waits.filter(x=>within(x.at,r));return a.length<3?no(`Мало данных: шагов ${a.length}, нужно хотя бы 3`):{v:med(a.map(x=>x.ms)),rows:a,kind:"step"}});
m("approve","ai","Ждут твоего решения","n","down","Вопросы агентов, планы и результаты на проверке","agents",(f)=>{const a=f.P.filter(p=>["review","needs"].includes(p.status)||p.status==="done"&&!p.accepted&&!p.returned&&Date.now()-t(p.at)<30*DAY),b=Object.entries(f.A).filter(([,x])=>["ask","blocked"].includes(x.status)).map(([id])=>({id,agent:1}));return{...cnt([...a,...b]),kind:"project"}},NOW);

const offer=l=>num(ob(arr(ob(l.quote).sent).at(-1)).total);
const stale=(l,now)=>{const s=C.stageOf(l),x=lastTouch(l);return s>=1&&s<4&&!l.stop&&x>0&&now-x>14*DAY};
const overdue=(l,now)=>C.stageOf(l)===4&&!!t(ob(l.deal).due)&&now>=shift(day0(t(l.deal.due)),1);

/* показатель за период и за такой же период до него */
function kpi(id,f,r,now=Date.now()){
  const k=M[id];if(!k)return null;const x=k.f(f,r,now);let z=!k.now&&r.prev?k.f(f,r.prev,now):null;
  /* до начала периода этого ещё не записывали: сравнивать не с чем */
  if(z&&!k.f(f,{id:"b",from:1,to:r.from},now).rows.length)z=null;
  const few=k.unit==="pct"&&x.v!==null&&!x.whole&&x.n<10,zf=k.unit==="pct"&&z&&z.v!==null&&z.n<10;
  let delta=null,dir=0;
  if(z&&z.v!==null&&x.v!==null&&!few&&!zf){dir=Math.sign(x.v-z.v);delta=k.unit==="pct"?x.v-z.v:z.v?(x.v-z.v)/Math.abs(z.v)*100:null}
  return{id,txt:few?x.a+" из "+x.n:fmt(x.v,k.unit),prevTxt:!z||z.v===null?"":zf?z.a+" из "+z.n:fmt(z.v,k.unit),few:few||!!zf,t:k.t,g:k.g,unit:k.unit,hint:k.hint,note:x.note||"",href:k.href,now:!!k.now,v:x.v,why:x.why||"",rows:x.rows,kind:x.kind||"lead",prev:z?z.v:null,delta,dir,good:!dir||!k.good?0:(dir>0)===(k.good==="up")?1:-1};
}
/* ---------- ряды ---------- */
function buckets(r,f,now=Date.now(),want){
  let from=r.from;if(!from){const a=[...f.L.map(l=>t(l.added)),...f.pay.map(p=>p.at),...f.steps.map(n=>n.at),...f.K.map(k=>t(k.at))].filter(Boolean);from=day0(a.length?Math.min(...a):now)}
  const days=Math.round((r.to-from)/DAY),by=want&&days>14&&days<=184?want:days<=31?"day":days<=184?"week":"month",out=[];let x=from;
  if(by==="month"){const d=new Date(x);d.setDate(1);x=d.getTime()}
  while(x<r.to&&out.length<400){let y;if(by==="month"){const d=new Date(x);d.setMonth(d.getMonth()+1);y=d.getTime()}else y=shift(x,by==="day"?1:7);out.push({from:Math.max(x,from),to:Math.min(y,r.to),by});x=y}
  return out;
}
const series=(ids,f,r,now,by)=>buckets(r,f,now,by).map(b=>({...b,v:Object.fromEntries(arr(ids).map(id=>[id,num(M[id].f(f,b,now||Date.now()).v)]))}));
/* разбивки: {t, v, rows} */
const group=(a,key,val=()=>1)=>{const g=new Map();for(const x of a){const k=key(x);if(!g.has(k))g.set(k,[]);g.get(k).push(x)}return[...g].map(([t,rows])=>({t,v:sum(rows,val),rows})).sort((x,y)=>y.v-x.v)};
const B={
  source:(f,r)=>group(f.L.filter(l=>r.id==="all"||within(t(l.added),r)),SRC).map(g=>({...g,wrote:g.rows.filter(wrote).length,replied:g.rows.filter(replied).length,deals:g.rows.filter(isDeal).length})),
  stage:f=>C.STAGES.map((s,i)=>{const rows=f.L.filter(l=>C.stageOf(l)===i);return{t:s,v:rows.length,rows,sum:sum(rows,l=>i>=4?C.deal(l).sum:offer(l))}}),
  /* воронка: сколько из написанных за период дошло до каждого этапа */
  funnel:(f,r)=>{const w=f.L.filter(l=>within(wroteAt(l),r)||r.id==="all"&&wrote(l)),q=w.filter(l=>arr(ob(l.quote).sent).length||isDeal(l)),a=[["Написал",w],["Ответили к сегодня",w.filter(replied)],["Отправил расчёт",q],["Договорились",w.filter(isDeal)],["Оплатили полностью",w.filter(l=>C.stageOf(l)===5)]];return a.map(([t,rows])=>({t,v:rows.length,rows}))},
  why:(f,r)=>group(f.L.filter(l=>isLost(l)&&(r.id==="all"||within(lostAt(l),r))),l=>{const w=C.REFUSE.find(x=>x.id===ob(l.why).id);return w?w.t:"Не указана"}),
  projects:f=>group(f.P,p=>p.status),
  agents:(f,r)=>group(f.steps.filter(n=>within(n.at,r)),n=>n.agent,n=>Math.max(1,num(n.runs))).map(g=>({...g,...agent(f,g.t,r)})),
  errors:(f,r)=>group(f.steps.filter(n=>n.err&&within(n.at,r)),n=>n.agent,n=>n.err),
  costs:(f,r)=>group(f.K.filter(k=>within(t(k.at),r)),k=>String(k.kind||"Другое"),k=>k.sum),
  clients:(f,r)=>group(f.pay.filter(p=>within(p.at,r)||r.id==="all"&&!p.at),p=>p.name,p=>p.sum)
};
function agent(f,id,r){
  const a=f.steps.filter(n=>n.agent===id&&within(n.at,r)),z=a.filter(n=>n.status!=="running"),runs=sum(z,n=>Math.max(1,num(n.runs))),err=sum(z,n=>n.err),tm=a.filter(n=>num(n.ms)>0),tk=a.filter(n=>num(n.tokens)>0);
  const queue=f.P.filter(live).flatMap(p=>nodes(p).filter(n=>n.agent===id&&["planned","ready"].includes(n.status))).length;
  return{runs,errors:err,okTxt:runs<3?(runs?"Мало данных":""):runs<10?Math.max(0,runs-err)+" из "+runs:fmt(Math.max(0,runs-err)/runs*100,"pct"),ok:runs>=3?Math.max(0,runs-err)/runs*100:null,ms:tm.length?sum(tm,n=>n.ms)/sum(tm,n=>Math.max(1,num(n.runs))):null,tokens:tk.length?sum(tk,n=>n.tokens):null,queue,last:Math.max(0,...f.steps.filter(n=>n.agent===id).map(n=>Math.max(t(n.t1),t(n.t0))))||null};
}
/* расчёт прибыли проекта: оплаты клиента минус расходы, записанные на проект */
function project(f,p){const l=f.L.find(x=>x.id===p.lead),k=f.K.filter(x=>x.project===p.id),n=nodes(p);return{paid:l?paidOf(l):null,sum:l?C.deal(l).sum||null:null,spent:k.length?sum(k,x=>x.sum):null,tokens:sum(n,x=>x.tokens)||null,ms:sum(n,x=>x.ms)||null,shared:l?f.P.filter(x=>x.lead===l.id).length>1:false}}

/* движение денег: приход, расход и остаток нарастающим итогом с начала периода. Не остаток на счёте: его приложение не знает */
function cash(f,r,now){let s=0;return buckets(r,f,now).map(b=>{const i=sum(f.pay.filter(p=>within(p.at,b)),p=>p.sum),o=sum(f.K.filter(k=>within(t(k.at),b)),k=>k.sum);s+=i-o;return{...b,in:i,out:o,sum:s}})}
/* пройдено шагов и сколько всего. Одна функция на все экраны: отменённые не входят */
const count=p=>{const n=nodes(p).filter(x=>x.status!=="cancelled");return[n.filter(x=>["done","reused"].includes(x.status)).length,n.length]};
/* сводка проекта: только из записанного */
function overview(f,p,now=Date.now()){
  const n=nodes(p),l=f.L.find(x=>x.id===p.lead)||null,run=n.filter(x=>x.status==="running"),bad=n.filter(x=>x.status==="failed"),fix=n.filter(x=>x.kind==="check"&&x.verdict==="fix"&&!n.some(y=>y.prev===x.id)),
    ready=n.filter(x=>["ready","planned"].includes(x.status)&&!x.hold&&arr(x.deps).every(i=>{const d=n.find(y=>y.id===i);return!d||okN(d)||d.status==="cancelled"})),block=n.filter(x=>x.status==="failed"||x.hold||x.status==="needs"),due=l?t(ob(l.deal).due):0,m=project(f,p),d=l?C.deal(l):null,risk=[];
  const lim=ob(p.limits),u=ob(p.used),over=(a,b,w)=>{if(b>0&&a>=b*.8&&live(p))risk.push({lv:a>=b?3:2,t:`${w}: ${Math.round(a/b*100)}% лимита`})};
  if(due&&live(p)&&now>=shift(day0(due),1))risk.push({lv:3,t:"Срок сдачи прошёл"});else if(due&&live(p)&&due-now<3*DAY)risk.push({lv:2,t:"До сдачи меньше трёх дней"});
  if(bad.length)risk.push({lv:3,t:"Не получилось: "+bad.map(x=>x.title).join(", ")});
  if(num(p.rounds)>=2&&live(p))risk.push({lv:2,t:"Кругов исправлений: "+num(p.rounds)});
  over(sum(n,x=>x.tokens),num(lim.tokens),"Токены");over(num(u.calls),num(lim.calls),"Запуски");
  if(live(p)&&t(p.at)&&now-t(p.at)>2*DAY)risk.push({lv:2,t:"Нет движения "+Math.floor((now-t(p.at))/DAY)+" дн."});
  if(d&&p.status==="done"&&d.left>0)risk.push({lv:2,t:"Клиент ещё не доплатил "+sp(d.left)+" ₸"});
  return{done:count(p)[0],all:count(p)[1],run,next:ready[0]||null,block,fix,due,risk:risk.sort((a,b)=>b.lv-a.lv),lead:l,paid:m.paid,sum:m.sum,left:d?d.left:null,spent:m.spent,profit:m.paid!==null&&m.spent!==null&&!m.shared?m.paid-m.spent:null,shared:m.shared,tokens:m.tokens,ms:m.ms,qa:n.filter(x=>x.kind==="check"&&x.verdict)};
}
/* ---------- предупреждения ---------- */
function alerts(f,now=Date.now()){
  const o=[],put=(lv,kind,id,name,text)=>o.push({lv,kind,id,name,text});
  for(const l of f.L){const s=C.stageOf(l);if(s<0||l.stop)continue;const d=C.deal(l),nx=s<5?C.next(l,now):null,a=num(ob(l.deal).left);
    if(overdue(l,now))put(3,"lead",l.id,l.name,"Срок сдачи прошёл");
    if(s===5&&d.left>0||overdue(l,now)&&d.left>0)put(3,"lead",l.id,l.name,"Не оплачено "+Math.round(d.left).toLocaleString("ru-RU")+" ₸");
    if(nx&&nx.late)put(2,"lead",l.id,l.name,"Просрочено: "+nx.what);
    if(s===4&&!nx)put(2,"lead",l.id,l.name,"Сделка без следующего шага");
    if(s===4&&!arr(l.ev).some(e=>e.t==="doc"))put(1,"lead",l.id,l.name,"Нет отметки о договоре");
    if(stale(l,now))put(1,"lead",l.id,l.name,"Нет движения "+Math.floor((now-lastTouch(l))/DAY)+" дн.");
  }
  for(const p of f.P)if(live(p)&&t(p.at)&&now-t(p.at)>2*DAY)put(p.status==="paused"?1:2,"project",p.id,p.title||p.goal||"","Нет движения "+Math.floor((now-t(p.at))/DAY)+" дн.");
  return o.sort((a,b)=>b.lv-a.lv);
}
/* риск клиента: 0 нет, 1 стоит взглянуть, 2 внимание, 3 срочно */
const risk=(f,now)=>{const m={};for(const a of alerts(f,now))if(a.kind==="lead"&&!(m[a.id]>=a.lv))m[a.id]=a.lv;return m};

/* ---------- лента: только то, что записано ---------- */
const TYPES={start:"Начал шаг",done:"Закончил",ok:"Принял",fix:"Есть замечания",error:"Ошибка",again:"Повтор",allow:"Разрешено",stop:"Остановлено",order:"Твоё указание",act:"Действие",acterr:"Ошибка в действии",note:"Запись"};
const kindOf=x=>/^Запуск, попытка/.test(x)?"again":/^Запуск/.test(x)?"start":/^Готово:|^Взят готовый/.test(x)?"done":/^Принято:/.test(x)?"ok":/^Есть замечания:/.test(x)?"fix":/^Ошибка:|^Прервано/.test(x)?"error":/^Владелец разрешил/.test(x)?"allow":/^Отменено|^Отчёт после отмены|^Остановл/.test(x)?"stop":"note";
function feed(f,all){
  const o=[];
  if(all)for(const a of acts(f)){const p=f.P.find(x=>x.id===a.project),n=p&&nodes(p).find(x=>x.id===a.step);o.push({at:a.to,agent:a.agent,project:a.project,pt:p?p.title||"":"",step:a.step,st:n?n.title||"":"",type:a.err?"acterr":"act",text:DO[a.t][0]+(a.n>1?" "+a.n+" "+([2,3,4].includes(a.n%10)&&![12,13,14].includes(a.n%100)?"раза":"раз"):"")+(a.files.length?": "+a.files.slice(0,5).map(x=>x.split("/").pop()).join(", ")+(a.files.length>5?" и ещё "+(a.files.length-5):""):"")})}
  for(const p of f.P)for(const n of nodes(p))for(const j of arr(n.log)){const x=String(ob(j).text||"");if(x&&t(j.t))o.push({at:t(j.t),agent:n.agent||"",project:p.id,pt:p.title||"",step:n.id,st:n.title||"",type:kindOf(x),text:x.replace(/^(Готово|Принято|Есть замечания|Ошибка): /,"")})}
  for(const j of f.log)if(j&&t(j.at))o.push({at:t(j.at),agent:j.agent||"",project:j.project||"",pt:"",step:"",st:"",type:"note",text:String(j.text||"")});
  for(const x of f.O)if(t(x.at))o.push({at:t(x.at),agent:x.to||"",project:x.project||"",pt:"",step:x.step||"",st:"",type:"order",text:String(x.text||x.kind||""),order:x.id});
  return o.sort((a,b)=>b.at-a.at);
}
/* действия агентов: настоящая запись Claude Code, переносит главный агент. Подряд идущие одинаковые собраны в одну строку */
const DO={read:["Читал файлы","файл"],edit:["Менял файлы","файл"],find:["Искал по файлам"],test:["Запускал проверки"],look:["Смотрел страницу в браузере"],run:["Запускал команды"],git:["Смотрел историю изменений"],web:["Искал в интернете"],skill:["Взял инструкцию"],say:["Сдал отчёт"],other:["Другие действия"]};
function acts(f,q={}){
  const o=[];
  for(const v of f.V){if(q.agent&&v.agent!==q.agent||q.project&&v.project!==q.project||q.step&&v.step!==q.step)continue;let c=null;
    for(const e of arr(v.items)){if(!e||!DO[e.t]||!t(e.at)||q.type&&!(q.type==="err"?e.err:e.t===q.type))continue;
      if(c&&c.t===e.t&&!!c.err===!!e.err&&e.at-c.to<6e5){c.to=e.at;c.n++;c.ms+=num(e.ms);if(e.f&&!c.files.includes(e.f))c.files.push(e.f)}
      else o.push(c={at:e.at,to:e.at,t:e.t,n:1,ms:num(e.ms),err:e.err?1:0,files:e.f?[e.f]:[],agent:v.agent||"",project:v.project||"",step:v.step||""})}}
  return o.sort((a,b)=>b.to-a.to);
}
/* состояние указания: только по отметкам, которые ставит Claude */
const orderState=o=>o.refused?"refused":o.error?"error":t(o.doneAt)?"done":t(o.startAt)?"work":t(o.seenAt)?"seen":o.sent?"sent":"unsent";

/* ---------- запись числа ---------- */
const sp=n=>Math.round(n).toLocaleString("ru-RU").replace(/\u00a0/g," ");
function fmt(v,u){
  if(v===null||v===undefined||!Number.isFinite(v))return"Нет данных";
  if(u==="money")return sp(v)+" ₸";if(u==="pct")return Math.round(v)+"%";if(u==="x")return String(Math.round(v*10)/10).replace(".",",");
  if(u==="days")return v<1?"меньше дня":String(Math.round(v*10)/10).replace(".",",")+" дн.";
  if(u==="dur")return v<6e4?Math.round(v/1e3)+" с":v<36e5?Math.round(v/6e4)+" мин":v<DAY?String(Math.round(v/36e4)/10).replace(".",",")+" ч":String(Math.round(v/864e4)/10).replace(".",",")+" дн.";
  if(u==="tok")return v<1e3?String(Math.round(v)):v<1e6?sp(v/1e3)+" тыс.":String(Math.round(v/1e5)/10).replace(".",",")+" млн";
  return sp(v);
}
const dtext=k=>k.note?k.note:k.v===null||k.prev===null||k.few?"":k.unit==="n"&&k.dir&&k.prev>0&&k.prev<10?(k.dir>0?"+":"−")+Math.abs(k.v-k.prev):Math.abs(k.delta)>999?(k.dir>0?"намного больше":"намного меньше"):k.unit==="pct"?(k.dir?(k.dir>0?"выше":"ниже")+", было "+k.prevTxt:"без изменений"):k.dir===0?"без изменений":k.delta===null?"раньше было 0":(k.dir>0?"+":"−")+Math.round(Math.abs(k.delta))+"%";
/* таблица в CSV: Excel понимает «;» и метку в начале, формулы обезврежены */
const csv=(head,rows)=>"\ufeff"+[head,...rows].map(r=>r.map(x=>{let s=String(x??"");if(/^[=+\-@\t\r]/.test(s)&&!/^[+-]?[\d\s()-]+$/.test(s))s="'"+s;return/[";\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(";")).join("\r\n");

const api={PERIODS,range,facts,M,kpi,series,buckets,B,agent,project,alerts,risk,feed,TYPES,acts,DO,cash,count,overview,AI,orderState,fmt,dtext,csv,wroteAt,repliedAt,dealAt,lastTouch,offer,born,doneP,stale};
if(typeof module==="object"&&module.exports)module.exports=api;else root.Metrics=api;
})(typeof window==="undefined"?globalThis:window);
