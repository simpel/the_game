import { createClient } from '@supabase/supabase-js';
import * as M from './motion.js';

const $=id=>document.getElementById(id);
const cv=$('c'),ctx=cv.getContext('2d');
let W,H,DPR;
function resize(){DPR=Math.min(devicePixelRatio||1,3);W=innerWidth;H=innerHeight;cv.width=W*DPR;cv.height=H*DPR}
addEventListener('resize',resize);resize();

const PAL={road:'#fbfaf7',edge:'#d9d0c1',ink:'#3a3a40',muted:'#a39a8f',dot:'#cdc3b2'};
const TYPES={
  gun:  {shape:'circle', color:'#e05a47',range:2.6,rate:1.6,dmg:1,cost:2,name:'Dot',desc:'quick, single target'},
  burst:{shape:'square', color:'#eea43a',range:2.2,rate:.55,dmg:1.4,area:1.1,cost:3,name:'Burst',desc:'hits a cluster'},
  frost:{shape:'tri',    color:'#4a90b8',range:1.9,rate:.8, dmg:.2,slow:1.2,cost:3,name:'Frost',desc:'slows everything near'},
  long: {shape:'diamond',color:'#7a63a8',range:5,  rate:.35,dmg:5,cost:4,name:'Long',desc:'far reach, slow fire'},
};
const ORDER=['gun','burst','frost','long'];
// three upgrade branches per tower; each up to BR_MAX; each costs one coin
const BRANCH=['reach','power','speed'],DEPOT_BR=['walls','guard','field'],BR_MAX=3,upCost=t=>1;   // every upgrade costs one coin
// [name, what the next level gives (first level, later levels)]
const BR_TXT={reach:['Reach','+16% range'],power:['Power','+55% dmg'],speed:['Velocity','+30% rate'],
  walls:['Walls','+4 lives'],guard:['Gun',['+gun','+gun power']],field:['Slow',['slow zone','+zone size']]};
const BR_ICON={
  reach:['reach',`<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="9" r="7" stroke-dasharray="2.6 2.2"/><circle cx="9" cy="9" r="2" fill="currentColor" stroke="none"/></svg>`],
  power:['power',`<svg width="18" height="18" viewBox="0 0 18 18"><path d="M10.5 1.5 4 10h4.2L7 16.5 14 7.6H9.6z" fill="currentColor"/></svg>`],
  speed:['velocity',`<svg width="20" height="14" viewBox="0 0 22 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l5 5-5 5M12 3l5 5-5 5"/></svg>`],
  walls:['walls (+4 lives)',`<svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><path d="M2 7h3V4h2v3h4V4h2v3h3v9H2z"/></svg>`],
  guard:['guard gun',`<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="11" r="4"/><path d="M9 7V2"/></svg>`],
  field:['slow field',`<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="9" r="3"/><circle cx="9" cy="9" r="7" opacity=".5"/></svg>`]};
// depot: guard shoots the closest enemy, field slows everything near it
function baseStats(){const u=S.base.up;return{gR:2.3+.45*u.guard,gDmg:1.2*Math.pow(1.6,u.guard-1),gRate:1.4,fR:u.field?1.4+.5*u.field:0}}
function stats(t){const T=TYPES[t.type],u=t.up||{reach:0,power:0,speed:0};
  return{range:T.range*S.mods.range*(1+.16*u.reach),rate:T.rate*S.mods.rate*Math.pow(1.3,u.speed),dmg:T.dmg*Math.pow(1.55,u.power),
    area:T.area&&T.area*(1+.1*u.power),slow:T.slow&&T.slow*(1+.25*u.power)}}
const ENEMY={
  grunt:{c:'#62666f',hp:1,  sp:1.25,gap:.8, dmg:1,shape:'car',  size:1},
  fast: {c:'#d4728f',hp:.6, sp:2.1, gap:.45,dmg:1,shape:'slim', size:1,   name:'fast cars'},
  swarm:{c:'#b49a4c',hp:.28,sp:1.7, gap:.2, dmg:1,shape:'dot',  size:.7,  name:'swarms'},
  armor:{c:'#56707f',hp:1.5,sp:1,   gap:1,  dmg:2,shape:'plate',size:1.1, name:'armored — shrug off small hits',armor:1},
  tank: {c:'#2e3440',hp:4,  sp:.8,  gap:1.2,dmg:3,shape:'car',  size:1.35,name:'tanks'},
  split:{c:'#3f8f86',hp:1.3,sp:1.1, gap:.9, dmg:1,shape:'hex',  size:1,   name:'splitters — break in two',split:2},
  mend: {c:'#6aa56a',hp:1.4,sp:1.05,gap:.9, dmg:1,shape:'plus', size:1,   name:'menders — heal over time',regen:.07},
  mini: {c:'#3f8f86',hp:.3, sp:1.6, gap:0,  dmg:1,shape:'dot',  size:.6},
  boss: {c:'#8c3b4a',hp:24, sp:.55, gap:2,  dmg:5,shape:'boss', size:2,   armor:.6},
  gunner:{c:'#c0603a',hp:1.2,sp:1,  gap:1,  dmg:1,shape:'gunner',size:1,  name:'gunners — they jam your towers',shoot:{range:2.6,every:2.2,jam:1.6}},
  digger:{c:'#9a7b55',hp:1.3,sp:.95,gap:1.1,dmg:1,shape:'drill',size:1.05,name:'diggers — tunnel shortcuts'},
};
const INTRO={fast:1,swarm:2,armor:3,digger:3,tank:4,split:5,gunner:6,mend:7}; // tier (goals reached) at which each type joins
const N4=[[1,0],[-1,0],[0,1],[0,-1]];
const K=(x,y)=>x+','+y;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ZMIN=12,ZMAX=120;
const store=(()=>{try{const t='__t';localStorage.setItem(t,t);localStorage.removeItem(t);return localStorage}catch(_){const m={};
  return{getItem:k=>k in m?m[k]:null,setItem:(k,v)=>{m[k]=String(v)},removeItem:k=>{delete m[k]}}}})(); // sandboxed frames may block storage
let best=+store.getItem('roadBest')||0;
let S,cam={x:0,y:0,z:48},camAnim=null;

/* ---------- path ---------- */
const L=()=>S.path.length-1;
function posAt(d){const p=S.path,n=p.length-1;d=clamp(d,0,n);const i=Math.min(n-1,Math.floor(d)),f=d-i,a=p[i],b=p[i+1];
  return{x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,a:Math.atan2(a.y-b.y,a.x-b.x)}}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}
function okCell(x,y,tip,tmp,strict){
  const k=K(x,y);if(tmp.has(k)||S.tmap.has(k)||S.tunnel.has(k))return false;
  if(S.pathSet.has(k))return strict===2; // tier 2: bridge over existing road
  if(strict===1)for(const[dx,dy]of N4){const nx=x+dx,ny=y+dy;if(nx===tip.x&&ny===tip.y)continue;const nk=K(nx,ny);if(S.pathSet.has(nk)||tmp.has(nk))return false}
  return true}
function grow(n){
  const b=S.path[0];
  for(const strict of[1,0,2]){
    const tmp=new Set(),add=[];var budget=4000;
    const dfs=(tip,dir,k)=>{
      if(k===n)return!S.pathSet.has(K(tip.x,tip.y));if(--budget<0)return false;
      const opts=[dir,[dir[1],-dir[0]],[-dir[1],dir[0]]].map(d=>{const x=tip.x+d[0],y=tip.y+d[1];
        return{x,y,d,s:Math.random()*(d===dir?1.6:1)+Math.hypot(x-b.x,y-b.y)/Math.hypot(tip.x-b.x,tip.y-b.y||1)*.6}}).sort((a,c)=>c.s-a.s);
      for(const o of opts){if(!okCell(o.x,o.y,tip,tmp,strict))continue;
        tmp.add(K(o.x,o.y));add.push({x:o.x,y:o.y});
        if(dfs(o,o.d,k+1))return true;tmp.delete(K(o.x,o.y));add.pop()}
      return false};
    const tip=S.path[S.path.length-1],prev=S.path[S.path.length-2];budget=4000;
    if(dfs(tip,prev?[tip.x-prev.x,tip.y-prev.y]:[1,0],0)){for(const c of add){S.path.push(c);S.pathSet.add(K(c.x,c.y))}return true}
  }
  return false}
function recalcElig(){
  const e=new Set();
  for(const p of S.path)for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++){const k=K(p.x+dx,p.y+dy);if(!S.pathSet.has(k)&&!S.tmap.has(k))e.add(k)}
  for(const sc of S.shortcuts)for(const c of sc.cells)for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const k=K(c.x+dx,c.y+dy);if(!S.pathSet.has(k)&&!S.tmap.has(k))e.add(k)}
  for(const sc of S.shortcuts)sc.cells.slice(0,sc.dug).forEach(c=>e.delete(K(c.x,c.y)));
  const t=S.path[S.path.length-1];for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)e.delete(K(t.x+dx,t.y+dy));
  S.elig=e}

