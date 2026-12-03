/* Micromorts — hugo0.com/micromorts
 * A Size-of-Life-style walk up the scale of risk. Each Delft figurine's size grows with its micromorts
 * (height ∝ µmort^ALPHA) and the camera zooms continuously. → shatters the figurine you leave (Voronoi
 * fracture from its red detail, 2D physics, synthesized porcelain); the die rolls the real odds.
 * Every item has its own URL (/micromorts/<id>) with its own share card, so links preview well.
 * Data: /micromorts/hero.json (stage), /micromorts/details.json (how-we-know panel), api/v1 (explorer).
 */
(() => {
'use strict';
const BASE_URL = '';  // mirror: relative paths, items addressed as #<id>
const PATHS = BASE_URL.startsWith('/');   // on hugo0.com items live at /micromorts/<id>; a relative preview copy uses #<id>
const ALPHA = 0.28;                       // figurine height ∝ micromorts^ALPHA (≈100× from the Tube to roulette)
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmtN = n => n.toLocaleString('en');
function fmt(v){ if(v===0)return'0'; if(v>=1e5)return Math.round(v/1e3).toLocaleString('en')+'k'; if(v>=1e4)return(v/1e3).toFixed(1).replace(/\.0$/,'')+'k';
  if(v>=100)return Math.round(v).toLocaleString('en'); if(v>=1)return(+v.toPrecision(3)).toString(); return(+v.toPrecision(2)).toString(); }
const fmtMu = v => v>=1e5 ? Math.round(v).toLocaleString('en') : fmt(v);
const oneIn = n => !n ? '' : n<100 ? (+n.toPrecision(2)).toString() : n<1e6 ? Math.round(+n.toPrecision(3)).toLocaleString('en') : (+(n/1e6).toPrecision(3))+' million';
function days(d){ if(d==null)return''; if(d<1/24)return Math.max(1,Math.round(d*24*60))+' minutes'; if(d<1)return(+(d*24).toPrecision(2))+' hours';
  if(d<365)return(+d.toPrecision(2))+(d<1.5?' day':' days'); return(+(d/365).toPrecision(2))+' years'; }
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ================================================================= sound: a small synth with a room (one shared noise buffer; few nodes)
let AC=null, OUT=null, REV=null, NOISE=null;
let MUTED=false; try{ MUTED=localStorage.getItem('mm-mute')==='1'; }catch(e){}
function ac(){ if(MUTED) return null;
  if(!AC){ try{
    AC=new (window.AudioContext||window.webkitAudioContext)();
    const comp=AC.createDynamicsCompressor(); comp.threshold.value=-16; comp.knee.value=12; comp.ratio.value=5; comp.attack.value=.002; comp.release.value=.18; comp.connect(AC.destination);
    OUT=AC.createGain(); OUT.gain.value=.85; OUT.connect(comp);
    REV=AC.createConvolver(); const wet=AC.createGain(); wet.gain.value=.2; REV.connect(wet).connect(comp);
    setTimeout(()=>{ const len=Math.floor(AC.sampleRate*.9), ir=AC.createBuffer(2,len,AC.sampleRate);
      for(let ch=0;ch<2;ch++){ const d=ir.getChannelData(ch); let e=1; const k3=Math.pow(.0001,1/len); for(let k=0;k<len;k++){ d[k]=(Math.random()*2-1)*e*Math.min(1,k/(AC.sampleRate*.005)); e*=k3; } }
      REV.buffer=ir; },30);
    NOISE=AC.createBuffer(1,AC.sampleRate,AC.sampleRate); const nd=NOISE.getChannelData(0); for(let k=0;k<nd.length;k++) nd[k]=Math.random()*2-1;
  }catch(e){ AC=null; } }
  if(AC&&AC.state==='suspended') AC.resume(); return AC; }
const panners={};
function bus(pan=0,send=1){ const key=Math.round(clamp(pan,-.9,.9)*4)+'|'+(send>.6?1:send>.2?.4:0);   // reuse a handful of panned buses
  if(panners[key]) return panners[key]; const g=AC.createGain(); let n=g;
  if(AC.createStereoPanner){ const p=AC.createStereoPanner(); p.pan.value=Math.round(clamp(pan,-.9,.9)*4)/4; g.connect(p); n=p; }
  n.connect(OUT); const sv=send>.6?1:send>.2?.4:0; if(sv){ const s=AC.createGain(); s.gain.value=sv; n.connect(s).connect(REV); } return panners[key]=g; }
// ?debug keeps a log of every sound (used to give the share videos their exact soundtrack)
const SNDLOG=/[?&]debug\b/.test(location.search)?[]:null;
function tone(f,dur,gain,{when=0,pan=0,type='sine',glide=1,send=1}={}){ if(SNDLOG&&!MUTED) SNDLOG.push(['t',performance.now()/1000+when,f,dur,gain,pan,type,glide,send]); if(!ac())return; const t=AC.currentTime+when, o=AC.createOscillator(), g=AC.createGain();
  o.type=type; o.frequency.setValueAtTime(f,t); if(glide!==1) o.frequency.exponentialRampToValueAtTime(f*glide,t+dur);
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(gain,t+.0015); g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g).connect(bus(pan,send)); o.start(t); o.stop(t+dur+.03); }
function burst(dur,gain,{lo=800,hi=9000,when=0,pan=0,send=1}={}){ if(SNDLOG&&!MUTED) SNDLOG.push(['b',performance.now()/1000+when,dur,gain,lo,hi,pan,send]); if(!ac())return; const t=AC.currentTime+when;
  const s=AC.createBufferSource(); s.buffer=NOISE; const h=AC.createBiquadFilter(); h.type='highpass'; h.frequency.value=lo; const l=AC.createBiquadFilter(); l.type='lowpass'; l.frequency.value=hi;
  const g=AC.createGain(); g.gain.setValueAtTime(gain,t); g.gain.exponentialRampToValueAtTime(.0005,t+dur);
  s.connect(h).connect(l).connect(g).connect(bus(pan,send)); s.start(t,Math.random()*.7,dur+.02); }
// porcelain rings with inharmonic partials (free plate/shell modes ≈ 1 : 2.76 : 5.40 : 8.93)
const PARTIALS=[[1,1,1],[2.76,.55,.62],[5.40,.3,.4],[8.93,.16,.28]];
function ring(f,gain,dec,{when=0,pan=0,n=4}={}){ for(let k=0;k<n;k++){ const [m,a,dk]=PARTIALS[k]; tone(f*m*(1+(Math.random()-.5)*.006),dec*dk,gain*a,{when,pan}); } }
function sBreak(pan=0){ if(!ac())return;
  burst(.014,.9,{lo:2400,hi:12000,pan});                                   // the snap
  burst(.22,.42,{lo:1100,hi:6500,pan,when:.004});                          // the crack running through
  tone(150,.11,.22,{glide:.45,pan,send:.3});                               // a soft thud in the body
  ring(1700+Math.random()*700,.06,.75,{pan});
  for(let k=0;k<4;k++) ring(2600+Math.random()*4200,.024,.22+Math.random()*.25,{when:.01+Math.random()*.09,pan:pan+(Math.random()-.5)*.6,n:2}); }
let lastClink=0;
let sClink=function(size,v,pan){ const now=performance.now(); if(now-lastClink<38)return; lastClink=now;
  const f=1900+3800*(1-clamp(size/160,0,1))+Math.random()*500, g=Math.min(.07,.014+v/10000);
  ring(f,g,.09+.14*Math.random(),{pan,n:2}); burst(.01,Math.min(.1,v/7000),{lo:3000,hi:11000,pan,send:.4}); };
function sGold(q=1){ if(!ac())return; [[1,1,1],[2.0,.45,.6],[3.01,.25,.4]].forEach(([m,a,d])=>{ tone(1568*m,.95*d,.045*q*a); tone(1568*m+2.2,.95*d,.03*q*a,{pan:.3}); }); }
function sClack(k){ tone(k?2700:2200,.06,.04,{send:.5}); burst(.018,.07,{lo:1500,hi:6000,send:.4}); }
function sRestore(){ [0,.07,.14].forEach((w,k)=>tone(1318*Math.pow(1.335,k),.5,.03,{when:w})); }

// ================================================================= stage geometry: true-scale zoom camera
const cv=$('cv'), ctx=cv.getContext('2d');
let W=0, H=0, DPR=1, FLOOR=0, cards=[], i=0, cam=0, HERO=null;
const cnv=(w,h)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; };
const hasObj = c => c.type==='item' || c.type==='tutorial';
function layout(){ const r=$('stage').getBoundingClientRect(); DPR=Math.min(2,devicePixelRatio||1); W=r.width; H=r.height;
  cv.width=W*DPR; cv.height=H*DPR; const phone=W<640; FLOOR=H*(phone?.68:.72);
  const FH=phone?.38:.42, FW=phone?.8:.46;
  $('roll1k').textContent=phone?'1k rolls':'1,000 rolls'; $('roll1m').textContent=phone?'1M rolls':'1,000,000 rolls';
  const first=cards.find(c=>c.type==='item');
  cards.forEach(c=>{ if(hasObj(c)){ const s=c.type==='tutorial'&&first ? (first.mu>0?first.mu:(first.hi||1e-3)) : (c.mu>0?c.mu:(c.hi||1e-3));   // the tutorial shares the first item's scale
    c.hW=Math.pow(Math.max(s,1e-3),ALPHA); c.wW=c.hW*(c.w/c.h); c.F=Math.min(FH*H/c.hW, FW*W/c.wW, Math.max(.12*H,FLOOR-headBottom(c)-16)/c.hW); } });
  cards.forEach((c,j)=>{ if(!hasObj(c)){ const p=cards.slice(0,j).reverse().find(hasObj)||cards.slice(j).find(hasObj); c.hW=p.hW; c.wW=0; c.F=p.F; } });
  let x=0; cards.forEach((c,j)=>{ if(j===0){ c.x=0; return; } const p=cards[j-1];
    if(!hasObj(c)||!hasObj(p)) x += p.wW/2 + .34*W/(hasObj(c)?c.F:p.F) + c.wW/2;     // empty the frame around text cards
    else x += p.wW/2 + .55*Math.max(p.hW,c.hW) + c.wW/2;
    c.x=x; });
  const end=cards[cards.length-1], objs=cards.filter(hasObj).filter(c=>c.type==='item');
  // the finale packs every figurine shoulder to shoulder (c.px); the walk morphs into this lineup as the camera pulls back
  if(end&&end.type==='end'&&objs.length){ let px=0; objs.forEach(c=>{ c.px=px+c.wW/2; px+=c.wW+.04*c.hW; }); const hMax=Math.max(...objs.map(c=>c.hW));
    const fitH=(FLOOR-headBottom(end)-24)/hMax, fitW=W*(phone?.96:.9)/px; end.xl=end.xr=null;
    if(fitW>=fitH*.55){ end.x=px/2; end.F=Math.min(fitW,fitH); }
    else { end.F=fitH*.42; end.xl=W*.47/end.F; end.xr=px-W*.47/end.F; end.x=end.xl; } }   // too wide for the screen: pan along it instead
  cards.forEach(c=>{ if(c.o&&c.o.IW) c.o.kc=c.F*c.hW/c.o.IH; }); }
