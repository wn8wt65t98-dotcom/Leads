#!/usr/bin/env node
/* Поиск компаний без сайта на открытой карте (OpenStreetMap через Overpass).
   node .claude/tools/find.cjs --city Алматы --niches beauty,auto --limit 30 --out .claude/site-check-out/hq/find.json [--skip имеющиеся.json] [--split]
   --split: --out это папка, по файлу на компанию (<id>.json). Иначе один файл {city,niches,at,leads:[]}.
   --skip: массив компаний, копия «Лидов» {leads:[]} или папка с файлами компаний.
   В консоль только числа. Поле checked не ставится: пустой сайт на карте не доказывает, что его нет. */
"use strict";
const fs=require("fs"), path=require("path"), {execFileSync}=require("child_process");
const Core=require("../shtab/core.js"), ROOT=path.resolve(__dirname,"../..");
const SERVERS=["https://overpass.private.coffee/api/interpreter","https://overpass-api.de/api/interpreter","https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
const BOX={"Алматы":"43.10,76.73,43.41,77.10","Астана":"50.98,71.21,51.27,71.66","Шымкент":"42.22,69.45,42.46,69.78"};
const CHAIN=4; /* столько точек с одним названием считаем сетью */

const norm=s=>String(s||"").toLowerCase().replace(/ё/g,"е").replace(/[^\p{L}\d]/gu,"");
const phones=l=>[l.phone,l.whatsapp].join(";").split(/[;,/]/).map(p=>p.replace(/\D/g,"").slice(-10)).filter(p=>p.length===10);
/* ссылка на соцсеть или мессенджер в поле «сайт» сайтом не считается */
const social=u=>/(^|\/\/|\.)(instagram\.com|wa\.me|whatsapp\.com|t\.me|facebook\.com|vk\.com|tiktok\.com)(\/|$)/i.test(u);

function toLead(el,city){
  const t=el.tags||{}, c=el.center||el, l=Core.blank(), get=(...k)=>{ for(const x of k) if(t[x]) return String(t[x]).trim(); return "" };
  l.id="osm-"+el.type+el.id; l.name=get("name");
  l.niche=Object.keys(Core.NICHES).find(k=>Core.NICHES[k].osm.some(f=>{ const [a,b]=f.split("="); return t[a]===b }))||"general";
  l.category=Core.NICHES[l.niche].name; l.address=[t["addr:street"],t["addr:housenumber"]].filter(Boolean).join(", "); l.city=get("addr:city")||city;
  l.phone=get("phone","contact:phone","contact:mobile","mobile"); l.email=get("email","contact:email");
  l.telegram=get("contact:telegram","telegram"); l.instagram=get("contact:instagram","instagram"); l.whatsapp=get("contact:whatsapp","whatsapp");
  const sites=["website","contact:website","url","contact:url"].map(k=>get(k)).filter(Boolean);
  l.website=sites.find(u=>!social(u))||""; if(!l.instagram) l.instagram=sites.find(u=>/instagram\.com/i.test(u))||"";
  if(!l.whatsapp) l.whatsapp=sites.find(u=>/wa\.me|whatsapp\.com/i.test(u))||"";
  l.opening_hours=get("opening_hours"); l.source="OpenStreetMap"; l.lat=c.lat??""; l.lon=c.lon??"";
  l.tags=["amenity","shop","craft","cuisine","beauty","healthcare","healthcare:speciality","leisure","sport","tourism","office","club"].filter(k=>t[k]).map(k=>k+"="+t[k]).join(" ");
  return l;
}
function select(els,{city,skip=[],limit=30}){
  const n={found:0,site:0,contact:0,chain:0,dup:0,known:0}, count=new Map(), all=new Map();
  for(const el of els) if(el&&el.tags&&el.tags.name) all.set(el.type+el.id,el);
  n.found=all.size;
  for(const el of all.values()){ const k=norm(el.tags.name); count.set(k,(count.get(k)||0)+1) }
  const ids=new Set(skip.map(l=>l.oldId||l.id)), pass=[];
  /* на карте часто нет адреса: тогда совпадения названия достаточно */
  const known=l=>ids.has(l.id)||!!Core.twin(l,skip)||skip.some(x=>norm(x.name)===norm(l.name)&&(!x.address||!l.address));
  for(const el of all.values()){
    const l=toLead(el,city), key=norm(l.name);
    if(l.website){ n.site++; continue }
    if(!phones(l).length){ n.contact++; continue }
    if(!key||count.get(key)>=CHAIN||el.tags["brand:wikidata"]||el.tags["operator:wikidata"]){ n.chain++; continue }
    if(known(l)){ n.known++; continue }
    pass.push(Core.analyze(l));
  }
  pass.sort((a,b)=>b.score-a.score||(a.id<b.id?-1:1));
  const sn=new Set(), sp=new Set(), leads=[];
  for(const l of pass){ const k=norm(l.name), p=phones(l); if(sn.has(k)||p.some(x=>sp.has(x))){ n.dup++; continue } sn.add(k); p.forEach(x=>sp.add(x)); leads.push(l) }
  return {leads:leads.slice(0,limit),n:Object.assign(n,{fit:leads.length})};
}
function query(box,niche){
  const by={}; for(const f of Core.NICHES[niche].osm){ const [a,b]=f.split("="); (by[a]=by[a]||[]).push(b) }
  return `[out:json][timeout:60];\n(\n${Object.entries(by).map(([a,v])=>`  nwr["${a}"~"^(${v.join("|")})$"]["name"](${box});`).join("\n")}\n);\nout center tags;`;
}
const curl=(args,input)=>execFileSync("curl",["-sS","-f","-m","90","-A","osm-find/1.0",...args],{input,encoding:"utf8",maxBuffer:1e8,stdio:["pipe","pipe","ignore"]});
function overpass(q){
  for(let r=0;r<3;r++){ if(r) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,r*10000); /* серверы ограничивают частоту */
   for(const u of SERVERS){
    try{ const j=JSON.parse(curl(["--data-urlencode","data@-",u],q)); if(!Array.isArray(j.elements)||/timed out|runtime error/i.test(j.remark||"")) continue; return j.elements }catch{}
   }
  }
  return null;
}
function boxOf(city){
  if(Object.prototype.hasOwnProperty.call(BOX,city)) return BOX[city];
  try{ const b=JSON.parse(curl(["-G","--data-urlencode","q="+city+", Казахстан","https://nominatim.openstreetmap.org/search?format=json&limit=1"]))[0].boundingbox.map(Number); return [b[0],b[2],b[1],b[3]].join(",") }catch{ return null }
}
function readSkip(f){
  const read=x=>{ const j=JSON.parse(fs.readFileSync(x,"utf8")); return Array.isArray(j)?j:Array.isArray(j.leads)?j.leads:j.name?[j]:Object.values(j) };
  const a=fs.statSync(f).isDirectory()?fs.readdirSync(f).filter(x=>x.endsWith(".json")).flatMap(x=>read(path.join(f,x))):read(f);
  return a.map(x=>x&&x.data&&x.data.name?Object.assign({id:x.id},x.data):x).filter(x=>x&&typeof x==="object"&&x.name);
}
function args(a){
  const o={}; for(let i=0;i<a.length;i++){ if(a[i]==="--split"){ o.split=true; continue }
    if(!/^--(city|niches|limit|out|skip)$/.test(a[i])||!a[i+1]||a[i+1].startsWith("--")) throw new Error("Непонятный параметр: "+a[i]); o[a[i].slice(2)]=a[++i] }
  o.city=(o.city||"Алматы").trim(); if(!/^[\p{L}\s.-]{2,60}$/u.test(o.city)) throw new Error("Город: только буквы, до 60 знаков");
  o.niches=[...new Set(String(o.niches||"").split(",").map(s=>s.trim()).filter(Boolean))];
  const bad=o.niches.filter(k=>k==="general"||!Object.keys(Core.NICHES).includes(k));
  if(!o.niches.length||bad.length) throw new Error("Ниши: "+Object.keys(Core.NICHES).filter(k=>k!=="general").join(", "));
  o.limit=o.limit===undefined?30:+o.limit; if(!Number.isInteger(o.limit)||o.limit<1||o.limit>500) throw new Error("--limit: целое от 1 до 500");
  if(!o.out) throw new Error("Нужен --out"); o.out=path.resolve(o.out);
  const inside=d=>{ const r=path.relative(d,o.out); return !r.startsWith("..")&&!path.isAbsolute(r) };
  if(inside(ROOT)&&!inside(path.join(ROOT,".claude/site-check-out"))) throw new Error("Репозиторий публичный: контакты пишите в .claude/site-check-out/ или вне проекта");
  return o;
}
function main(){
  let o, skip; try{ o=args(process.argv.slice(2)) }catch(e){ console.error(e.message); return 2 }
  try{ skip=o.skip?readSkip(o.skip):[] }catch{ console.error("Файл --skip не читается"); return 2 }
  const box=boxOf(o.city); if(!box){ console.error("Не удалось найти границы города"); return 1 }
  const els=[]; let fail=0;
  for(const k of o.niches){ const r=overpass(query(box,k)); if(r) els.push(...r); else { fail++; console.error(k+": серверы карты не ответили") } }
  if(fail===o.niches.length) return 1;
  const {leads,n}=select(els,{city:o.city,skip,limit:o.limit});
  if(o.split){ fs.mkdirSync(o.out,{recursive:true}); for(const l of leads) fs.writeFileSync(path.join(o.out,l.id+".json"),JSON.stringify(l)) }
  else { fs.mkdirSync(path.dirname(o.out),{recursive:true}); fs.writeFileSync(o.out,JSON.stringify({city:o.city,niches:o.niches,at:Date.now(),leads},null,1)) }
  console.log(`На карте: ${n.found}. С сайтом: ${n.site}. Без телефона: ${n.contact}. Сети и типовые названия: ${n.chain}. Уже есть: ${n.known}. Повторы: ${n.dup}. Подходят: ${n.fit}. Записано: ${leads.length}.${fail?` Не ответили ниши: ${fail}.`:""}`);
  return 0;
}
if(require.main===module) process.exitCode=main();
module.exports={select,toLead,query,args};
