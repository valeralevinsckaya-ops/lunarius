// Лунный календарь на месяц: фазы, входы Луны в знаки, границы лунных суток (восходы в Москве), данные на 12:00 мск.
// Запуск: node scripts/lunar_month_data.js > docs/lunar_2027_01.json (нужен пакет astronomy-engine)
const A=require('astronomy-engine');const MSK=3;
const SIGN=['Овен','Телец','Близнецы','Рак','Лев','Дева','Весы','Скорпион','Стрелец','Козерог','Водолей','Рыбы'];
const lon=d=>A.EclipticGeoMoon(A.MakeTime(d)).lon;
const sidx=d=>Math.floor(((lon(d)%360)+360)%360/30);
const f=d=>{const x=new Date(d.getTime()+MSK*3600e3);return x.toISOString().slice(0,16).replace('T',' ')};
const start=new Date('2026-12-01T00:00:00Z'), end=new Date('2027-02-10T00:00:00Z');
// phases
const ph=[];let q=A.SearchMoonQuarter(start);while(q.time.date<end){ph.push({q:q.quarter,t:f(q.time.date),sign:SIGN[sidx(q.time.date)],deg:(lon(q.time.date)%30).toFixed(1)});q=A.NextMoonQuarter(q);}
// ingresses
const ing=[];let t=new Date('2026-12-30T00:00:00Z');let cur=sidx(t);
while(t<new Date('2027-02-02T00:00:00Z')){const n=new Date(t.getTime()+60e3*10);const s=sidx(n);if(s!==cur){let a=t,b=n;for(let i=0;i<12;i++){const m=new Date((a.getTime()+b.getTime())/2);if(sidx(m)===cur)a=m;else b=m;}ing.push({t:f(b),sign:SIGN[s]});cur=s;}t=n;}
// lunar days (Moscow moonrise)
const OBS=new A.Observer(55.7558,37.6173,150);const rises=[];let tt=new A.AstroTime(new Date('2026-11-20T00:00:00Z'));
for(let i=0;i<120;i++){const r=A.SearchRiseSet(A.Body.Moon,OBS,+1,tt,3);if(!r||r.date>end)break;rises.push(r.date);tt=r.AddDays(0.1);}
const news=ph.filter(x=>x.q===0).map(x=>new Date(x.t.replace(' ','T')+':00+03:00'));
const ld=[];// boundaries: day1 starts at new moon, day2 at first moonrise after, etc
for(let k=0;k<news.length;k++){const nm=news[k],next=news[k+1]||end;let n=1;ld.push({n:1,t:f(nm)});for(const r of rises){if(r>nm&&r<next){n++;ld.push({n,t:f(r)});}}}
// daily at 12:00 MSK
const days=[];for(let d=1;d<=31;d++){const dt=new Date(Date.UTC(2027,0,d,9,0));const p=A.MoonPhase(dt);const ill=A.Illumination(A.Body.Moon,dt).phase_fraction;days.push({d,sign:SIGN[sidx(dt)],phase:+p.toFixed(1),ill:Math.round(ill*100)});}
console.log(JSON.stringify({ph,ing,ld:ld.filter(x=>x.t>='2026-12-30'&&x.t<'2027-02-02'),days}));