// the head text differs per card; measure it once per layout in an invisible copy
let probe=null;
function headBottom(c){ const hd=$('head'); if(!probe){ probe=hd.cloneNode(true); probe.removeAttribute('id'); probe.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id')); probe.setAttribute('aria-hidden','true'); probe.style.visibility='hidden'; hd.parentNode.appendChild(probe); }
  const h1=probe.querySelector('h1'), p=probe.querySelector('p'); let best=0;
  const texts = c.type==='tutorial' ? [0,1].map(k=>{ const s=tut; tut=k; const r=headText(c); tut=s; return r; }) : [headText(c)];
  for(const [t,d] of texts){ h1.textContent=t; p.textContent=d; p.style.display=d?'':'none'; best=Math.max(best,probe.offsetTop+probe.offsetHeight); }
  return best+(c.type==='end'?64:0); }
addEventListener('resize',layout);
let endAt=0;
function camera(){ const j0=clamp(Math.floor(cam),0,cards.length-1), j1=Math.min(j0+1,cards.length-1), t=cam-j0, a=cards[j0], b=cards[j1];
  const ex=c=>c.type==='end'&&c.xr!=null ? c.xl+(c.xr-c.xl)*(1-Math.pow(1-clamp((performance.now()-endAt-1400)/7500,0,1),3)) : c.x;   // ease-out pan, after the zoom settles
  return {F:Math.exp(Math.log(a.F)*(1-t)+Math.log(b.F)*t), X:ex(a)*(1-t)+ex(b)*t}; }

// ================================================================= figurines: load, prep, fracture (precomputed in idle time, at screen resolution)
const rng=s=>()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; };
const PHONE=()=>W<640||matchMedia('(pointer:coarse)').matches;
// idle slices: requestIdleCallback where it exists (not Safari), else short timer slices with an 8 ms budget
const idle=cb=>(window.requestIdleCallback?requestIdleCallback(cb,{timeout:1200}):setTimeout(()=>{ const t0=performance.now(); cb({timeRemaining:()=>Math.max(0,8-(performance.now()-t0))}); },50));
function clip(poly,a,b,c){ const out=[]; for(let k=0;k<poly.length;k++){ const p=poly[k], q=poly[(k+1)%poly.length], dp=a*p[0]+b*p[1]-c, dq=a*q[0]+b*q[1]-c;
  if(dp<=0) out.push(p); if((dp<0)!==(dq<0)&&dp!==dq){ const t=dp/(dp-dq); out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]); } } return out; }
function ensure(j){ const c=cards[j]; if(!c||!hasObj(c))return; const o=c.o||(c.o={card:c,broken:false}); if(o.loading)return; o.loading=true;
  const img=new Image(); img.decoding='async';
  img.onload=()=>{ (img.decode?img.decode():Promise.resolve()).catch(()=>{}).then(()=>{ o.img=img; prep(o); o.shown=performance.now(); queueFracture(); rstatus(); }); };
  img.src=BASE_URL+'img/'+c.img+(c.iv?'?v='+c.iv:''); }
const PANO=()=>cam>cards.length-2, PT=()=>clamp(cam-(cards.length-2),0,1);
function preload(){ for(let d=-6; d<=3; d++) ensure(i+d); if(i>=cards.length-3) cards.forEach((c,j)=>ensure(j)); queueFracture(); }
// only the figurine on stage and the next one are fractured ahead of time, one per idle slot
// the work is a generator that yields after every shard, so no slice ever blocks a frame, and nothing runs while shards fly
let fracturing=false;
const busy=()=>cards.some(c=>c.o&&c.o.broken&&c.o.F&&!c.o.baked);
function queueFracture(){ if(fracturing)return; const want=[i,i+1].map(j=>cards[j]&&cards[j].o).find(o=>o&&o.IW&&!o.F); if(!want)return;
  fracturing=true;
  const slice=dl=>{ if(want.F){ fracturing=false; queueFracture(); return; }
    if(busy()){ setTimeout(()=>idle(slice),250); return; }
    const g=want.gen||(want.gen=fractureSteps(want));
    while(dl.timeRemaining()>3){ if(g.next().done){ want.gen=null; break; } }
    idle(slice); };
  idle(slice); }
function fracture(o,quick){ if(quick){ o.gen=null; const g=fractureSteps(o,true); while(!g.next().done){} return; } const g=o.gen||fractureSteps(o); while(!g.next().done){} o.gen=null; }
function prep(o){ const img=o.img, IW=o.IW=img.naturalWidth, IH=o.IH=img.naturalHeight;
  // soft shadow and out-of-focus copy from tiny downscales: a free blur, no canvas filters
  const sw=Math.max(8,IW/8|0), sh=Math.max(8,IH/8|0), s=cnv(sw,sh), sg=s.getContext('2d'); sg.drawImage(img,0,0,sw,sh); sg.globalCompositeOperation='source-in'; sg.fillStyle='#000'; sg.fillRect(0,0,sw,sh); o.shadow=s;
  const bw=Math.max(8,IW/5|0), bh=Math.max(8,IH/5|0), b=cnv(bw,bh); b.getContext('2d').drawImage(img,0,0,bw,bh); o.blur=b;
  o.kc=o.card.F*o.card.hW/IH;
  // working resolution: what the screen can show, not the 900px source
  o.fs=Math.min(1,(PHONE()?600:1000)/Math.max(IW,IH));   // desktop draws from the full 900px source
  const dw=Math.round(IW*o.fs), dh=Math.round(IH*o.fs), d=cnv(dw,dh); d.getContext('2d').drawImage(img,0,0,dw,dh); o.img=d; }