/* ---------- game ---------- */
function newGame(){
  S={path:[{x:0,y:0}],pathSet:new Set([K(0,0)]),towers:[],tmap:new Map(),enemies:[],shells:[],fx:[],bullets:[],
     inv:{gun:4,burst:0,frost:0,long:0},owned:new Set(['gun']),lives:10,maxLives:10,shownGoal:0,phase:'play',
     queue:[],spawnT:2,mods:{range:1,rate:1},drawLen:0,elig:new Set(),time:0,focus:null,parts:0,pick:null,drag:null,
     paused:false,edit:false,mode:'build',depotHit:0,base:{depot:true,x:0,y:0,lv:1,spent:0,up:{walls:0,guard:0,field:0},cd:0},lenShown:12,tier:0,kills:0,goalFrom:0,goal:10,seen:new Set(['grunt']),
     shortcuts:[],dig:null,tunnel:new Set()};
  grow(12);recalcElig();fit(true,40);$('len').textContent=L();
  closePop();Overlay.close('over');Overlay.close('offer');S.pending=0;S.offer=null;ui();
}
function banner(t,sub){const b=$('banner');$('bannerT').textContent=t;$('bannerS').textContent=sub||'';M.banner(b)}
function hurt(e,d){if(e.hp<=0)return;if(e.armor)d=Math.max(d*.25,d-e.armor);e.hp-=d;e.flash=1}

/* continuous spawning: difficulty = goals reached (tier) + elapsed time */
const level=()=>1+S.tier*.85+S.time/400;   // each upgrade earned makes enemies a step stronger; time barely counts
function enemyHp(){const w=level();return 1.4+w*.6+w*w*.08}
function pickEnemy(){
  const pool=[['grunt',4]];
  for(const[t,at]of Object.entries(INTRO)){if(S.tier<at)continue;if(t==='digger'&&L()<DIG_MIN_ROAD)continue;
    pool.push([t,t==='fast'?2:t==='tank'?.6:t==='digger'?.7:1])}
  let r=Math.random()*pool.reduce((a,p)=>a+p[1],0);for(const p of pool)if((r-=p[1])<0)return p[0];return'grunt'}
function spawnTick(dt){
  if(S.time<3)return;                            // short breather, then it starts by itself
  S.spawnT-=dt;if(S.spawnT>0)return;
  let t,gap;
  if(S.queue.length){t=S.queue.shift();gap=.2}
  else{t=pickEnemy();if(t==='swarm')S.queue.push('swarm','swarm','swarm');
    gap=ENEMY[t].gap*Math.max(.45,1-S.tier*.04)*(.7+Math.random()*.6)}
  if(t==='boss')banner('Boss','every 10th upgrade brings one');
  else if(!S.seen.has(t)){S.seen.add(t);if(ENEMY[t].name)banner('New',ENEMY[t].name)}
  spawn(t,enemyHp()*ENEMY[t].hp,L());S.spawnT=gap;
}

/* upgrades come from kill goals */
// every goal offers the same three: reach, tempo or coins (coins buy towers and tower upgrades)
const coinPerk=()=>4+Math.floor(S.tier/3);
function pickPerks(){return[
  {label:'Reach +12%',sub:'all towers',icon:'ring',apply:()=>S.mods.range*=1.12},
  {label:'Tempo +12%',sub:'all towers',icon:'tempo',apply:()=>S.mods.rate*=1.12},
  {label:`+${coinPerk()} coins`,sub:'buy towers & upgrades',icon:'part',n:coinPerk(),apply(){S.parts+=this.n}}]}
function onKill(){
  S.kills++;
  while(S.kills>=S.goal&&S.phase==='play')goalReached();
  ui();
}
function goalReached(){
  S.tier++;S.goalFrom=S.goal;S.shownGoal=0;S.goal+=8+S.tier*4;S.parts+=2;
  if(S.offer){S.pending++;ui();return}   // one offer at a time; the rest wait their turn
  showOffer();
}
function showOffer(){
  const g=3+Math.min(5,Math.floor(S.tier/2));S.offer={g,perks:pickPerks()};
  const box=$('cards');box.innerHTML='';
  for(const p of S.offer.perks){
    const b=document.createElement('button');b.className='card';
    const ic=p.tower?`<i class="sh ${TYPES[p.tower].shape}" style="background:${TYPES[p.tower].color}"></i>`
      :p.icon==='tempo'?`<svg width="22" height="16" viewBox="0 0 22 16" fill="none" stroke="#3a3a40" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l5 5-5 5M12 3l5 5-5 5"/></svg>`
      :p.icon==='part'?`<span class="price">${p.n}</span>`
      :`<i class="sh ${p.icon}" style="${p.icon==='dot'?'background:#3a3a40':''}"></i>`;
    b.innerHTML=`<span class="ic">${ic}</span><span><b>${p.label}</b><small>${p.sub}</small></span><span class="g">+${g} road</span>`;
    b.onclick=()=>choose(p,g);box.appendChild(b);
  }
  if(Overlay.isOpen('offer'))M.cardsIn(box.children);
  ui();
}
function choose(p,g){
  S.taken=(S.taken||0)+1;if(S.taken%10===0)S.queue.unshift('boss');
  p.apply();
  grow(g);recalcElig();
  best=Math.max(best,L());store.setItem('roadBest',best);
  S.offer=null;
  const tip=S.path[S.path.length-1],s=toScreen(tip.x,tip.y);
  if(!S.edit||s.x<50||s.x>W-50||s.y<110||s.y>H-110)fit(false);
  ui();
  if(S.pending>0&&S.phase==='play'){S.pending--;showOffer();renderShop()}   // next one waiting: keep the menu open on it
  else Overlay.close('offer');
  ui();
}
// one full-screen menu behind the coin button: pending upgrade pick (if any) + tower shop. Pauses the game.
/* ---------- overlay component ----------
   Any <div class="ov" id="…" hidden> gets its content wrapped in .ov-body (centred, scrolls if tall).
   Overlay.open/close/isOpen are the only way overlays are shown or hidden. */
const Overlay={
  init(){for(const el of document.querySelectorAll('.ov')){if(el.firstElementChild&&el.firstElementChild.classList.contains('ov-body'))continue;
    const b=document.createElement('div');b.className='ov-body';while(el.firstChild)b.appendChild(el.firstChild);el.appendChild(b);
    // a tap on the backdrop (not on the content) closes it, unless the overlay is marked data-modal
    if(!el.hasAttribute('data-modal'))el.addEventListener('click',e=>{if(e.target===el||e.target===b)Overlay.close(el.id)})}},
  open(id){const el=$(id);if(!el.hidden&&!el._closing)return;el._closing=false;el.hidden=false;el.scrollTop=0;M.overlayIn(el)},
  close(id){const el=$(id);if(el.hidden||el._closing)return;el._closing=true;M.overlayOut(el,()=>{if(el._closing){el.hidden=true;el._closing=false}});if(S)ui()},
  isOpen(id){const el=$(id);return!el.hidden&&!el._closing}};
Overlay.init();
function openOffer(){if(S.phase!=='play')return;closePop();renderShop();Overlay.open('offer');ui()}
function renderShop(){$('pickSec').hidden=!S.offer;const box=$('shopCards');box.innerHTML='';
  for(const t of ORDER){const T=TYPES[t],b=document.createElement('button');b.className='card';b.disabled=S.parts<T.cost;
    b.setAttribute('aria-label',`Buy ${T.name} for ${T.cost} coins`);
    b.innerHTML=`<span class="ic"><i class="sh ${T.shape}" style="background:${T.color}"></i></span><span><b>${T.name}</b><small>${T.desc}</small></span><span class="own">${S.inv[t]} in tray</span><span class="price">${T.cost}</span>`;
    b.onclick=()=>{buyTower(t);renderShop()};box.appendChild(b)}}
$('coinBtn').onclick=openOffer;$('offerLater').onclick=()=>{Overlay.close('offer');ui()};
function gameOver(){
  S.phase='over';closePop();Overlay.close('offer');S.offer=null;best=Math.max(best,L());store.setItem('roadBest',best);
  $('big').textContent=L();$('overBest').textContent='best '+best;Overlay.open('over');ui();
  (S.devUsed?Promise.resolve():submitRun(L(),S.tier+1)).then(showBoard);   // dev-assisted runs aren't posted
}
function place(x,y,type){
  const k=K(x,y);if(!(S.inv[type]>0))return false;
  if(!blockDig(k))return false;          // would leave the diggers no way through: not allowed here
  const t={type,x,y,cd:0,cdMax:1,kick:0,lv:1,up:{reach:0,power:0,speed:0},spent:0,ang:-Math.PI/2,born:S.time};
  S.towers.push(t);S.tmap.set(k,t);S.inv[type]--;S.elig.delete(k);S.focus={t,until:S.time+1.4};
  ui();return true;
}
function moveTower(t,x,y){
  const k=K(x,y);if(!blockDig(k))return false;
  S.tmap.delete(K(t.x,t.y));t.x=x;t.y=y;t.born=S.time;S.tmap.set(k,t);recalcElig();S.focus={t,until:S.time+1.4};return true}
function openPop(t){S.pick=t;S.focus=null;renderPop()}
function closePop(){if(S)S.pick=null;$('pop').hidden=true}
function renderPop(){
  const t=S.pick;if(!t)return closePop();
  const brs=t.depot?DEPOT_BR:BRANCH,c=upCost(t),full=brs.every(b=>t.up[b]>=BR_MAX);
  const box=$('brs');box.innerHTML='';
  for(const b of brs){const n=t.up[b],el=document.createElement('button');el.className='pb br';el.setAttribute('aria-label','Upgrade '+BR_ICON[b][0]);
    const tx=BR_TXT[b],fx=Array.isArray(tx[1])?tx[1][n?1:0]:tx[1];
    el.innerHTML=BR_ICON[b][1]+(n>=BR_MAX?'<b>max</b>':`<b>${fx}</b>`);
    const f=n/BR_MAX*100;   // border fills clockwise with this branch's level; full = maxed
    el.style.cssText=`border:2.5px solid transparent;background:linear-gradient(var(--bg),var(--bg)) padding-box,conic-gradient(var(--ink) 0 ${f}%,var(--edge) ${f}% 100%) border-box`;
    el.disabled=n>=BR_MAX||S.parts<c||!!t.busy;el.onclick=()=>upgrade(b);box.appendChild(el)}
  $('pickBtn').hidden=!!t.depot;if($('pop').hidden){$('pop').hidden=false;M.popIn($('pop'))}
}
// upgrades take time; a tower doesn't fire while it's being upgraded
const upTime=t=>2+t.lv*.6;
function upgrade(b){const t=S.pick;if(!t||t.busy||t.up[b]>=BR_MAX||S.parts<upCost(t))return;
  S.parts-=upCost(t);t.spent+=upCost(t);t.busy={b,left:upTime(t),dur:upTime(t)};closePop();ui()}