function* fractureSteps(o,quick){ const img=o.img, fs=quick?Math.min(o.fs,(PHONE()?320:480)/Math.max(o.IW,o.IH)):o.fs, IW=Math.round(o.IW*fs), IH=Math.round(o.IH*fs), imp=o.card.impact||[.5,.45];
  const base=cnv(IW,IH), bgc=base.getContext('2d',{willReadFrequently:true}); bgc.drawImage(img,0,0,IW,IH);
  const A=bgc.getImageData(0,0,IW,IH).data, alpha=(x,y)=>{ x|=0; y|=0; return (x<0||y<0||x>=IW||y>=IH)?0:A[(y*IW+x)*4+3]; };
  const I=[imp[0]*IW,imp[1]*IH], diag=Math.hypot(IW,IH), r=rng(1234+o.card.id.length*977), phone=PHONE();
  const pts=[[I[0]+(r()-.5)*6*fs,I[1]+(r()-.5)*6*fs]], rays=quick?6:(phone?8:10)+(r()*4|0);
  for(let k=0;k<rays;k++){ const th=k/rays*Math.PI*2+r()*.45; let d=diag*(.025+r()*.02); while(d<diag){ const j=(r()-.5)*.5; pts.push([I[0]+Math.cos(th+j*.35)*d,I[1]+Math.sin(th+j*.35)*d]); d*=(phone?1.5:1.38)+r()*.4; } }
  const target=quick?14:phone?rays*5+10:rays*7+18; let n0=0; while(pts.length<target&&n0<8000){ n0++; const x=r()*IW, y=r()*IH; if(alpha(x,y)>140) pts.push([x,y]); }
  const seeds=pts.filter(p=>p[0]>-2&&p[0]<IW+2&&p[1]>-2&&p[1]<IH+2), rect=[[0,0],[IW,0],[IW,IH],[0,IH]], shards=[];
  yield;
  for(let si=0;si<seeds.length;si++){ const s=seeds[si]; yield; let p=rect;
    for(let j=0;j<seeds.length&&p.length;j++){ if(j===si)continue; const q=seeds[j], a=q[0]-s[0], b=q[1]-s[1], c=(q[0]*q[0]+q[1]*q[1]-s[0]*s[0]-s[1]*s[1])/2; p=clip(p,a,b,c); }
    if(p.length<3)continue; let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; p.forEach(q=>{ x0=Math.min(x0,q[0]); y0=Math.min(y0,q[1]); x1=Math.max(x1,q[0]); y1=Math.max(y1,q[1]); });
    x0=Math.floor(x0)-2; y0=Math.floor(y0)-2; x1=Math.ceil(x1)+2; y1=Math.ceil(y1)+2; const sw=x1-x0, shh=y1-y0; if(sw<3||shh<3)continue;
    const sp=cnv(sw,shh), g=sp.getContext('2d'); g.save(); g.beginPath(); p.forEach((q,k)=>k?g.lineTo(q[0]-x0,q[1]-y0):g.moveTo(q[0]-x0,q[1]-y0)); g.closePath(); g.clip(); g.drawImage(base,-x0,-y0); g.restore();
    const E=p.map((q,k)=>{ const nq=p[(k+1)%p.length]; return [q[0],q[1],nq[0]-q[0],nq[1]-q[1]]; }), sgn=Math.sign(E.reduce((a,e)=>a+e[2]*(e[1]+e[3]+e[1]),0)*-1)||1;
    const solid=(x,y)=>{ const gx=x+x0, gy=y+y0; if(alpha(gx,gy)<=60)return false; for(const e of E){ if(sgn*(e[2]*(gy-e[1])-e[3]*(gx-e[0]))<-.5)return false; } return true; };
    let n=0,cx=0,cy=0; for(let y=0;y<shh;y+=2)for(let x=0;x<sw;x+=2) if(solid(x,y)){ n++; cx+=x; cy+=y; }
    if(n<10)continue; cx/=n; cy/=n;
    // the unglazed broken edge, painted straight onto the shard: one sprite to draw, not two
    g.save(); g.globalCompositeOperation='source-atop'; g.lineJoin='round';
    p.forEach((q,k)=>{ const nq=p[(k+1)%p.length], mx=(q[0]+nq[0])/2, my=(q[1]+nq[1])/2; if(mx<1||my<1||mx>IW-1||my>IH-1)return;
      g.strokeStyle='rgba(120,105,85,.55)'; g.lineWidth=Math.max(2,5*fs); g.beginPath(); g.moveTo(q[0]-x0,q[1]-y0); g.lineTo(nq[0]-x0,nq[1]-y0); g.stroke();
      g.strokeStyle='#f7f1e6'; g.lineWidth=Math.max(1.2,3*fs); g.beginPath(); g.moveTo(q[0]-x0,q[1]-y0); g.lineTo(nq[0]-x0,nq[1]-y0); g.stroke(); }); g.restore();
    const body=cnv(sw,shh), bd=body.getContext('2d'); bd.drawImage(sp,0,0); bd.globalCompositeOperation='source-in'; bd.fillStyle='#cbbd9f'; bd.fillRect(0,0,sw,shh);
    const hull=[]; for(let k=0;k<16;k++){ const th=k/16*Math.PI*2, dx=Math.cos(th), dy=Math.sin(th); let best=0;
      for(let t=0;t<Math.max(sw,shh);t+=1.5){ const x=cx+dx*t, y=cy+dy*t; if(x<0||y<0||x>=sw||y>=shh)break; if(solid(x,y)) best=t; } hull.push([dx*best/fs,dy*best/fs]); }
    // positions in source pixels (what the physics and layout use); sprites stay at working resolution
    shards.push({fs,sp,body,cx:cx/fs,cy:cy/fs,dw:sw/fs,dh:shh/fs,hull,rad:Math.max(...hull.map(h=>Math.hypot(h[0],h[1]))),home:[(x0+cx)/fs,(y0+cy)/fs],dI:Math.hypot(x0+cx-I[0],y0+cy-I[1])/diag}); }
  o.F={I:[I[0]/fs,I[1]/fs],shards}; }

// ================================================================= shatter + physics (object-local pixels; gravity scaled per object)
function settle(o){ const keep=sClink; sClink=()=>{}; for(let k=0;k<300&&!o.baked;k++) step(o,1/60); sClink=keep; if(!o.baked){ o.dust=[]; bake(o); } }
function shatter(o){ if(!o||o.broken||!o.IW)return;
  for(const c of cards){ const p=c.o; if(p&&p!==o&&p.broken&&p.F&&!p.baked) settle(p); }
  if(!o.F){ if(o.gen&&o.genDone>.7) fracture(o); else fracture(o,true); }     // skipping fast: a cheap, coarse break instead of a stall
  o.broken=true; o.baked=null; const r=Math.random, F=o.F, I=F.I, kc=o.kc;
  F.shards.forEach(s=>{ s.x=s.home[0]; s.y=s.home[1]; s.a=0; s.rest=false; s.z=(r()*1.1-.3)*H*.045/kc;
    const dx=s.x-I[0], dy=s.y-I[1], d=Math.hypot(dx,dy)||1, near=Math.max(0,1-s.dI*2.2), sp=(60+380*near)*(.6+.8*r())/kc;
    s.vx=dx/d*sp+(r()-.5)*60/kc; s.vy=dy/d*sp*.6-(80+260*near)*r()/kc; s.va=(r()-.5)*(3+10*near)*(60/(30+s.rad*kc*.4)); });
  o.dust=[]; for(let k=0;k<(PHONE()?36:60);k++){ const a=r()*7, v=(60+r()*420)/kc; o.dust.push({x:I[0],y:I[1],vx:Math.cos(a)*v,vy:Math.sin(a)*v-120/kc,l:.6+r()*.9,r:(.6+r()*2.2)/kc,c:r()<.75?'#f7f1e6':'#2f55a8'}); }
  sBreak(o.pan||0); }
function step(o,dt){ if(o.baked)return; const kc=o.kc, g=2600/kc, lim=W*.48/kc; let moving=false;
  o.F.shards.forEach(s=>{ if(s.rest)return; moving=true; s.vy+=g*dt; s.x+=s.vx*dt; s.y+=s.vy*dt; s.a+=s.va*dt;
    const floor=o.IH+s.z, ca=Math.cos(s.a), sa=Math.sin(s.a); let low=-1e9; for(const h of s.hull){ const wy=h[0]*sa+h[1]*ca; if(wy>low) low=wy; }
    if(s.y+low>=floor-.5){ s.y=floor-low; if(s.vy>0){ const v=s.vy*kc; if(v>160) sClink(s.rad*kc,v,(o.pan||0)+((s.x/o.IW)-.5)*.5); s.vy=v>220?-s.vy*.24:0; s.vx*=.7; s.va*=.35; }
      s.vx*=Math.exp(-7*dt); s.va*=Math.exp(-10*dt); if(s.vy===0&&Math.abs(s.vx*kc)<8&&Math.abs(s.va)<.15){ s.rest=true; s.vx=s.va=0; } }
    const cx=o.IW/2; if(s.x<cx-lim){ s.x=cx-lim; s.vx=Math.abs(s.vx)*.4; } if(s.x>cx+lim){ s.x=cx+lim; s.vx=-Math.abs(s.vx)*.4; } });
  o.dust=o.dust.filter(p=>(p.l-=dt)>0); o.dust.forEach(p=>{ p.vy+=g*.35*dt; p.vx*=.985; p.x+=p.vx*dt; p.y+=p.vy*dt; });
  if(!moving&&!o.dust.length) bake(o); }