function upgradeTick(t,dt){if(!t.busy)return;t.busy.left-=dt;if(t.busy.left>0)return;
  const b=t.busy.b;t.busy=null;t.up[b]++;t.lv++;t.born=S.time;if(b==='walls'){S.maxLives+=4;S.lives+=4}
  S.fx.push({k:'ring',x:t.x,y:t.y,r0:.3,r1:.8,c:t.depot?PAL.ink:TYPES[t.type].color,t:0,life:.4});ui()}
function pickUp(){const t=S.pick;if(!t||t.depot)return;
  S.towers=S.towers.filter(o=>o!==t);S.tmap.delete(K(t.x,t.y));S.inv[t.type]++;S.parts+=Math.floor(t.spent/2);
  recalcElig();closePop();ui()}
$('pickBtn').onclick=pickUp;

/* ---------- diggers & shortcuts ----------
   A shortcut joins road index i (upstream) to road index j (closer to the depot) through cells.
   pts = [path[i], ...cells, path[j]]; `dug` cells are open. Diggers walk to the dig front and extend it;
   every digger joins the one active dig, so more diggers = faster. Done shortcuts are used by everyone. */
const DIG_MIN_ROAD=30,DIG_RATE=.6,DIG_MIN_SAVE=6;
function digBlocked(k){return S.tmap.has(k)||S.pathSet.has(k)||S.tunnel.has(k)}
// threat map: how many towers cover each cell (frost counts less, it doesn't kill)
function threatMap(){const m=new Map();
  for(const t of S.towers){const R=stats(t).range,w=TYPES[t.type].slow?.4:1,r=Math.ceil(R);
    for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++)if(dx*dx+dy*dy<=R*R){const k=K(t.x+dx,t.y+dy);m.set(k,(m.get(k)||0)+w)}}
  if(S.base.up.guard){const R=baseStats().gR,r=Math.ceil(R);for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++)if(dx*dx+dy*dy<=R*R){const k=K(dx,dy);m.set(k,(m.get(k)||0)+1)}}
  return m}
const THREAT_COST=1.5;   // one covered cell is worth this many extra steps of tunnelling to avoid
// cheapest tunnel from→to (Dijkstra), steering around tower coverage
function digRoute(from,to,threat,extraBlock){
  const goal=K(to.x,to.y),start=K(from.x,from.y),cost=new Map([[start,0]]),prev=new Map([[start,null]]),h=[[0,from.x,from.y]];
  const lim=Math.abs(from.x-to.x)+Math.abs(from.y-to.y)+12;
  const push=e=>{h.push(e);let i=h.length-1;while(i){const p=(i-1)>>1;if(h[p][0]<=h[i][0])break;[h[p],h[i]]=[h[i],h[p]];i=p}};
  const pop=()=>{const top=h[0],last=h.pop();if(h.length){h[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;
    if(l<h.length&&h[l][0]<h[m][0])m=l;if(r<h.length&&h[r][0]<h[m][0])m=r;if(m===i)break;[h[m],h[i]]=[h[i],h[m]];i=m}}return top};
  while(h.length){const[c0,cx,cy]=pop(),ck=K(cx,cy);if(c0>cost.get(ck))continue;
    for(const[dx,dy]of N4){const x=cx+dx,y=cy+dy,k=K(x,y);
      if(k===goal){const out=[];let p=ck;while(p&&p!==start){const[a,b]=p.split(',').map(Number);out.unshift({x:a,y:b});p=prev.get(p)}return out}
      if(digBlocked(k)||(extraBlock&&extraBlock.has(k)))continue;
      if(Math.abs(x-from.x)+Math.abs(y-from.y)+Math.abs(x-to.x)+Math.abs(y-to.y)>lim)continue;
      const nc=c0+1+THREAT_COST*(threat.get(k)||0);if(nc>=(cost.has(k)?cost.get(k):1e9))continue;
      cost.set(k,nc);prev.set(k,ck);push([nc,x,y])}}
  return null}
const spanned=(i,j)=>S.shortcuts.some(s=>!(i<=s.j||j>=s.i));
// Diggers want the tunnel that skips the most tower coverage (and road) on the way to the depot.
function planDig(maxI=1e9){
  const p=S.path,n=Math.min(p.length-1,Math.floor(maxI)+2),cand=[],threat=threatMap();
  const pre=[0];for(let k=1;k<=n;k++)pre[k]=pre[k-1]+(threat.get(K(p[k].x,p[k].y))||0);   // coverage along the road
  const value=(save,gain)=>save+THREAT_COST*gain;
  for(let i=n-2;i>=6;i--)for(let j=4;j<i-3;j++){                                   // j≥4: they surface a few cells short of the depot
    const m=Math.abs(p[i].x-p[j].x)+Math.abs(p[i].y-p[j].y),save=(i-j)-m,gain=pre[i-1]-pre[j];
    if(m>=2&&save>=1&&value(save,gain)>0)cand.push({i,j,est:value(save,gain)-(spanned(i,j)?100:0)})}   // overlapping only as a last resort
  cand.sort((a,b)=>b.est-a.est);
  let bestSc=null;
  for(const c of cand.slice(0,30)){const cells=digRoute(p[c.i],p[c.j],threat);if(!cells||!cells.length)continue;
    const save=(c.i-c.j)-(cells.length+1);if(save<1)continue;
    const gain=(pre[c.i-1]-pre[c.j])-cells.reduce((s,q)=>s+(threat.get(K(q.x,q.y))||0),0),v=value(save,gain);
    const vv=v-(spanned(c.i,c.j)?100:0);if(v>0&&(!bestSc||vv>bestSc.v))bestSc={i:c.i,j:c.j,cells,save,v:vv}}
  if(!bestSc)return null;
  const sc={i:bestSc.i,j:bestSc.j,cells:bestSc.cells,dug:0,prog:0,done:false};
  sc.pts=[p[sc.i],...sc.cells,p[sc.j]];
  for(const c of sc.cells)S.tunnel.add(K(c.x,c.y));
  S.shortcuts.push(sc);recalcElig();banner('Diggers!','they are tunnelling a shortcut');return sc}
function blockDig(k){
  // a tower on a planned (undug) tunnel cell forces a re-route from the dig front; refuse if impossible
  const sc=S.dig;if(!sc||!S.tunnel.has(k))return true;
  const idx=sc.cells.findIndex(c=>K(c.x,c.y)===k);if(idx<sc.dug)return idx<0;   // dug cells are open road
  const front=sc.dug?sc.cells[sc.dug-1]:S.path[sc.i];
  for(const c of sc.cells.slice(sc.dug))S.tunnel.delete(K(c.x,c.y));
  const rest=digRoute(front,S.path[sc.j],threatMap(),new Set([k]));
  const keep=rest||sc.cells.slice(sc.dug);
  sc.cells=[...sc.cells.slice(0,sc.dug),...keep];sc.pts=[S.path[sc.i],...sc.cells,S.path[sc.j]];
  for(const c of sc.cells)S.tunnel.add(K(c.x,c.y));
  recalcElig();return!!rest}
function polyAt(pts,s){const n=pts.length-1;s=clamp(s,0,n);const i=Math.min(n-1,Math.floor(s)),f=s-i,a=pts[i],b=pts[i+1];
  return{x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,a:Math.atan2(b.y-a.y,b.x-a.x)}}
function nextShortcut(e){let best=null;
  for(const sc of S.shortcuts){if(sc.i>e.d+1e-6)continue;if(!sc.done&&!(e.t==='digger'&&sc===S.dig))continue;if(!best||sc.i>best.i)best=sc}
  return best}
function moveEnemy(e,dist,dt){
  for(let guard=0;guard<6&&dist>1e-9;guard++){
    if(e.route){const sc=e.route,len=sc.pts.length-1;
      const cap=sc.done?len:sc.dug;                       // diggers stop at the dig front
      if(e.rs+dist<cap){e.rs+=dist;dist=0;break}
      dist-=Math.max(0,cap-e.rs);e.rs=cap;
      if(!sc.done){e.digging=true;break}
      e.route=null;e.d=sc.j;continue}
    const sc=nextShortcut(e),stop=sc?sc.i:0;
    if(e.d-dist>stop){e.d-=dist;dist=0;break}
    dist-=e.d-stop;e.d=stop;
    if(sc){e.route=sc;e.rs=0}else break}
}
function enemyPos(e){const p=e.route?polyAt(e.route.pts,e.rs):posAt(e.d);e.x=p.x;e.y=p.y;e.a=e.route?p.a:p.a;
  e.rem=e.route?e.route.j+(e.route.pts.length-1-e.rs):e.d}