// once everything has settled, the wreckage becomes one image: one draw call instead of hundreds
function bake(o){ const sh0=o.F.shards[0]; let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9; o.F.shards.forEach(s=>{ x0=Math.min(x0,s.x-s.rad*1.7); x1=Math.max(x1,s.x+s.rad*1.7); y0=Math.min(y0,s.y-s.rad*1.2); y1=Math.max(y1,o.IH+s.z+s.rad*.5); });
  const fs=(sh0&&sh0.fs)||o.fs, bw=Math.ceil((x1-x0)*fs)+4, bh=Math.ceil((y1-y0)*fs)+4; if(bw<2||bh<2||bw*bh>9e6)return;
  const c=cnv(bw,bh), g=c.getContext('2d'); g.imageSmoothingQuality='high'; g.scale(fs,fs); g.translate(-x0,-y0); drawShards(g,o,1); o.baked={c,x0,y0,w:bw/fs,h:bh/fs}; }
function glint(o,n=10){ if(!o||!o.IW)return; o.sparks=o.sparks||[]; const r=Math.random; for(let k=0;k<n;k++) o.sparks.push({x:o.IW*(.25+r()*.5),y:o.IH*(.05+r()*.5),vx:(r()-.5)*40/o.kc,vy:(-30-r()*60)/o.kc,l:.5+r()*.6,r:(1+r()*2.2)/o.kc}); }
function bank(o){ o.pastRolls=(o.pastRolls||0)+(o.rolls||0); if(o.diedAt!=null) o.pastDeaths=(o.pastDeaths||0)+1; o.rolls=0; o.diedAt=null; }   // a mended figurine starts a fresh count; the end card still sees the old rolls
function restore(o){ if(!o)return; bank(o); o.broken=false; o.baked=null; o.diedAt=null; o.rolls=0; o.dust=[]; o.sparks=[]; o.shown=performance.now(); sRestore(); if(cards[i]&&cards[i].o===o) dieRest(false); }

// ================================================================= draw
const BLOB=(()=>{ const c=cnv(64,64), g=c.getContext('2d'), gr=g.createRadialGradient(32,32,0,32,32,32); gr.addColorStop(0,'rgba(0,0,0,1)'); gr.addColorStop(.55,'rgba(0,0,0,.55)'); gr.addColorStop(1,'rgba(0,0,0,0)'); g.fillStyle=gr; g.fillRect(0,0,64,64); return c; })();
const SPARK=(()=>{ const c=cnv(32,32), g=c.getContext('2d'), gr=g.createRadialGradient(16,16,0,16,16,16); gr.addColorStop(0,'rgba(255,240,170,1)'); gr.addColorStop(.4,'rgba(230,175,50,.8)'); gr.addColorStop(1,'rgba(230,175,50,0)'); g.fillStyle=gr; g.fillRect(0,0,32,32); return c; })();
function drawShards(g,o,al){ const ss=o.F.shards.slice().sort((a,b)=>a.z-b.z), th=3/o.kc;
  for(const s of ss){ const floor=o.IH+s.z, hgt=Math.max(0,floor-(s.y+s.rad*.4)), kk=Math.max(0,1-hgt*o.kc/260); if(kk<=0)continue;
    const rx=s.rad*(1.1+.5*(1-kk)), ry=rx*.22; g.globalAlpha=al*.2*kk; g.drawImage(BLOB,s.x+hgt*.15-rx,floor+2/o.kc-ry,rx*2,ry*2); }
  g.globalAlpha=al;
  for(const s of ss){ g.save(); g.translate(s.x,s.y+th); g.rotate(s.a); g.drawImage(s.body,-s.cx,-s.cy,s.dw,s.dh); g.restore();
    g.save(); g.translate(s.x,s.y); g.rotate(s.a); g.drawImage(s.sp,-s.cx,-s.cy,s.dw,s.dh); g.restore(); } }
function drawObj(c,F,X,mul=1){ const o=c.o; if(!o||!o.IW)return null; const pt=PT(), cx=c.px!=null&&pt>0?c.x+(c.px-c.x)*pt:c.x, sh=c.hW*F, sw=c.wW*F, sx=W/2+(cx-X)*F;
  if(sh<3||sx+sw/2<-60||sx-sw/2>W+60)return null; const k=sh/o.IH; o.pan=clamp((sx/W)*2-1,-.9,.9);
  const blur=0, al=clamp(sh/24,0,1)*clamp((performance.now()-(o.shown||0))/500,0,1)*mul; if(al<=.01)return null;
  ctx.save(); ctx.globalAlpha=al; ctx.translate(sx,FLOOR); ctx.scale(k,k); ctx.translate(-o.IW/2,-o.IH);
  if(!o.broken){
    ctx.save(); ctx.globalAlpha=al*.2; ctx.translate(o.IW/2,o.IH); ctx.transform(1,0,-.85,.2,0,0); ctx.drawImage(o.shadow,-o.IW/2,-o.IH,o.IW,o.IH); ctx.restore();
    ctx.globalAlpha=al*.14; ctx.drawImage(BLOB,o.IW*.08,o.IH-o.IH*.035,o.IW*.84,o.IH*.07);       // contact shadow
    if(blur<1){ ctx.globalAlpha=al*(1-blur); ctx.drawImage(o.img,0,0,o.IW,o.IH); } if(blur>0){ ctx.globalAlpha=al*blur; ctx.drawImage(o.blur,0,0,o.IW,o.IH); }
    if(o.sparks&&o.sparks.length){ ctx.globalCompositeOperation='lighter'; for(const p of o.sparks){ ctx.globalAlpha=al*Math.min(1,p.l*2); const R=p.r*3; ctx.drawImage(SPARK,p.x-R,p.y-R,R*2,R*2); } ctx.globalCompositeOperation='source-over'; }
  } else if(o.baked){ ctx.drawImage(o.baked.c,o.baked.x0,o.baked.y0,o.baked.w,o.baked.h);
  } else {
    drawShards(ctx,o,al);
    ctx.globalAlpha=al; for(const p of o.dust){ ctx.globalAlpha=al*Math.min(1,p.l*1.6); ctx.fillStyle=p.c; ctx.fillRect(p.x-p.r,p.y-p.r,p.r*2,p.r*2); }
  }
  ctx.restore(); return {sx,sw,sh}; }
let last=performance.now(), running=true;
function frame(now){ const dt=Math.min(.033,(now-last)/1000); last=now;
  cam = reduce ? i : cam+(i-cam)*(1-Math.exp(-dt*5.2)); if(Math.abs(i-cam)<.0008) cam=i;
  if(running&&W&&cards.length){ ctx.setTransform(DPR,0,0,DPR,0,0); ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality='high'; ctx.clearRect(0,0,W,H); const {F,X}=camera();
    for(const c of cards){ const o=c.o; if(!o)continue; if(o.broken&&o.F) step(o,dt); if(o.sparks&&o.sparks.length){ o.sparks=o.sparks.filter(p=>(p.l-=dt)>0); for(const p of o.sparks){ p.x+=p.vx*dt; p.y+=p.vy*dt; } } }
    let cur=null; cards.map((c,j)=>[c,j]).filter(([c])=>hasObj(c)&&c.o).sort((a,b)=>Math.abs(b[1]-cam)-Math.abs(a[1]-cam)).forEach(([c,j])=>{ const mul = (c.px==null&&PT()>0 ? 1-PT() : 1) * (j===i ? 1 : intro ? 0 : clamp((now-introEnd)/900,0,1)); const g=drawObj(c,F,X,mul); if(j===i) cur=g; });
    measure(cur); }
  requestAnimationFrame(frame); }
new IntersectionObserver(es=>{ running=es[0].isIntersecting; }).observe($('stage'));
$('stage').addEventListener('scroll',e=>{ e.target.scrollLeft=0; e.target.scrollTop=0; });   // never let focus or find-in-page shift the stage
addEventListener('pointerdown',()=>ac(),{once:true,capture:true});