/* ---------- update ---------- */
const frozen=()=>S.paused||Overlay.isOpen('offer')||(S.drag&&S.drag.moving)||!!S.pick||Overlay.isOpen('acct');
function update(dt){
  if(camAnim){camAnim.t=Math.min(1,camAnim.t+dt/.7);const e=1-Math.pow(1-camAnim.t,3),a=camAnim.from,b=camAnim.to;
    cam.x=a.x+(b.x-a.x)*e;cam.y=a.y+(b.y-a.y)*e;cam.z=a.z+(b.z-a.z)*e;if(camAnim.t>=1)camAnim=null}
  S.drawLen=Math.min(L(),S.drawLen+dt*Math.max(8,(L()-S.drawLen)*3));
  if(S.lenShown<L()){S.lenShown++;const el=$('len');el.textContent=S.lenShown;el.classList.add('bump');clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove('bump'),120)}
  for(const f of S.fx){f.t+=dt;if(f.k==='shard'){f.x+=f.vx*dt;f.y+=f.vy*dt;f.vx*=.9;f.vy*=.9;f.rot+=dt*8}}S.fx=S.fx.filter(f=>f.t<f.life);
  if(frozen()&&S.phase!=='over')return;
  S.time+=dt;S.depotHit=Math.max(0,S.depotHit-dt*3);
  if(S.phase==='play')spawnTick(dt);
  // the active dig: the newest unfinished shortcut
  if(S.dig&&S.dig.done)S.dig=null;
  for(const e of S.enemies){
    e.slow-=dt;e.age+=dt;e.flash=Math.max(0,e.flash-dt*6);
    if(e.regen&&e.hp>0)e.hp=Math.min(e.max,e.hp+e.max*e.regen*dt);
    if(e.t==='digger'&&!S.dig&&!e.route&&S.time>=(S.digRetry||0)){S.dig=planDig(e.d);if(!S.dig)S.digRetry=S.time+.5}
    e.digging=false;
    const SH=ENEMY[e.t].shoot;
    if(SH&&e.hp>0&&S.phase==='play'){e.scd=(e.scd??SH.every*.5)-dt;let tg=null,bd=SH.range;
      for(const t of S.towers){const d=Math.hypot(t.x-e.x,t.y-e.y);if(d<bd){bd=d;tg=t}}
      e.aim=tg?Math.atan2(tg.y-e.y,tg.x-e.x):e.a;
      if(tg&&e.scd<=0){e.scd=SH.every;S.bullets.push({x:e.x,y:e.y,px:e.x,py:e.y,tg,jam:SH.jam,sp:7,c:ENEMY[e.t].c})}}
    moveEnemy(e,e.sp*(e.slow>0?.5:1)*dt,dt);
    enemyPos(e);
    if(e.digging&&S.dig===e.route){const sc=e.route;sc.prog+=DIG_RATE*dt;
      if(Math.random()<dt*10)S.fx.push({k:'shard',x:e.x,y:e.y,vx:(Math.random()-.5)*2,vy:(Math.random()-.5)*2,rot:0,c:'#b8a688',s:.04,t:0,life:.4});
      while(sc.prog>=1&&!sc.done){sc.prog-=1;sc.dug++;
        if(sc.dug>=sc.cells.length){sc.done=true;S.dig=null;banner('Shortcut open','enemies now cut through');
          const m=sc.pts[Math.floor(sc.pts.length/2)];S.fx.push({k:'ring',x:m.x,y:m.y,r0:.3,r1:2,c:'#b8a688',t:0,life:.8})}}}
    if(e.rem<=1e-6&&e.hp>0){e.hp=0;e.gone=1;
      if(S.phase==='play'){S.lives-=ENEMY[e.t].dmg;S.depotHit=1;S.fx.push({k:'ring',x:0,y:0,r0:.3,r1:1.4,c:'#e05a47',t:0,life:.6});navigator.vibrate&&navigator.vibrate(30);ui();if(S.lives<=0)gameOver()}}
  }
  if(S.phase==='play'){
    const B=S.base,bs=baseStats();B.cd=Math.max(0,B.cd-dt);
    if(B.up.field)for(const e of S.enemies)if(e.hp>0&&Math.hypot(e.x,e.y)<bs.fR)e.slow=Math.max(e.slow,.15);
    if(B.up.guard&&B.cd<=0){let tg=null;for(const e of S.enemies)if(e.hp>0&&Math.hypot(e.x,e.y)<bs.gR&&(!tg||e.rem<tg.rem))tg=e;
      if(tg){B.cd=1/bs.gRate;const a=Math.atan2(tg.y,tg.x);S.bullets.push({x:Math.cos(a)*.45,y:Math.sin(a)*.45,tg,dmg:bs.gDmg,c:PAL.ink,px:0,py:0})}}
    upgradeTick(S.base,dt);
    for(const t of S.towers){
      const T=TYPES[t.type],st=stats(t),R=st.range;t.cd=Math.max(0,t.cd-dt);
      if(t.busy){upgradeTick(t,dt);continue}
      if(t.jam>0){t.jam-=dt;continue}                 // hit by a gunner: jammed for a moment
      if(T.slow){
        if(t.cd>0)continue;let hit=0;
        for(const e of S.enemies)if(e.hp>0&&Math.hypot(e.x-t.x,e.y-t.y)<R){e.slow=st.slow;hurt(e,st.dmg);hit=1}
        if(hit){t.cd=t.cdMax=1/st.rate;t.kick=1;S.fx.push({k:'ring',x:t.x,y:t.y,r0:.3,r1:R,c:T.color,t:0,life:.5})}
        continue;
      }
      let tg=null;for(const e of S.enemies)if(e.hp>0&&Math.hypot(e.x-t.x,e.y-t.y)<R&&(!tg||e.rem<tg.rem))tg=e;
      if(!tg)continue;
      const wa=Math.atan2(tg.y-t.y,tg.x-t.x);let da=((wa-t.ang+Math.PI*3)%(Math.PI*2))-Math.PI;t.ang+=da*Math.min(1,dt*14);
      if(t.cd>0)continue;t.cd=t.cdMax=1/st.rate;t.kick=1;
      if(T.area)S.shells.push({x0:t.x,y0:t.y,x1:tg.x,y1:tg.y,t:0,dur:.35,dmg:st.dmg,area:st.area,c:T.color});
      else if(t.type==='long'){hurt(tg,st.dmg);S.fx.push({k:'line',x1:t.x,y1:t.y,x2:tg.x,y2:tg.y,c:T.color,w:.08,t:0,life:.22});spark(tg.x,tg.y,T.color)}
      else S.bullets.push({x:t.x+Math.cos(t.ang)*.35,y:t.y+Math.sin(t.ang)*.35,tg,dmg:st.dmg,c:T.color,px:t.x,py:t.y});
    }
    for(const s of S.shells){s.t+=dt;if(s.t>=s.dur&&!s.done){s.done=1;
      for(const e of S.enemies)if(e.hp>0&&Math.hypot(e.x-s.x1,e.y-s.y1)<s.area)hurt(e,s.dmg);
      S.fx.push({k:'ring',x:s.x1,y:s.y1,r0:.15,r1:s.area,c:s.c,t:0,life:.35})}}
    S.shells=S.shells.filter(s=>!s.done);
    for(const b of S.bullets){const tx=b.tg.x,ty=b.tg.y,dx=tx-b.x,dy=ty-b.y,d=Math.hypot(dx,dy),step=(b.sp||16)*dt;b.px=b.x;b.py=b.y;
      if(d<=step||d<.12){b.done=1;if(b.jam){if(S.towers.includes(b.tg)){b.tg.jam=Math.max(b.tg.jam||0,b.jam);spark(tx,ty,b.c)}}else if(b.tg.hp>0){hurt(b.tg,b.dmg);spark(tx,ty,b.c)}}else{b.x+=dx/d*step;b.y+=dy/d*step}}
    S.bullets=S.bullets.filter(b=>!b.done);
  }
  for(const e of S.enemies)if(e.hp<=0&&!e.gone&&!e.popped){e.popped=1;const E=ENEMY[e.t];
    S.fx.push({k:'pop',x:e.x,y:e.y,c:E.c,t:0,life:.35});
    for(let i=0;i<6;i++){const a=Math.random()*Math.PI*2,v=1.2+Math.random()*1.6;S.fx.push({k:'shard',x:e.x,y:e.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,rot:a,c:E.c,s:.05+Math.random()*.05*E.size,t:0,life:.45+Math.random()*.25})}
    if(e.t==='boss'){S.parts+=5;S.kills+=4;banner('Boss down','+5 coins');for(let i=0;i<3;i++)S.fx.push({k:'ring',x:e.x,y:e.y,r0:.3,r1:1.5+i*.7,c:E.c,t:-i*.12,life:.7})}
    if(E.split)for(let i=0;i<E.split;i++){const m=spawn('mini',e.max*.28,e.d,.15);if(e.route){m.route=e.route;m.rs=Math.max(0,e.rs-(i?.25:0))}else m.d=Math.min(L(),e.d+(i?.25:0));enemyPos(m)}
    if(S.phase==='play')onKill()}
  S.enemies=S.enemies.filter(e=>e.hp>0);
  for(const t of S.towers)t.kick=Math.max(0,t.kick-dt*7);
}
function spawn(t,hp,d,age=0){const E=ENEMY[t],lv=level();
  const e={t,hp,max:hp,d,route:null,rs:0,rem:d,sp:E.sp*(1+lv*.015),slow:0,x:0,y:0,a:0,age,flash:0,armor:E.armor?E.armor*(.5+lv*.06):0,regen:E.regen||0};
  S.enemies.push(e);enemyPos(e);return e}
function spark(x,y,c){S.fx.push({k:'pop',x,y,c,t:0,life:.18})}

/* ---------- draw ---------- */
function shapePath(s,x,y,r){
  ctx.beginPath();
  if(s==='circle')ctx.arc(x,y,r,0,Math.PI*2);
  else if(s==='square'){const q=r*.88;ctx.roundRect?ctx.roundRect(x-q,y-q,q*2,q*2,r*.22):ctx.rect(x-q,y-q,q*2,q*2)}
  else if(s==='tri'){ctx.moveTo(x,y-r*1.1);ctx.lineTo(x+r*1.05,y+r*.75);ctx.lineTo(x-r*1.05,y+r*.75);ctx.closePath()}
  else{ctx.moveTo(x,y-r*1.15);ctx.lineTo(x+r*1.15,y);ctx.lineTo(x,y+r*1.15);ctx.lineTo(x-r*1.15,y);ctx.closePath()}
}
function drawTower(t){
  const T=TYPES[t.type],age=S.time-t.born,s=age<.3?1-Math.pow(1-age/.3,3)+Math.sin(age/.3*Math.PI)*.15:1;
  const k=t.kick,ca=Math.cos(t.ang),sa=Math.sin(t.ang);
  const r=.3*s*(1+.04*(t.lv-1))*(T.slow?1+.18*k:1);
  const x=t.x-(T.slow?0:ca*k*.06),y=t.y-(T.slow?0:sa*k*.06);   // recoil: body kicks back
  ctx.fillStyle='rgba(58,50,40,.1)';shapePath(T.shape,x,y+.06,r);ctx.fill();
  ctx.fillStyle=T.color;shapePath(T.shape,x,y,r);ctx.fill();
  ctx.fillStyle='#fbfaf7';ctx.beginPath();
  if(!T.slow)ctx.arc(x+ca*r*.42*(1-.35*k),y+sa*r*.42*(1-.35*k),r*.26,0,Math.PI*2);
  else ctx.arc(x,y+r*.15,r*.22,0,Math.PI*2);
  ctx.fill();
  if(k>.55&&!T.slow){ctx.globalAlpha*=k;ctx.fillStyle='#fff6d8';ctx.beginPath();ctx.arc(t.x+ca*(r+.1),t.y+sa*(r+.1),.08*k,0,Math.PI*2);ctx.fill();ctx.globalAlpha/=k}
  if(t.jam>0){ctx.globalAlpha*=.55;ctx.fillStyle='#8a857d';shapePath(T.shape,x,y,r);ctx.fill();ctx.globalAlpha/=.55}
  // upgrade progress ring (only while upgrading)
  if(t.busy){const f=1-t.busy.left/t.busy.dur,R=r+.11;
    ctx.lineCap='round';ctx.lineWidth=.035;
    ctx.strokeStyle='rgba(58,50,40,.1)';ctx.beginPath();ctx.arc(t.x,t.y,R,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle=T.color;ctx.beginPath();ctx.arc(t.x,t.y,R,-Math.PI/2,-Math.PI/2+f*Math.PI*2);ctx.stroke()}
  // level pips
  for(let i=1;i<t.lv;i++){ctx.fillStyle=PAL.ink;ctx.beginPath();ctx.arc(t.x+(i-t.lv/2)*.11,t.y+r+.2,.032,0,Math.PI*2);ctx.fill()}
}
function enemyShape(s){
  ctx.beginPath();
  if(s==='car')ctx.roundRect?ctx.roundRect(-.2,-.13,.4,.26,.08):ctx.rect(-.2,-.13,.4,.26);
  else if(s==='slim')ctx.roundRect?ctx.roundRect(-.25,-.09,.5,.18,.09):ctx.rect(-.25,-.09,.5,.18);
  else if(s==='dot')ctx.arc(0,0,.13,0,Math.PI*2);
  else if(s==='plate')ctx.roundRect?ctx.roundRect(-.21,-.15,.42,.3,.04):ctx.rect(-.21,-.15,.42,.3);
  else if(s==='hex'){for(let i=0;i<6;i++){const a=i*Math.PI/3;ctx.lineTo(Math.cos(a)*.18,Math.sin(a)*.18)}ctx.closePath()}
  else if(s==='boss'){ctx.roundRect?ctx.roundRect(-.22,-.2,.44,.4,.1):ctx.rect(-.22,-.2,.44,.4)}
  else if(s==='gunner'){ctx.arc(0,0,.15,0,Math.PI*2)}
  else if(s==='drill'){ctx.moveTo(.26,0);ctx.lineTo(.06,-.15);ctx.lineTo(-.18,-.15);ctx.quadraticCurveTo(-.24,-.15,-.24,-.09);ctx.lineTo(-.24,.09);ctx.quadraticCurveTo(-.24,.15,-.18,.15);ctx.lineTo(.06,.15);ctx.closePath()}
  else{const a=.07,b=.19;ctx.moveTo(-a,-b);ctx.lineTo(a,-b);ctx.lineTo(a,-a);ctx.lineTo(b,-a);ctx.lineTo(b,a);ctx.lineTo(a,a);ctx.lineTo(a,b);ctx.lineTo(-a,b);ctx.lineTo(-a,a);ctx.lineTo(-b,a);ctx.lineTo(-b,-a);ctx.lineTo(-a,-a);ctx.closePath()}
}
const easeBack=k=>1+2.7*Math.pow(k-1,3)+1.7*Math.pow(k-1,2);
function drawEnemy(e){
  // health = how much of the body is still solid; it erodes from the rear and the body shrinks a little
  const E=ENEMY[e.t],f=clamp(e.hp/e.max,0,1),grow=e.age<.3?easeBack(e.age/.3):1;
  const sc=E.size*grow*(.82+.18*f),wob=e.flash*.12;
  ctx.save();ctx.translate(e.x,e.y);ctx.rotate(e.a+Math.sin(e.age*40)*wob);ctx.scale(sc*(1+wob),sc*(1-wob*.6));
  if(e.t==='mend')ctx.rotate(e.age*1.5);
  ctx.globalAlpha=.22;ctx.fillStyle=E.c;enemyShape(E.shape);ctx.fill();ctx.globalAlpha=1;
  ctx.save();ctx.beginPath();ctx.rect(.3-.6*f,-.4,.6*f+.01,.8);ctx.clip();ctx.fillStyle=E.c;enemyShape(E.shape);ctx.fill();ctx.restore();
  if(e.t==='digger'){ctx.strokeStyle='#fbfaf7';ctx.lineWidth=.03;const o=(e.age*(e.digging?3:.8))%.1;for(let x=-.02+o;x<.2;x+=.1){ctx.beginPath();ctx.moveTo(x,-.1+x*.4);ctx.lineTo(x,.1-x*.4);ctx.stroke()}}
  if(E.armor){ctx.lineWidth=.05;ctx.strokeStyle='#2f3d45';enemyShape(E.shape);ctx.stroke()}
  if(e.flash>0){ctx.globalAlpha=e.flash*.75;ctx.fillStyle='#fff';enemyShape(E.shape);ctx.fill();ctx.globalAlpha=1}
  if(e.slow>0){ctx.lineWidth=.045;ctx.strokeStyle=TYPES.frost.color;enemyShape(E.shape);ctx.stroke()}
  ctx.restore();
  if(e.t==='gunner'&&e.hp>0){const a=e.aim??e.a;ctx.strokeStyle=E.c;ctx.lineWidth=.07;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(e.x,e.y);ctx.lineTo(e.x+Math.cos(a)*.27,e.y+Math.sin(a)*.27);ctx.stroke()}
  if(e.t==='boss'){const r=.62+.05*Math.sin(e.age*4);ctx.lineWidth=.05;ctx.strokeStyle='rgba(140,59,74,.45)';ctx.setLineDash([.14,.1]);
    ctx.beginPath();ctx.arc(e.x,e.y,r,e.age*.8,e.age*.8+Math.PI*2);ctx.stroke();ctx.setLineDash([])}
}
function rr(x,y,w,h,r){ctx.beginPath();ctx.roundRect?ctx.roundRect(x,y,w,h,r):ctx.rect(x,y,w,h)}
function draw(){
  const z=cam.z;
  ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#efe9df';ctx.fillRect(0,0,W,H);
  ctx.setTransform(DPR*z,0,0,DPR*z,DPR*(W/2-cam.x*z),DPR*(H/2-cam.y*z));
  const v0=toWorld(0,0),v1=toWorld(W,H);
  const inView=(x,y,m=1)=>x>v0.x-m&&x<v1.x+m&&y>v0.y-m&&y<v1.y+m;

  // build spots
  if((S.drag&&S.drag.moving)||S.edit){   // zoomed in (or dragging): build spots; red in delete mode
    ctx.fillStyle=S.edit&&S.mode==='del'&&!S.drag?'#e9a093':PAL.dot;
    for(const k of S.elig){const i=k.indexOf(','),x=+k.slice(0,i),y=+k.slice(i+1);if(inView(x,y)){ctx.beginPath();ctx.arc(x,y,.07,0,Math.PI*2);ctx.fill()}}
  }
  // tunnels (shortcuts): dug part solid dirt, planned part dotted
  ctx.lineCap='round';ctx.lineJoin='round';
  for(const sc of S.shortcuts){const pts=sc.pts,n=sc.done?pts.length-1:sc.dug;
    if(n>0){for(const[w,c]of[[.7,'#cdbd9f'],[.52,'#e6dac4']]){ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);
      for(let i=1;i<=n;i++)ctx.lineTo(pts[i].x,pts[i].y);
      if(!sc.done&&sc.prog>0&&pts[n+1])ctx.lineTo(pts[n].x+(pts[n+1].x-pts[n].x)*sc.prog,pts[n].y+(pts[n+1].y-pts[n].y)*sc.prog);
      ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke()}}
    if(!sc.done){ctx.setLineDash([.05,.18]);ctx.lineWidth=.09;ctx.strokeStyle='rgba(154,123,85,'+(.45+.25*Math.sin(S.time*4))+')';
      ctx.beginPath();ctx.moveTo(pts[n].x,pts[n].y);for(let i=n+1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);ctx.stroke();ctx.setLineDash([])}}
  // road
  const p=S.path,n=Math.floor(S.drawLen),f=S.drawLen-n;
  for(const[w,c]of[[.82,PAL.edge],[.64,PAL.road]]){
    ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);for(let i=1;i<=n;i++)ctx.lineTo(p[i].x,p[i].y);
    if(f>0&&p[n+1])ctx.lineTo(p[n].x+(p[n+1].x-p[n].x)*f,p[n].y+(p[n+1].y-p[n].y)*f);
    ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke();
  }
  // spawn
  const sp=posAt(S.drawLen),pulse=.5+.5*Math.sin(S.time*3);
  ctx.beginPath();ctx.arc(sp.x,sp.y,.22+pulse*.06,0,Math.PI*2);ctx.lineWidth=.06;ctx.strokeStyle=PAL.muted;ctx.stroke();
  // range: picked tower, recently placed tower, or drag ghost
  const rangeRing=(x,y,R,c,a=1)=>{ctx.globalAlpha=a;ctx.beginPath();ctx.arc(x,y,R,0,Math.PI*2);ctx.fillStyle=c+'14';ctx.fill();
    ctx.setLineDash([.12,.12]);ctx.lineWidth=.04;ctx.strokeStyle=c+'88';ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1};
  if(S.pick&&S.pick.depot){if(S.base.up.guard)rangeRing(0,0,baseStats().gR,PAL.ink)}
  else if(S.pick)rangeRing(S.pick.x,S.pick.y,stats(S.pick).range,TYPES[S.pick.type].color);
  else if(S.focus&&S.time<S.focus.until){const t=S.focus.t;rangeRing(t.x,t.y,stats(t).range,TYPES[t.type].color,Math.min(1,(S.focus.until-S.time)*2))}
  const D=S.drag&&S.drag.moving?S.drag:null;
  if(D&&D.cell)rangeRing(D.cell.x,D.cell.y,stats(D.from||{type:D.type,lv:1}).range,TYPES[D.type].color);
  // ground → shots & effects → enemies → depot → towers: shots start under their tower and land under their target
  // bullets
  ctx.lineCap='round';
  for(const b of S.bullets){ctx.strokeStyle=b.c;ctx.lineWidth=.07;ctx.beginPath();ctx.moveTo(b.px,b.py);ctx.lineTo(b.x,b.y);ctx.stroke();
    ctx.fillStyle=b.c;ctx.beginPath();ctx.arc(b.x,b.y,.05,0,Math.PI*2);ctx.fill()}
  // shells
  for(const s of S.shells){const k=s.t/s.dur,x=s.x0+(s.x1-s.x0)*k,y=s.y0+(s.y1-s.y0)*k-Math.sin(k*Math.PI)*.6;
    ctx.fillStyle=s.c;ctx.beginPath();ctx.arc(x,y,.09,0,Math.PI*2);ctx.fill()}
  // fx
  for(const f of S.fx){if(f.t<0)continue;const k=f.t/f.life;ctx.globalAlpha=1-k;
    if(f.k==='line'){ctx.beginPath();ctx.moveTo(f.x1,f.y1);ctx.lineTo(f.x2,f.y2);ctx.lineWidth=f.w;ctx.strokeStyle=f.c;ctx.stroke()}
    else if(f.k==='ring'){ctx.beginPath();ctx.arc(f.x,f.y,f.r0+(f.r1-f.r0)*(1-Math.pow(1-k,2)),0,Math.PI*2);ctx.lineWidth=.05;ctx.strokeStyle=f.c;ctx.stroke()}
    else if(f.k==='shard'){ctx.save();ctx.translate(f.x,f.y);ctx.rotate(f.rot);ctx.fillStyle=f.c;ctx.fillRect(-f.s,-f.s*.6,f.s*2,f.s*1.2);ctx.restore()}
    else{ctx.beginPath();ctx.arc(f.x,f.y,.12+k*.35,0,Math.PI*2);ctx.lineWidth=.06*(1-k);ctx.strokeStyle=f.c;ctx.stroke()}
    ctx.globalAlpha=1}
  // enemies
  for(const e of S.enemies)if(inView(e.x,e.y))drawEnemy(e);
  // depot
  if(S.base.up.field){const fR=baseStats().fR;ctx.beginPath();ctx.arc(0,0,fR,0,Math.PI*2);ctx.fillStyle='rgba(74,144,184,.06)';ctx.fill();
    ctx.setLineDash([.12,.12]);ctx.lineDashOffset=-S.time*.3;ctx.lineWidth=.03;ctx.strokeStyle='rgba(74,144,184,.4)';ctx.stroke();ctx.setLineDash([])}
  ctx.save();const dh=S.depotHit;ctx.translate(Math.sin(S.time*60)*.06*dh,0);ctx.scale(1+.08*dh,1+.08*dh);
  const lf=clamp(S.lives/S.maxLives,0,1);
  ctx.fillStyle='#e1dbd2';rr(-.4,-.34,.8,.8,.16);ctx.fill();
  ctx.fillStyle='#cbc6bf';rr(-.4,-.4,.8,.8,.16);ctx.fill();              // worn-away part
  ctx.save();ctx.beginPath();ctx.rect(-.5,.4-.8*lf,1,.8*lf+.1);ctx.clip();
  ctx.fillStyle=PAL.ink;rr(-.4,-.4,.8,.8,.16);ctx.fill();ctx.restore();              // lives: solid from the bottom up
  ctx.fillStyle=dh>.3?'#e05a47':'#fbfaf7';rr(-.12,-.12,.24,.24,.05);ctx.fill();
  if(S.base.busy){const f=1-S.base.busy.left/S.base.busy.dur;ctx.lineCap='round';ctx.lineWidth=.04;ctx.strokeStyle='#fbfaf7';
    ctx.beginPath();ctx.arc(0,0,.25,-Math.PI/2,-Math.PI/2+f*Math.PI*2);ctx.stroke()}
  // upgrade ring: fills with kills toward the next goal
  S.shownGoal+=(clamp((S.kills-S.goalFrom)/(S.goal-S.goalFrom),0,1)-S.shownGoal)*.15;
  const ready=!!S.offer,R=.68+(ready?.04*Math.sin(S.time*6):0);
  ctx.lineCap='round';ctx.lineWidth=.08;
  // border follows the depot's rounded-square contour, starting top-centre and filling clockwise
  const h=.44+(R-.68)*.5,cr=.2,P=8*(h-cr)+2*Math.PI*cr,gf=ready?1:S.shownGoal;
  const contour=()=>{ctx.beginPath();ctx.moveTo(0,-h);ctx.arcTo(h,-h,h,h,cr);ctx.arcTo(h,h,-h,h,cr);ctx.arcTo(-h,h,-h,-h,cr);ctx.arcTo(-h,-h,h,-h,cr);ctx.closePath()};
  ctx.strokeStyle=PAL.edge;contour();ctx.stroke();
  if(gf>0){ctx.strokeStyle=ready?'#5aa469':'#8fc39a';ctx.setLineDash([gf*P,P+1]);contour();ctx.stroke();ctx.setLineDash([])}
  ctx.restore();

  // towers
  for(const t of S.towers){if(!inView(t.x,t.y)||(D&&D.from===t))continue;drawTower(t)}
  if(S.edit&&S.mode==='del')for(const t of S.towers){if(!inView(t.x,t.y))continue;const bx=t.x+.3,by=t.y-.3,q=.06;   // delete mode: red × badge on every tower
    ctx.fillStyle='#e05a47';ctx.beginPath();ctx.arc(bx,by,.14,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#fff';ctx.lineWidth=.035;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(bx-q,by-q);ctx.lineTo(bx+q,by+q);ctx.moveTo(bx+q,by-q);ctx.lineTo(bx-q,by+q);ctx.stroke()}
  if(D){ctx.globalAlpha=D.cell?.85:.4;drawTower({type:D.type,x:D.cell?D.cell.x:D.wx,y:D.cell?D.cell.y:D.wy,lv:D.from?D.from.lv:1,cd:0,kick:0,ang:-Math.PI/2,born:-9});ctx.globalAlpha=1}
  if(S.pick){const p=toScreen(S.pick.x,S.pick.y),el=$('pop'),w=el.offsetWidth/2;
    el.style.left=clamp(p.x,w+8,W-w-8)+'px';el.style.top=Math.max(el.offsetHeight+20,p.y-.45*cam.z)+'px'}
}

/* ---------- ui ---------- */
let lastUi='';
function ui(){
  if(S.lenShown>L())S.lenShown=L(),$('len').textContent=L();$('best').textContent=Math.max(best,L());renderAcctBtn();
  {const canBuy=ORDER.some(t=>S.parts>=TYPES[t].cost),ready=!!S.offer&&S.phase==='play';
   M.coins($('coinBtn'),$('coinN'),S.parts,ready);M.plusBadge($('coinPlus'),canBuy);$('coinBtn').classList.toggle('ready',ready);
   $('coinBtn').setAttribute('aria-label',`${S.parts} coins${ready?', upgrade ready':''}${canBuy?', can buy towers':''}`)}
  if(S.pick)renderPop();
  const tray=$('tray');
  const sig=ORDER.map(t=>S.inv[t]+':'+(S.parts>=TYPES[t].cost)).join();
  if(S.drag){for(const sl of tray.children){const b=sl.querySelector('.tb'),t=b.dataset.t,em=b.querySelector('em');b.classList.toggle('empty',!S.inv[t]);if(em)em.textContent=S.inv[t]}}
  else if(tray._sig!==sig){tray._sig=sig;tray.innerHTML='';
  for(const t of ORDER){const T=TYPES[t],sl=document.createElement('div'),b=document.createElement('button');sl.className='slot';b.dataset.t=t;
    b.className='tb'+(S.inv[t]?'':' empty');b.setAttribute('aria-label',T.name||t);
    b.innerHTML=`<i class="sh ${T.shape}" style="background:${T.color}"></i>`+(S.inv[t]?`<em>${S.inv[t]}</em>`:'');
    b.addEventListener('pointerdown',e=>trayDown(e,t));
    sl.append(b);tray.appendChild(sl)}}
  $('pauseBtn').innerHTML=S.paused?'<svg width="14" height="14" viewBox="0 0 14 14"><path d="M4 2l8 5-8 5z" fill="currentColor"/></svg>'
    :'<svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><rect x="3" y="2" width="3" height="10" rx="1"/><rect x="8" y="2" width="3" height="10" rx="1"/></svg>';
  $('pauseBtn').classList.toggle('on',S.paused);
  $('devBtn').hidden=!devAllowed();if(!devAllowed()&&!$('devBar').hidden)toggleDev();
  M.toggleShow($('modeTog'),S.edit&&S.phase==='play');$('modeBuild').classList.toggle('on',S.mode==='build');$('modeDel').classList.toggle('on',S.mode==='del');M.knobTo($('modeTog').querySelector('.knob'),S.mode==='del');
  const h=$('hint');if(S.edit&&S.mode==='del'){h.textContent='tap a tower to remove it';h.style.opacity=1}
  else if(S.paused){h.textContent='paused · build freely';h.style.opacity=1}
  else if(!S.towers.length&&S.phase==='play'){h.textContent='drag a tower onto the map';h.style.opacity=1}
  else h.style.opacity=0;
}
function buyTower(t){const c=TYPES[t].cost;if(S.phase!=='play'||S.parts<c)return;S.parts-=c;S.inv[t]++;S.owned.add(t);ui()}
/* ---------- dev menu ----------
   Available to profiles with role 'dev' (set in Supabase) and on localhost. A run that used it is not posted. */
const devAllowed=()=>(profile&&profile.role==='dev')||/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
function devSpawn(t){if(!S||S.phase!=='play')return;S.devUsed=true;
  if(t==='swarm')S.queue.push('swarm','swarm','swarm');spawn(t,enemyHp()*ENEMY[t].hp,L());
  if(!S.seen.has(t)){S.seen.add(t);if(ENEMY[t].name)banner('New',ENEMY[t].name)}}
function renderDev(){const bar=$('devBar');bar.innerHTML='<span class="lbl">spawn</span>';
  for(const t of Object.keys(ENEMY)){if(t==='mini')continue;const b=document.createElement('button');
    b.innerHTML=`<i style="background:${ENEMY[t].c}"></i>${t}`;b.onclick=()=>devSpawn(t);bar.appendChild(b)}
  const act=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{if(!S||S.phase!=='play')return;S.devUsed=true;fn();ui()};bar.appendChild(b)};
  bar.insertAdjacentHTML('beforeend','<span class="lbl">game</span>');
  act('+10 coins',()=>S.parts+=10);act('goal',()=>{S.kills=S.goal;onKill()});act('+5 lives',()=>{S.lives+=5;S.maxLives=Math.max(S.maxLives,S.lives)});act('clear',()=>{for(const e of S.enemies)e.hp=0})}