// ================================================================= the scale label beside the figurine
const M=$('measure');
function measure(g){ const c=cards[i];
  if(!g||Math.abs(cam-i)>.04||!hasObj(c)){ M.classList.remove('on'); return; }
  // vertical beside the figurine when the words fit its height (one column, else two); otherwise a caption under it, like a plinth label
  const L=M.dataset, one=(+L.a + +L.b)*13.2+12, two=Math.max(+L.a,+L.b)*13.2+6;
  const mode = W<640 ? 'plinth' : one<=g.sh ? 'one' : two<=g.sh ? 'two' : 'plinth';
  if(mode==='plinth'&&c.o&&c.o.broken){ M.classList.remove('on'); return; }   // shards land where the caption sits
  M.classList.toggle('two',mode==='two'); M.classList.toggle('plinth',mode==='plinth');
  if(mode==='plinth'){ M.classList.remove('left'); M.style.right=''; M.style.left=g.sx+'px'; M.style.top=(FLOOR+10)+'px'; M.style.height=''; }
  else { const right=g.sx+g.sw/2+22, left=g.sx-g.sw/2-22, useLeft=right+(mode==='two'?56:70)>W-8;
    M.classList.toggle('left',useLeft); M.style.top=(FLOOR-g.sh)+'px'; M.style.height=g.sh+'px';
    if(useLeft){ M.style.left=''; M.style.right=(W-left)+'px'; } else { M.style.right=''; M.style.left=right+'px'; } }
  M.classList.add('on'); }
function mlabel(c){ if(c.type==='tutorial') return '<b>1 micromort</b><span>1 in 1,000,000</span>';
  if(c.mu===0) return `<b>0 deaths</b><span>under ${fmt(c.hi)} micromorts</span>`;
  return `<b>${fmtMu(c.mu)} micromorts</b><span>1 in ${oneIn(c.one_in)}</span>`; }

// ================================================================= the scale ruler at the bottom
const LMIN=-3, LMAX=6, xp=v=>v<=0?0:clamp((Math.log10(v)-LMIN)/(LMAX-LMIN)*100,0,100);
function ruler(){ let h='<div class="ln"></div>'; for(let e=LMIN;e<=LMAX;e++){ const v=10**e, l=xp(v); h+=`<div class="tk" style="left:${l}%"></div>`; if(e%3===0) h+=`<div class="tl" style="left:${l}%">${e<0?'0.001':e===0?'1':e===3?'1k':'1M'}</div>`; }
  $('ruler').innerHTML=h+'<div class="rg" id="rg"></div><div class="mk" id="mk"></div>'; }

// ================================================================= text, kept to a minimum
let tut=0;   // tutorial: 0 = explain + roll, 1 = it broke
// first visit: nothing but the figurine, its two lines and the die; the rest of the page arrives after the first break
let intro=false, introEnd=0;
function endIntro(delay=0){ if(!intro)return; setTimeout(()=>{ intro=false; introEnd=performance.now(); $('stage').classList.remove('intro'); },delay); }
function headText(c){ if(c.type==='tutorial') return tut===0 ? ['One in a million','A micromort is a one-in-a-million chance of dying. Roll the die.'] : ['That was a micromort','That roll was rigged. From here on, every roll uses the real odds of the risk on screen.'];
  if(c.type==='end'){ if(c.text) return c.text; let rolls=0, broke=0; for(const k of cards){ if(k.type!=='item'||!k.o)continue; rolls+=(k.o.rolls||0)+(k.o.pastRolls||0); broke+=(k.o.diedAt!=null?1:0)+(k.o.pastDeaths||0); }
    const times=k=>k===1?'once':k===2?'twice':fmtN(k)+' times';
    const you = !rolls ? '' : rolls===1 ? (broke?'You rolled the dice once, and died. ':'You rolled the dice once, and survived. ') : `You rolled the dice ${times(rolls)} and ${broke?'died '+times(broke):'survived every roll'}. `;
    return c.text=['From zero to a million micromorts', you.trim()]; }
  return [c.title,c.sub||'']; }
const itemURL = c => PATHS ? BASE_URL+c.slug : location.pathname+'#'+c.slug;
const TIDS=[["A day at ninety is about as risky as a BASE jump.","age-90"],["A skydive costs about one ordinary day of being thirty.","skydive"],
  ["A garbage collector's working day is three times a police officer's.","garbage-collector"],["Running a marathon carries about the risk of two skydives.","marathon"],
  ["A shark bite is less deadly than one pull in Russian roulette.","shark"],["A pregnancy in Nigeria today is riskier for the mother than one in America in 1900.","pregnancy-nigeria"],
  ["A two-hour private jet trip, owner flying, carries the risk of about twenty airline flights.","private-jet"],["A newborn's first weeks are as risky, per day, as being eighty.","newborn"],
  ["Nine in ten people struck by lightning survive.","lightning"],
  ["An elevator ride is about a hundred times safer than a commercial flight.","elevator"],["A Brazilian butt lift is about as risky as a soldier's day in the Russia–Ukraine war.","bbl"]];
let tidK=0, tidT=null;
function showTid(){ const b=$('tid'), [t,slug]=TIDS[tidK%TIDS.length]; b.classList.add('fade'); setTimeout(()=>{ b.textContent=t+'\u00a0→'; b.dataset.slug=slug; b.classList.remove('fade'); },400); }
function goTo(slug){ const j=cards.findIndex(c=>c.slug===slug); if(j<0)return; track('tidbit',{item:slug}); i=j; label(); }
$('tid').onclick=()=>goTo($('tid').dataset.slug);
function endUI(on){ $('stage').classList.toggle('end',on); $('endcta').hidden=!on; $('tid').hidden=!on; clearInterval(tidT);
  if(on){ tidK=Math.random()*TIDS.length|0; showTid(); tidT=setInterval(()=>{ tidK++; showTid(); },5200); } }
function shareSheet(text,url,anchor){ track('share',{item:(cards[i]&&cards[i].slug)||cards[i].type});
  if(navigator.share&&matchMedia('(pointer:coarse)').matches){ navigator.share({title:'Micromorts',text,url}).catch(()=>{}); return; }
  document.querySelectorAll('.sharepop').forEach(e=>e.remove());
  const e=encodeURIComponent, pop=document.createElement('div'); pop.className='sharepop';
  pop.innerHTML=`<button data-c>Copy link</button><a target="_blank" rel="noopener" href="https://x.com/intent/post?text=${e(text)}&url=${e(url)}">Post on X</a><a target="_blank" rel="noopener" href="https://wa.me/?text=${e(text+' '+url)}">Send on WhatsApp</a><a href="mailto:?subject=${e('Micromorts')}&body=${e(text+'\n\n'+url)}">Email</a>`;
  document.body.appendChild(pop); const r=anchor.getBoundingClientRect(); pop.style.left=Math.max(8,Math.min(innerWidth-pop.offsetWidth-8,r.left+r.width/2-pop.offsetWidth/2))+'px'; pop.style.top=Math.max(8,r.top-pop.offsetHeight-10)+'px';
  pop.querySelector('[data-c]').onclick=()=>{ (navigator.clipboard?navigator.clipboard.writeText(text+' '+url):Promise.reject()).then(()=>toast('Link copied'),()=>toast(url)); pop.remove(); };
  setTimeout(()=>addEventListener('pointerdown',function f(ev){ if(!pop.contains(ev.target)){ pop.remove(); removeEventListener('pointerdown',f); } }),0); }
$('shareEnd').onclick=ev=>{ const end=cards[cards.length-1], t=(end&&end.text&&end.text[1])||'';
  const text=(t?t.replace(/^You /,'I ').replace(/\.$/,'')+' on the micromort scale. ':'')+'How likely is this to kill you?';
  shareSheet(text,location.origin+'/micromorts',ev.currentTarget); };
document.querySelectorAll('.subform').forEach(f=>f.addEventListener('submit',ev=>{ ev.preventDefault(); const st=f.querySelector('.substat'), em=f.email.value.trim();
  if(!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(em)){ st.textContent='That doesn\'t look like an email address.'; return; }
  const b=f.querySelector('button'); b.disabled=true; st.textContent='Subscribing…';
  fetch('https://buttondown.com/api/emails/embed-subscribe/hugo0',{method:'POST',mode:'no-cors',body:new URLSearchParams({email:em,tag:'micromorts'})})
   .then(()=>{ st.textContent='Almost done: click the link in the email we just sent you (check spam too).'; f.email.value=''; track('subscribe',{where:f.classList.contains('subend')?'finale':'below'}); },()=>{ st.textContent='Could not reach the list. Try again?'; })
   .finally(()=>{ b.disabled=false; }); }));
document.querySelectorAll('a.fx').forEach(a=>a.addEventListener('click',()=>track('follow_x')));
$('subOpen').onclick=()=>{ const f=document.querySelector('.subend'), o=f.hidden; f.hidden=!o; $('subOpen').setAttribute('aria-expanded',o); if(o){ f.email.focus(); track('subscribe_open'); } };
$('toComments').onclick=ev=>{ ev.preventDefault(); track('to_comments'); $('comments').scrollIntoView({behavior:reduce?'auto':'smooth'}); };
function mend(){ let k=0; cards.forEach(c=>{ const o=c.o; if(c.type!=='item'||!o||!o.broken)return; const d=500+(k++)*45;
    setTimeout(()=>{ if(cards[i].type!=='end')return; bank(o); o.broken=false; o.baked=null; o.dust=[]; o.shown=performance.now()-250; glint(o,5); },d); });
  if(k) setTimeout(()=>{ if(cards[i].type==='end') sRestore(); },520); }
function label(){ const c=cards[i], hd=$('head'); if(c.type!=='end'){ const e=cards[cards.length-1]; if(e) e.text=null; } const [t,d]=headText(c); hd.classList.add('out'); if(c.type==='end'){ endAt=performance.now(); mend(); } endUI(c.type==='end'); if(!rolling) dieRest(!!(c.o&&c.o.diedAt));
  setTimeout(()=>{ $('t').textContent=t; $('d').textContent=d; $('d').style.display=d?'':'none'; $('mlabel').innerHTML=hasObj(c)?mlabel(c):''; { const lb=$('mlabel'), b=lb.querySelector('b'), s=lb.querySelector('span'); M.dataset.a=b?b.textContent.length:0; M.dataset.b=s?s.textContent.length:0; } hd.classList.remove('out'); }, reduce?0:200);
  const mk=$('mk'), rg=$('rg'), on=c.type==='item', cond=false;
  mk.style.opacity=on?1:0; rg.style.opacity=on?1:0;
  if(on){ const lo=xp(c.lo||1e-3), hi=xp(c.hi), at=c.mu>0?xp(c.mu):lo; mk.style.left=at+'%'; rg.style.left=lo+'%'; rg.style.width=Math.max(.6,hi-lo)+'%'; }
  mk.classList.toggle('cond',cond); rg.classList.toggle('cond',cond);
  $('prev').disabled=i===0; $('next').disabled=i===cards.length-1; $('next').classList.toggle('pulse',c.type==='tutorial'&&tut===1);
  $('info').style.visibility=$('shareb').style.visibility = c.type==='item' ? 'visible' : 'hidden';
  const url = c.type==='item' ? itemURL(c) : (PATHS ? BASE_URL.slice(0,-1) : location.pathname);
  if(location.pathname+location.hash!==url) history.replaceState(null,'',url);
  document.title = c.type==='item' ? `${c.title}: ${fmtMu(c.mu)} micromorts · Micromorts` : 'Micromorts: how likely is this to kill you?';
  rstatus(); preload(); }

// ================================================================= the porcelain die (CSS 3D): blue pips, one red pip on face 1
const PIPS={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]}, FACE={1:[0,0],6:[0,180],3:[0,-90],4:[0,90],5:[-90,0],2:[90,0]};
const dieEl=$('die'); dieEl.innerHTML=[1,2,3,4,5,6].map(n=>`<div class="f f${n}">${Array.from({length:9},(_,k)=>PIPS[n].includes(k)?`<span class="p${n===1?' red':''}" style="grid-area:${(k/3|0)+1}/${k%3+1}"></span>`:'<span></span>').join('')}</div>`).join('');
let dieAnim=null;
// every way the cube can land, with where the red face ends up. The die rests tilted so its front, top and left show:
// a fatal roll lands red-in-front, a survival lands with red on a hidden face (back, right or bottom), so only blue shows
const LAND=(()=>{ const out={dead:[],live:[]};
  // the browser's own matrix maths, with the resting tilt included (y points down, z at the viewer)
  for(const a of [0,90,180,270]) for(const b of [0,90,180,270]) for(const c of [0,90,180,270]){
    const R=`rotateX(${a}deg) rotateY(${b}deg) rotateZ(${c}deg)`, n=new DOMMatrix('rotateX(-24deg) rotateY(32deg) '+R).transformPoint(new DOMPoint(0,0,1,0));
    if(n.y<-.8) out.dead.push([a,b,c]);            // red face up: read like a real die
    else if(n.z<-.05) out.live.push([a,b,c]); }     // red face out of sight
  return out; })();
// at rest the die shows the last result for this figurine: red up if it killed you, a blue face otherwise
function dieRest(dead){ if(dieAnim){ dieAnim.cancel(); dieAnim=null; } dieEl.classList.remove('spin'); const [a,b,c]=(dead?LAND.dead:LAND.live)[0];
  dieEl.style.transform=`rotateX(-24deg) rotateY(32deg) rotateX(${a}deg) rotateY(${b}deg) rotateZ(${c}deg)`; }
function dieTo(dead,dur=900){ const L=dead?LAND.dead:LAND.live, [a,b,c]=L[Math.random()*L.length|0], T=(x,y)=>`rotateX(-24deg) rotateY(32deg) rotateX(${a+x}deg) rotateY(${b+y}deg) rotateZ(${c}deg)`, end=T(0,0);
  dieEl.classList.remove('spin'); if(dieAnim) dieAnim.cancel();
  if(reduce||!dieEl.animate){ dieEl.style.transform=end; return Promise.resolve(); }
  const tx=(Math.random()<.5?-1:1)*(360*(2+Math.random()*2|0)), ty=360*(2+Math.random()*2|0);
  dieAnim=dieEl.animate([{transform:`translateY(-30px) ${T(tx,ty)}`},{transform:`translateY(0) ${T(tx*.35,ty*.35)}`,offset:.45},{transform:`translateY(-10px) ${T(tx*.08,ty*.08)}`,offset:.68},
    {transform:`translateY(0) ${end}`,offset:.86},{transform:`translateY(-2px) ${end}`,offset:.93},{transform:`translateY(0) ${end}`}],{duration:dur,easing:'cubic-bezier(.3,.7,.3,1)',fill:'forwards'});
  [.45,.86].forEach((t,k)=>setTimeout(()=>sClack(k),dur*t));
  const done=dieAnim.finished.then(()=>{ dieEl.style.transform=end; }).catch(()=>{});
  return Promise.race([done,new Promise(r=>setTimeout(r,dur+250))]); }


// ================================================================= rolling
let rolling=false;
const curObj=()=>{ const c=cards[i]; return c&&hasObj(c) ? (c.o||null) : null; };
let ROLLED=false; try{ ROLLED=localStorage.getItem('mm-rolled')==='1'; }catch(e){}
function markRolled(){ if(ROLLED)return; ROLLED=true; try{ localStorage.setItem('mm-rolled','1'); }catch(e){} }
function rstatus(){ const c=cards[i]; if(!c)return; const o=curObj(), rs=$('rs'), isItem=c.type==='item', isTut=c.type==='tutorial';
  const dis=!o||!o.IW||o.broken||rolling;
  $('roll').disabled=dis; $('roll1k').disabled=$('roll1m').disabled=dis||!isItem;
  $('roll1k').classList.toggle('hide',!isItem); $('roll1m').classList.toggle('hide',!isItem);
  $('roll').classList.toggle('hint',!dis&&!ROLLED&&(isTut?tut===0:isItem)); $('roll').parentElement.classList.toggle('hide',!hasObj(c));
  $('restore').classList.toggle('on',!!(o&&o.broken&&isItem));
  if(isTut&&tut===0&&!ROLLED&&!rolling){ rs.innerHTML='<span class="hintt">'+(matchMedia('(pointer:coarse)').matches?'tap':'click')+' the die to roll</span>'; return; }
  if(!o||!isItem){ rs.textContent=''; return; } const n=o.rolls||0;
  $('roll1m').classList.toggle('pulse',!o.broken&&n>0&&n<1000&&!rolling);
  rs.innerHTML = o.diedAt ? `<span class="dead">${o.diedAt===1?'you died on the first roll':'you died on roll '+fmtN(o.diedAt)}</span>` : o.broken ? '' : n ? `<span class="ok">you survived ${fmtN(n)} roll${n===1?'':'s'}</span>${n<1000?' <span class="hintt">· now try a million</span>':''}` : (ROLLED?'':'<span class="hintt">'+(matchMedia('(pointer:coarse)').matches?'tap':'click')+' the die to roll</span>'); }