function toggleDev(){const on=$('devBar').hidden;if(on)renderDev();$('devBar').hidden=!on;document.body.classList.toggle('dev',on);$('devBtn').classList.toggle('on',on)}
$('devBtn').onclick=toggleDev;
function togglePause(){if(S.phase!=='play')return;S.paused=!S.paused;ui()}
$('pauseBtn').onclick=togglePause;
/* drag from tray */
const LIFT=56; // ghost sits this far above the finger so it stays visible
function dragUpdate(sx,sy){const D=S.drag,w=toWorld(sx,sy-LIFT);D.wx=w.x;D.wy=w.y;D.cell=null;let bd=.9;
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const x=Math.round(w.x)+dx,y=Math.round(w.y)+dy,d=Math.hypot(x-w.x,y-w.y);
    if(d<bd&&S.elig.has(K(x,y))){bd=d;D.cell={x,y}}}}
function trayDown(e,t){
  if(S.phase==='choose'||S.phase==='over')return;
  e.preventDefault();closePop();if(S.mode==='del')setMode('build');
  try{e.currentTarget.releasePointerCapture(e.pointerId)}catch(_){}
  S.drag={id:e.pointerId,type:t,sx:e.clientX,sy:e.clientY,moving:false,cell:null,el:e.currentTarget};
}
function startTowerDrag(e,t){S.drag={id:e.pointerId,type:t.type,from:t,sx:e.clientX,sy:e.clientY,moving:true,cell:null};
  S.elig.add(K(t.x,t.y));dragUpdate(e.clientX,e.clientY)}
addEventListener('pointermove',e=>{const D=S&&S.drag;if(!D||e.pointerId!==D.id)return;
  if(!D.moving&&Math.hypot(e.clientX-D.sx,e.clientY-D.sy)>8){if(!S.inv[D.type]){S.drag=null;return}D.moving=true}
  if(D.moving)dragUpdate(e.clientX,e.clientY)});
function endDrag(e,cancel){const D=S&&S.drag;if(!D||e.pointerId!==D.id)return;S.drag=null;
  if(D.from){S.elig.delete(K(D.from.x,D.from.y));
    if(!cancel&&D.cell&&(D.cell.x!==D.from.x||D.cell.y!==D.from.y))moveTower(D.from,D.cell.x,D.cell.y);ui();return}
  if(!D.moving){if(!S.inv[D.type]){openOffer();return}if(D.el)M.wiggle(D.el)
    const h=$('hint');h.textContent='drag it onto the map';h.style.opacity=1;clearTimeout(h._t);h._t=setTimeout(ui,1500);return}
  if(!cancel&&D.cell)place(D.cell.x,D.cell.y,D.type);ui()}
addEventListener('pointerup',e=>endDrag(e,false));
addEventListener('pointercancel',e=>endDrag(e,true));
$('again').onclick=newGame;
// Overview (whole map) ⇄ edit (zoomed in, with build/delete toggle), like the map/edit split in city builders
// manual zoom (pinch / wheel) also switches between overview and edit
function syncEdit(){if(!S||S.phase!=='play')return;const e=cam.z>fitTarget().z*1.25;if(e!==S.edit){S.edit=e;if(e)S.mode='build';else closePop();ui()}}
function overview(){if(!S)return;S.edit=false;closePop();fit(false);ui()}
function enterEdit(w){S.edit=true;S.mode='build';const z=clamp(Math.max(cam.z*1.7,fitTarget().z*1.7,60),ZMIN,ZMAX);camAnim={from:{...cam},to:{x:w.x,y:w.y,z},t:0};ui()}
function setMode(m){S.mode=m;closePop();ui()}
$('fit').onclick=overview;$('modeBuild').onclick=()=>setMode('build');$('modeDel').onclick=()=>setMode('del');
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;if(e.key==='Escape'&&Overlay.isOpen('offer')){Overlay.close('offer');ui();return}if(e.key==='p'||e.key==='Escape'){togglePause();return}if(e.key==='u'&&!Overlay.isOpen('offer')){openOffer();return}if(Overlay.isOpen('offer')&&S.offer&&'123'.includes(e.key)){const c=$('cards').children[+e.key-1];if(c)c.click();return}if(e.key===' '||e.key==='Enter'){if(S.phase==='over')newGame()}});

/* ---------- camera & input ---------- */
const toWorld=(sx,sy)=>({x:(sx-W/2)/cam.z+cam.x,y:(sy-H/2)/cam.z+cam.y});
const toScreen=(x,y)=>({x:(x-cam.x)*cam.z+W/2,y:(y-cam.y)*cam.z+H/2});
function fitTarget(minZ=ZMIN){
  let x0=0,x1=0,y0=0,y1=0;for(const p of S.path){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y)}
  const pad=2.5,z=clamp(Math.min(W/(x1-x0+pad*2),(H-200)/(y1-y0+pad*2)),minZ,56);
  return{x:(x0+x1)/2,y:(y0+y1)/2,z}}