function die(o){ o.diedAt=o.rolls; shatter(o); rstatus(); }
function roll(){ const c=cards[i], o=curObj(); if(!o||!o.IW||o.broken||rolling)return; ac(); rolling=true; markRolled(); rstatus(); track('roll',{n:1,item:c.slug||c.type});
  const rigged=c.type==='tutorial', dead=rigged||Math.random()<c.mu/1e6;
  dieTo(dead).then(()=>{ rolling=false; if(cards[i]!==c){ rstatus(); return; } o.rolls=(o.rolls||0)+1;
    if(dead){ die(o); if(rigged){ tut=1; setTimeout(label,650); endIntro(1100); } } else { sGold(); glint(o); rstatus(); } }); }
function rollN(N){ const c=cards[i], o=curObj(); if(!o||!o.IW||o.broken||rolling||c.type!=='item')return; ac(); rolling=true; markRolled(); rstatus(); track('roll',{n:N,item:c.slug});
  // the first fatal roll is geometric: one exact draw, however many rolls
  const p=c.mu/1e6, u=Math.random(), first=p>=1?1:p>0?Math.max(1,Math.ceil(Math.log(1-u)/Math.log1p(-p))):Infinity, dies=first<=N, T=dies?first:N;
  const base=o.rolls||0, D=N>=1e6?2800:1800, t0=performance.now(), steps=22; let lastStep=-1;
  if(!reduce){ if(dieAnim) dieAnim.cancel(); dieEl.classList.add('spin'); }
  (function tick(){ if(cards[i]!==c){ o.rolls=base+T; rolling=false; dieEl.classList.remove('spin'); dieTo(dies,250); if(dies) o.diedAt=o.rolls; rstatus(); return; }
    const t=Math.min(1,(performance.now()-t0)/D), e=1-Math.pow(1-t,3), n=Math.max(1,Math.round(T*e)); o.rolls=base+n;
    const st=Math.floor(e*steps); if(st>lastStep&&t<1){ lastStep=st; sGold(.22+.4*st/steps); if(st%3===0) glint(o,2); }
    if(t<1){ $('rs').innerHTML=`<span class="ok">${fmtN(o.rolls)}</span>`; requestAnimationFrame(tick); return; }
    o.rolls=base+T; dieTo(dies,650).then(()=>{ rolling=false; if(cards[i]!==c){ rstatus(); return; }
      if(dies) die(o); else { sGold(1.15); setTimeout(()=>sGold(.75),120); glint(o,18); rstatus(); } }); })(); }
$('roll').onclick=roll; $('roll1k').onclick=()=>rollN(1000); $('roll1m').onclick=()=>rollN(1e6);
$('restore').onclick=()=>{ restore(curObj()); rstatus(); };

// ================================================================= navigation: → shatters the figurine you leave
function next(){ ac(); if(i>=cards.length-1)return; if(i+1>farthest){ farthest=i+1; if(farthest%10===0||farthest===cards.length-1) track('reach',{index:farthest,item:cards[farthest].slug||cards[farthest].type}); } const o=curObj(); if(o&&o.IW&&!o.broken){ shatter(o); if(cards[i].type==='tutorial') tut=1; } endIntro();
  i++; label(); }
function prev(){ if(i>0){ i--; label(); } }
$('next').onclick=next; $('prev').onclick=prev;
// analytics (the site's GA property); never blocks anything
const track=(name,params)=>{ try{ if(window.gtag) gtag('event',name,params||{}); }catch(e){} };
let farthest=0;
// sound on/off, remembered per browser
function setMute(m){ MUTED=m; try{ localStorage.setItem('mm-mute',m?'1':'0'); }catch(e){}
  const b=$('snd'); b.classList.toggle('off',m); b.setAttribute('aria-pressed',String(m)); b.title=m?'Sound off':'Sound on'; b.setAttribute('aria-label',b.title);
  if(AC){ if(m) AC.suspend(); else AC.resume(); } }
$('snd').onclick=()=>{ setMute(!MUTED); track('sound',{on:!MUTED}); }; setMute(MUTED);
addEventListener('keydown',e=>{ if($('panel').classList.contains('open')){ if(e.key==='Escape') closePanel(); return; }
  if((e.key==='m'||e.key==='M')&&!e.metaKey&&!e.ctrlKey&&!/INPUT|TEXTAREA/.test(e.target.tagName)){ setMute(!MUTED); return; }
  if(e.target.closest&&e.target.closest('input,textarea'))return; if($('stage').getBoundingClientRect().bottom<H*.3)return;
  if(e.key==='ArrowRight'){ e.preventDefault(); next(); } else if(e.key==='ArrowLeft'){ e.preventDefault(); prev(); } else if(e.key===' '&&e.target===document.body){ e.preventDefault(); roll(); } });
let sx0=null, sy0=null; cv.addEventListener('pointerdown',e=>{ sx0=e.clientX; sy0=e.clientY; });
cv.addEventListener('pointerup',e=>{ if(sx0===null)return; const dx=e.clientX-sx0, dy=e.clientY-sy0; sx0=null; if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.2){ dx<0?next():prev(); } });

// ================================================================= share: each item has its own URL and share card
function toast(t){ const el=$('toast'); el.textContent=t; el.classList.add('on'); clearTimeout(toast.t); toast.t=setTimeout(()=>el.classList.remove('on'),1800); }
$('shareb').onclick=ev=>{ const c=cards[i]; if(c.type!=='item')return; shareSheet(c.title+': '+fmtMu(c.mu)+' micromorts, 1 in '+oneIn(c.one_in)+'.',location.origin+itemURL(c),ev.currentTarget); };
$('info').onclick=()=>{ const c=cards[i]; if(c.type==='item') openPanel(c.id,c.caption); };
M.onclick=()=>$('info').click(); M.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); $('info').click(); } };

// ================================================================= how-we-know panel
let DETAILS=null; const loadDetails=()=>DETAILS?Promise.resolve(DETAILS):fetch(BASE_URL+'details.json').then(r=>r.json()).then(d=>DETAILS=d);
function md(t){ return String(t||'').split(/\n{2,}/).map(b=>{ b=b.trim(); if(!b)return''; const h=b.match(/^#{2,4} (.*)(?:\n([\s\S]*))?$/);
  if(h) return '<h4>'+esc(h[1])+'</h4>'+(h[2]?md(h[2]):''); if(/^[-*] /.test(b)) return '<ul>'+b.split(/\n(?=[-*] )/).map(l=>'<li>'+esc(l.replace(/^[-*] /,''))+'</li>').join('')+'</ul>';
  return '<p>'+esc(b).replace(/\n/g,' ')+'</p>'; }).join(''); }
const CAPTION={};
function openPanel(id,caption){ track('panel',{item:id}); loadDetails().then(D=>{ const r=D[id]; if(!r)return; const p=$('panel'), cond=false, lead=caption||CAPTION[id]||'';
  const yard = r.days_at_30!=null&&!cond ? ` · about ${days(r.days_at_30)} of being an average US 30-year-old` : '';
  const tip=(t,label)=>`<span class="tt" tabindex="0" data-tip="${esc(t)}">${label}</span>`;
  const how = r.method==='count'&&r.deaths!=null ? `${fmtN(r.deaths)} deaths ÷ ${fmtN(r.exposures)}` : r.method==='rate'&&r.rate_value!=null ? `${esc(r.rate_value)} ${esc(r.rate_unit)}${r.conversion?'<br>'+esc(r.conversion):''}` : 'estimate (see the working)';
  p.innerHTML=`<button class="x" aria-label="Close">×</button><h2>${esc(TITLE[id]||r.title)}</h2>
   <div class="meta">${esc(r.region)} · ${esc(r.period)} · ${tip(CONF[r.confidence]||'',esc(r.confidence)+' confidence')}</div>
   <div class="big">${cond?Math.round(r.micromorts/1e4)+'% die':r.micromorts===0?'0 <small>deaths recorded</small>':fmtMu(r.micromorts)+' <small>micromorts per '+esc(r.exposure)+'</small>'}</div>
   <div class="meta">${r.range_low===r.range_high?'exact':tip('We are 90% sure the true value lies in this range, which combines counting noise with doubt about the data.','90% range')+' '+fmt(r.range_low)+'–'+fmt(r.range_high)}${r.one_in?' · 1 in '+oneIn(r.one_in):''}${yard}</div>
   ${lead?`<p class="lead">${esc(lead)}</p>`:''}
   ${r.confidence==='low'?'<div class="low">This is an estimate. The working lists every assumption.</div>':''}
   <h3>What counts</h3><dl><dt>Counts</dt><dd>${esc(r.window)}</dd><dt>Leaves out</dt><dd>${esc(r.not_counted)}</dd><dt>Who</dt><dd>${esc(r.selection)}</dd>
   <dt>Maths</dt><dd>${how}</dd><dt>${tip('Extra uncertainty from the denominator, the definitions or applying the number to you. 90% of the probability lies within ×/÷ this factor.','Doubt')}</dt><dd>×/÷ ${esc(r.k)}: ${esc(r.k_reason)}</dd></dl>
   <h3>Sources</h3>${(r.sources||[]).map(s=>`<div class="src"><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a><div class="meta">${esc(s.publisher||'')}${s.year?' · '+esc(s.year):''}</div>${s.quote?`<details class="q"><summary>Quote</summary><blockquote>${esc(s.quote)}</blockquote></details>`:''}</div>`).join('')}
   <details class="work"><summary>The working</summary><div class="body">${md(r.body)}</div></details>
   <p class="meta" style="margin-top:20px">Wrong? Tell me in the comments.</p>`;
  p.classList.add('open'); document.body.classList.add('lock'); p.scrollTop=0; const x=p.querySelector('.x'); x.onclick=closePanel; x.focus({preventScroll:true}); }); }
const TITLE={};
const CONF={high:'Registry counts with a solid denominator.',medium:'Good data, with some judgment in the denominator or in applying it to you.',low:'An estimate with a wide range and every assumption written out.'};
function closePanel(){ $('panel').classList.remove('open'); document.body.classList.remove('lock'); }

// ================================================================= explorer of every row
const CATS=[['transport','Transport'],['sport','Sport'],['everyday','Everyday'],['medical','Medical'],['work-war','Work & war'],['curious','Curious']];
const COL=Object.fromEntries(CATS.map(([k],j)=>[k,`var(--s${j+1})`])); let ROWS=[], on=new Set(CATS.map(c=>c[0])), VIEW='hero', ONSTAGE=new Set();
let SCALE='log', LINMAX=1e6;
const X=v=>SCALE==='log'?xp(v):clamp(v/LINMAX*100,0,100);
function xticks(){ if(SCALE==='log'){ const a=[]; for(let e=LMIN;e<=LMAX;e++) a.push([10**e, e<0?String(10**e):e<3?String(10**e):e<6?(10**(e-3))+'k':'1M']); return a; }
  const st=LINMAX/4; const lab=v=>v>=1e6?(v/1e6)+'M':v>=1e3?(v/1e3)+'k':String(+v.toPrecision(3)); return [0,1,2,3,4].map(k=>[k*st,lab(k*st)]); }
function explorer(rows){ ROWS=rows;
  const cats=$('cats'); CATS.forEach(([k,l])=>{ const b=document.createElement('button'); b.className='chip'; b.setAttribute('aria-pressed','true'); b.innerHTML=`<span class="sw" style="background:${COL[k]}"></span>${l}`;
    b.onclick=()=>{ on.has(k)?on.delete(k):on.add(k); b.setAttribute('aria-pressed',on.has(k)); renderRows(); }; cats.appendChild(b); });
  ONSTAGE=new Set(HERO.cards.filter(c=>c.type==='item').map(c=>c.id));
  const seg=v=>{ VIEW=v; $('vHero').setAttribute('aria-pressed',v==='hero'); $('vAll').setAttribute('aria-pressed',v==='all'); renderRows(); };
  const sc=v=>{ SCALE=v; $('sLog').setAttribute('aria-pressed',v==='log'); $('sLin').setAttribute('aria-pressed',v==='lin'); renderRows(); };
  $('sLog').onclick=()=>sc('log'); $('sLin').onclick=()=>{ sc('lin'); track('scale',{to:'linear'}); };
  $('vHero').onclick=()=>seg('hero'); $('vAll').onclick=()=>{ seg('all'); track('explorer_all'); };
  $('q').addEventListener('input',renderRows); renderRows();
  const el=$('rows'), tip=$('tip');
  el.addEventListener('click',e=>{ const r=e.target.closest('.xrow'); if(r){ tip.style.display='none'; openPanel(r.dataset.id); } });
  el.addEventListener('keydown',e=>{ if(e.key==='Enter'){ const r=e.target.closest('.xrow'); if(r) openPanel(r.dataset.id); } });
  el.addEventListener('mousemove',e=>{ const r=e.target.closest('.xrow'); if(!r){ tip.style.display='none'; return; } const d=ROWS.find(x=>x.id===r.dataset.id);
    tip.innerHTML=`<b>${esc(TITLE[d.id]||d.title)}</b><br>${fmtMu(d.micromorts)} micromorts per ${esc(d.exposure)}<br><span style="color:var(--mute)">range ${fmt(d.range_low)}–${fmt(d.range_high)} · ${esc(d.region)} · ${esc(d.period)}</span>`;
    tip.style.display='block'; tip.style.left=Math.min(innerWidth-tip.offsetWidth-12,e.clientX+14)+'px'; tip.style.top=Math.min(innerHeight-tip.offsetHeight-12,e.clientY+14)+'px'; });
  el.addEventListener('mouseleave',()=>tip.style.display='none'); }
function renderRows(){ const q=$('q').value.toLowerCase().trim(); const rows=ROWS.filter(r=>on.has(r.category)&&(q?[r.title,r.region,r.exposure,r.id].join(' ').toLowerCase().includes(q):VIEW==='all'||ONSTAGE.has(r.id)));
  if(SCALE==='lin'){ const m=Math.max(1e-3,...rows.map(r=>r.micromorts||0)), p=10**Math.floor(Math.log10(m)), f=m/p; LINMAX=(f<=1?1:f<=2?2:f<=4?4:f<=5?5:10)*p; }
  const tk=xticks(); $('tks').innerHTML=tk.map(([v,l])=>`<span style="left:${X(v)}%">${l}</span>`).join('');
  $('n').textContent=q?`${rows.length} found`:''; let grid=''; for(const [v] of tk) grid+=`<div class="grid" style="left:${X(v)}%"></div>`; grid+=`<div class="ref" style="left:${X(HERO.yard)}%" title="one day of being an average US 30-year-old"></div>`;
  $('rows').innerHTML=rows.map(r=>{ const c=COL[r.category], z=r.micromorts<=0, lo=SCALE==='log'?(r.range_low||10**LMIN):(r.range_low||0), mx=X(r.micromorts);
    return `<div class="xrow" role="listitem" tabindex="0" data-id="${r.id}"><div class="t">${esc(TITLE[r.id]||r.title)}</div><div class="plot">${grid}<div class="wh" style="left:${X(lo)}%;width:${Math.max(.4,X(r.range_high)-X(lo))}%;background:${c}"></div><div class="dt" style="left:${z?.6:Math.max(.6,mx)}%;background:${c}"></div><span class="vl${mx>82?' l':''}" style="left:${z?.6:Math.max(.6,mx)}%">${fmt(r.micromorts)}</span></div></div>`; }).join(''); }

// ================================================================= boot
const SMID=/^#sm-/.test(location.hash)?location.hash.slice(1):null;   // a link to one comment (SwarmMemo)
fetch(BASE_URL+'hero.json').then(r=>r.json()).then(h=>{ HERO=h; cards=h.cards; cards.forEach(c=>{ if(c.caption) CAPTION[c.id]=c.caption; if(c.type==='item'&&c.title) TITLE[c.id]=c.title; });
  const fromPath = PATHS && location.pathname.startsWith(BASE_URL) ? decodeURIComponent(location.pathname.slice(BASE_URL.length)) : '';
  const want = fromPath || location.hash.slice(1), at=cards.findIndex(c=>c.slug===want||c.id===want); if(at>0){ i=at; cam=at; tut=1; } else if(cards[0]&&cards[0].type==='tutorial'&&!SMID){ intro=true; $('stage').classList.add('intro'); }
  layout(); ruler(); label(); requestAnimationFrame(frame);
  if(SMID){ const id=SMID, t0=Date.now();   // a link to one comment: load the comments, then scroll to it
    const findIn=r=>{ let e=r.getElementById?r.getElementById(id):null; if(e)return e; for(const n of r.querySelectorAll('*')) if(n.shadowRoot){ e=findIn(n.shadowRoot); if(e)return e; } return null; };
    $('comments').scrollIntoView(); (function look(){ const e=findIn(document); if(e){ e.scrollIntoView({block:'center'}); return; } if(Date.now()-t0<12000) setTimeout(look,300); })(); }
  if(/[?&]debug\b/.test(location.search)) window.__mm={cards,hasObj,headBottom,openPanel,snd:SNDLOG,get FLOOR(){ return FLOOR; }};
  addEventListener('hashchange',()=>{ const h=location.hash.slice(1), j=cards.findIndex(c=>c.slug===h||c.id===h); if(j>=0&&j!==i){ i=j; label(); } });
  fetch(BASE_URL+'api/v1/activities.json').then(r=>r.json()).then(d=>explorer(d.activities)); });
})();