function fit(instant,minZ=ZMIN){const to=fitTarget(minZ);
  if(instant){Object.assign(cam,to);camAnim=null}else camAnim={from:{...cam},to,t:0};
}
const ptrs=new Map();let gest=null;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
function startPinch(){const[a,b]=[...ptrs.values()],m=mid(a,b);gest={type:'pinch',d0:dist(a,b)||1,z0:cam.z,w0:toWorld(m.x,m.y)}}
cv.addEventListener('pointerdown',e=>{
  cv.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});camAnim=null;
  if(ptrs.size===1){gest={type:'pan',sx:e.clientX,sy:e.clientY,cx:cam.x,cy:cam.y,moved:false};
    const t=S.phase==='play'&&S.edit&&S.mode==='build'&&towerAt(e.clientX,e.clientY);if(t)gest={type:'tower',t,sx:e.clientX,sy:e.clientY,id:e.pointerId}}
  else if(ptrs.size===2){if(S.drag&&S.drag.from){S.elig.delete(K(S.drag.from.x,S.drag.from.y));S.drag=null}startPinch()}
});
cv.addEventListener('pointermove',e=>{
  if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(!gest)return;
  if(gest.type==='pinch'&&ptrs.size>=2){const[a,b]=[...ptrs.values()],m=mid(a,b);
    cam.z=clamp(gest.z0*dist(a,b)/gest.d0,ZMIN,ZMAX);cam.x=gest.w0.x-(m.x-W/2)/cam.z;cam.y=gest.w0.y-(m.y-H/2)/cam.z}
  else if(gest.type==='tower'){if(!S.drag&&Math.hypot(e.clientX-gest.sx,e.clientY-gest.sy)>8){closePop();startTowerDrag(e,gest.t)}}
  else if(gest.type==='pan'){const dx=e.clientX-gest.sx,dy=e.clientY-gest.sy;
    if(!gest.moved&&Math.hypot(dx,dy)>8)gest.moved=true;
    if(gest.moved){cam.x=gest.cx-dx/cam.z;cam.y=gest.cy-dy/cam.z}}
});
function endPtr(e,cancel){
  if(!ptrs.has(e.pointerId))return;ptrs.delete(e.pointerId);
  if(gest&&gest.type==='pan'&&!gest.moved&&!cancel&&ptrs.size===0)tap(e.clientX,e.clientY);
  if(gest&&gest.type==='tower'&&!S.drag&&!cancel&&ptrs.size===0){if(S.pick===gest.t)closePop();else openPop(gest.t)}
  if(gest&&gest.type==='pinch')syncEdit();
  if(ptrs.size===1){const p=[...ptrs.values()][0];gest={type:'pan',sx:p.x,sy:p.y,cx:cam.x,cy:cam.y,moved:true}}
  else if(ptrs.size===0)gest=null;
}
cv.addEventListener('pointerup',e=>endPtr(e,false));
cv.addEventListener('pointercancel',e=>endPtr(e,true));
cv.addEventListener('wheel',e=>{e.preventDefault();camAnim=null;const w=toWorld(e.clientX,e.clientY);
  cam.z=clamp(cam.z*Math.exp(-e.deltaY*.0015),ZMIN,ZMAX);cam.x=w.x-(e.clientX-W/2)/cam.z;cam.y=w.y-(e.clientY-H/2)/cam.z;syncEdit()},{passive:false});
document.addEventListener('gesturestart',e=>e.preventDefault());
const TAP_PX=24; // finger radius (px)
function tap(sx,sy){
  if(S.phase==='choose'||S.phase==='over')return;
  const w=toWorld(sx,sy);if(S.pick){closePop();return}
  if(!S.edit){if(editable(w,Math.max(1,TAP_PX/cam.z)))enterEdit(w);return}   // overview: tap on the road/build area zooms in there to edit
  if(S.mode!=='del'&&Math.hypot(w.x,w.y)<=Math.max(.6,TAP_PX/cam.z)&&!S.tmap.has(K(Math.round(w.x),Math.round(w.y)))){openPop(S.base);return}
  // nearest tower within a finger-sized radius
  const t=towerAt(sx,sy);
  if(t){
    if(S.mode==='del'){S.pick=t;pickUp();S.fx.push({k:'ring',x:t.x,y:t.y,r0:.4,r1:.1,c:'#e05a47',t:0,life:.3})}
    else openPop(t)}
  else overview();                            // edit: a tap that isn't on a tower or the depot zooms back out
}
// editable = a build spot, tower, road cell or the depot within r cells of w
function editable(w,r){const R=Math.ceil(r);
  for(let dx=-R;dx<=R;dx++)for(let dy=-R;dy<=R;dy++){const x=Math.round(w.x)+dx,y=Math.round(w.y)+dy,k=K(x,y);
    if(Math.hypot(x-w.x,y-w.y)<=r&&(S.elig.has(k)||S.tmap.has(k)||S.pathSet.has(k)))return true}
  return false}
function towerAt(sx,sy){const w=toWorld(sx,sy),r=Math.max(.5,TAP_PX/cam.z);let hit=null,bd=r;
  for(const t of S.towers){const d=Math.hypot(t.x-w.x,t.y-w.y);if(d<=bd){bd=d;hit=t}}return hit}

/* ---------- loop ---------- */
let last=performance.now();
function loop(ts){const dt=clamp((ts-last)/1000,0,.05);last=ts;update(dt);draw();requestAnimationFrame(loop)}
/* ---------- online (Supabase) ---------- */
const SB_URL='https://frlbhtyapcqzmfqdrumu.supabase.co';
const OTP_CODE=false; // true once the magic-link email template includes {{ .Token }} (needs custom SMTP on the free tier)
const SB_KEY='sb_publishable_2L4RBlsSfe4kMGsZfzOPrA_z5BpZL6A'; // publishable / anon key (safe to ship; access is enforced by RLS)
let sb=null,user=null,profile=null;
const esc=t=>String(t).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
function msg(t){$('msg').textContent=t||''}
function initOnline(){
  if(!SB_KEY)return;
  try{sb=createClient(SB_URL,SB_KEY)}catch(e){return}   // e.g. storage blocked in a sandboxed preview: play offline
  $('acctBtn').hidden=false;
  sb.auth.onAuthStateChange((ev,session)=>{
    const u=session?session.user:null;
    if((u&&u.id)!==(user&&user.id)){user=u;setTimeout(onUser,0)} // defer: no awaits inside the callback
  });
}
async function onUser(){
  profile=null;renderAcct();renderAcctBtn();
  if(!user)return;
  let{data}=await sb.from('profiles').select('display_name,best_road,role').eq('id',user.id).maybeSingle();
  if(!data){await sb.from('profiles').insert({id:user.id});({data}=await sb.from('profiles').select('display_name,best_road,role').eq('id',user.id).maybeSingle())}
  profile=data;
  if(profile){best=Math.max(best,profile.best_road);store.setItem('roadBest',best)}
  const p=store.getItem('pendingRun');
  if(p){store.removeItem('pendingRun');const r=JSON.parse(p);await submitRun(r.road,r.wave)}
  renderAcct();if(S)ui();
  if(Overlay.isOpen('over'))showBoard();
}
async function submitRun(road,wave){
  if(!sb)return;
  if(!user){store.setItem('pendingRun',JSON.stringify({road,wave}));return}
  const{error}=await sb.from('runs').insert({road,wave});
  if(!error&&profile)profile.best_road=Math.max(profile.best_road,road);
}
async function showBoard(){
  const lb=$('lb');$('postBtn').hidden=!sb||!!user;
  if(!sb){lb.hidden=true;return}
  const{data,error}=await sb.from('profiles').select('id,display_name,best_road').gt('best_road',0).order('best_road',{ascending:false}).limit(8);
  if(error||!data){lb.hidden=true;return}
  let html=data.map((r,i)=>`<li class="${user&&r.id===user.id?'me':''}"><span class="r">${i+1}</span><span class="n">${esc(r.display_name)}</span><span class="v">${r.best_road}</span></li>`).join('');
  if(user&&profile&&profile.best_road>0&&!data.some(r=>r.id===user.id)){
    const{count}=await sb.from('profiles').select('id',{count:'exact',head:true}).gt('best_road',profile.best_road);
    html+=`<li class="me"><span class="r">${(count||0)+1}</span><span class="n">${esc(profile.display_name)}</span><span class="v">${profile.best_road}</span></li>`;
  }
  lb.innerHTML=html;lb.hidden=!html;
}
function renderAcctBtn(){
  const b=$('acctBtn');if(!sb)return;
  if(user&&profile){b.classList.add('on');b.textContent=(profile.display_name||'?').trim().charAt(0).toUpperCase()}
  else if(!b.querySelector('svg')){b.classList.remove('on');b.innerHTML=acctIcon}
}
const acctIcon=$('acctBtn').innerHTML;
function renderAcct(){
  $('aOut').hidden=!!user;$('aIn').hidden=!user;
  if(user&&profile){$('nameIn').value=profile.display_name;$('aStats').textContent='best road '+profile.best_road}
}
function openAcct(){msg('');renderAcct();Overlay.open('acct')}
$('acctBtn').onclick=openAcct;$('postBtn').onclick=openAcct;
$('closeBtn').onclick=()=>{Overlay.close('acct')};
$('sendBtn').onclick=async()=>{
  const email=$('email').value.trim();if(!/^\S+@\S+\.\S+$/.test(email))return msg('Enter a valid email');
  msg('Sending…');
  const{error}=await sb.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname}});
  if(error)return msg(error.message);
  $('aEmail').hidden=true;$('aCode').hidden=false;$('code').hidden=$('verifyBtn').hidden=!OTP_CODE;
  msg(OTP_CODE?'Check your inbox — tap the link or enter the code':'Check your inbox and tap the link');
};
$('verifyBtn').onclick=async()=>{
  msg('Checking…');
  const{error}=await sb.auth.verifyOtp({email:$('email').value.trim(),token:$('code').value.trim(),type:'email'});
  if(error)return msg(error.message);
  msg('');$('aEmail').hidden=false;$('aCode').hidden=true;$('code').value='';
};
$('backBtn').onclick=()=>{$('aEmail').hidden=false;$('aCode').hidden=true;msg('')};
$('outBtn').onclick=async()=>{await sb.auth.signOut();msg('')};
async function saveName(){
  if(!user||!profile)return;const n=$('nameIn').value.trim().slice(0,24);if(!n||n===profile.display_name)return;
  const{error}=await sb.from('profiles').update({display_name:n}).eq('id',user.id);
  if(error)return msg(error.message);profile.display_name=n;msg('Saved');renderAcctBtn();if(Overlay.isOpen('over'))showBoard();
}
$('nameIn').addEventListener('change',saveName);
$('nameIn').addEventListener('keydown',e=>{if(e.key==='Enter')e.target.blur()});

newGame();requestAnimationFrame(loop);
initOnline();

// console / test handle (dev only): window.game.S, window.game.spawn(...), …
if(import.meta.env.DEV)window.game={get S(){return S},get cam(){return cam},spawn,place,goalReached,enemyHp,update,openOffer,enterEdit,overview,setMode,upgrade,buyTower,toScreen,planDig,threatMap,gameOver,newGame,Overlay};
