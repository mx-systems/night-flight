(()=>{
const $=s=>document.querySelector(s);
const store={get(k,d){try{const v=localStorage.getItem('nf:'+k);return v===null?d:JSON.parse(v)}catch(e){return d}},
             set(k,v){try{localStorage.setItem('nf:'+k,JSON.stringify(v))}catch(e){}}};
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* =========================================================================
   Sound synthesis. Every sound is rendered as a seamless 36 s loop, encoded
   to WAV and played through <audio>, so it keeps playing with the screen locked.
   All periodic parts use frequencies that complete whole cycles in 36 s.
   ========================================================================= */
const SR=22050, LOOP=36, XF=1, L=SR*LOOP, F=SR*XF, N=L+F, TAU=Math.PI*2;
const rnd=()=>Math.random()*2-1, snap=f=>Math.round(f*LOOP)/LOOP;

function biquad(x,type,fc,q=.707){
  const w=TAU*fc/SR,al=Math.sin(w)/(2*q),c=Math.cos(w),a0=1+al;let b0,b1,b2;
  if(type==='lp'){b0=(1-c)/2;b1=1-c;b2=b0}else if(type==='hp'){b0=(1+c)/2;b1=-(1+c);b2=b0}else{b0=al;b1=0;b2=-al}
  b0/=a0;b1/=a0;b2/=a0;const a1=-2*c/a0,a2=(1-al)/a0;let x1=0,x2=0,y1=0,y2=0;
  for(let i=0;i<x.length;i++){const y=b0*x[i]+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=x[i];y2=y1;y1=y;x[i]=y}return x}
const lp=(x,f,q)=>biquad(x,'lp',f,q), hp=(x,f,q)=>biquad(x,'hp',f,q), bp=(x,f,q)=>biquad(x,'bp',f,q);
function white(n=N){const x=new Float32Array(n);for(let i=0;i<n;i++)x[i]=rnd();return x}
function brown(n=N){const x=new Float32Array(n);let l=0;for(let i=0;i<n;i++){l=(l+.02*rnd())/1.02;x[i]=l*3.5}return x}
function pink(n=N){const x=new Float32Array(n);let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
  for(let i=0;i<n;i++){const w=rnd();b0=.99886*b0+w*.0555179;b1=.99332*b1+w*.0750759;b2=.969*b2+w*.153852;
  b3=.8665*b3+w*.3104856;b4=.55*b4+w*.5329522;b5=-.7616*b5-w*.016898;x[i]=(b0+b1+b2+b3+b4+b5+b6+w*.5362)*.11;b6=w*.115926}return x}
const mix=(a,b,g=1)=>{for(let i=0;i<a.length;i++)a[i]+=b[i]*g;return a};
const each=(x,fn)=>{for(let i=0;i<x.length;i++)x[i]*=fn(i/SR);return x};
const rms=x=>{let s=0;for(let i=0;i<L;i++)s+=x[i]*x[i];return Math.sqrt(s/L)};
const norm=(x,t=1)=>{const r=rms(x)||1;for(let i=0;i<x.length;i++)x[i]*=t/r;return x};

function rain(){const x=hp(pink(),180);lp(x,6000);return mix(x,lp(brown(),200),.25)}
function sweptLP(x,fcAt){let y1=0,y2=0;for(let i=0;i<x.length;i++){const a=Math.exp(-TAU*fcAt(i/SR)/SR);y1=y1*a+(1-a)*x[i];y2=y2*a+(1-a)*y1;x[i]=y2}return x}
function tone(n,f,amp=1,phase=0){const x=new Float32Array(n),k=TAU*snap(f)/SR;for(let i=0;i<n;i++)x[i]=amp*Math.sin(k*i+phase);return x}

const MAKE={
  brown(){return [hp(brown(),25)]},
  pink(){return [hp(pink(),40)]},
  cabin(){const x=brown();lp(x,300,.6);lp(x,500);return [hp(x,30)]},
  fan(){const x=white();lp(x,900);lp(x,1400);hp(x,90);mix(x,lp(brown(),250),.5);
    return [each(x,t=>1+.035*Math.sin(TAU*12*t))]},
  rain(){return [rain()]},
  storm(){const x=rain(),r=brown();lp(r,110);lp(r,160);norm(r,1);norm(x,1);
    const hits=[[4+Math.random()*3,1],[17+Math.random()*3,.7],[28+Math.random()*2,.9]];
    each(r,t=>{let e=0;for(const [s,a] of hits){const d=t-s;if(d>0)e+=a*Math.min(1,d/1.6)**2*Math.exp(-Math.max(0,d-1.6)/3.2)}return e*1.6});
    return [mix(x,r)]},
  ocean(){const x=lp(pink(),700,.6);
    return [each(x,t=>{const ph=(t%12)/12,sw=Math.pow(Math.sin(Math.PI*ph),2.2);return (.12+.88*sw)*(.85+.15*Math.sin(TAU*t/36))})]},
  wind(){const g=t=>Math.max(0,Math.min(1,.5+.25*Math.sin(TAU*t/36)+.15*Math.sin(TAU*2*t/36+1)+.1*Math.sin(TAU*5*t/36+2)));
    const x=sweptLP(pink(),t=>300+900*g(t));hp(x,60);return [each(x,t=>.3+.7*Math.pow(g(t),1.4))]},
  stream(){const a=bp(pink(),1800,.7),b=bp(pink(),650,.9);
    const m=(t,o)=>1+.4*(Math.sin(TAU*snap(3.1)*t+o)+Math.sin(TAU*snap(5.3)*t+o*2)+Math.sin(TAU*snap(7.7)*t+o*3))/3;
    each(a,t=>m(t,0));each(b,t=>m(t,1.7));return [mix(mix(a,b,.8),lp(brown(),300),.25)]},
  fire(){const bed=lp(brown(),320);norm(bed,1);each(bed,t=>.8+.2*Math.sin(TAU*snap(.7)*t)*Math.sin(TAU*snap(.23)*t));
    const c=new Float32Array(N);let t=0;
    while(t<N){t+=Math.round(-Math.log(1-Math.random())*SR/7);if(t>=N)break;
      const pop=Math.random()<.06,len=Math.round(SR*(pop?.03:.002+Math.random()*.01)),amp=(pop?2.5:.4+Math.pow(Math.random(),3)*2);
      for(let i=0;i<len&&t+i<N;i++)c[t+i]+=rnd()*amp*Math.exp(-5*i/len)}
    hp(c,700);lp(c,5000);norm(c,1);return [mix(bed,c,.9)]},
  crickets(){const bed=mix(lp(pink(),1500),lp(brown(),300),1.2);norm(bed,.35);
    const Lc=new Float32Array(N),Rc=new Float32Array(N);
    const bug=(f,period,amp,pan)=>{const k=TAU*f/SR;let start=Math.random()*period;
      for(;start*SR<N;start+=period){if(Math.random()<.15)continue;
        for(let p=0;p<3;p++){const s0=Math.round((start+p*.045)*SR),len=Math.round(.025*SR);
          for(let i=0;i<len&&s0+i<N;i++){const v=amp*Math.sin(Math.PI*i/len)**2*Math.sin(k*(s0+i));Lc[s0+i]+=v*(1-pan);Rc[s0+i]+=v*pan}}}};
    bug(4300,.8,.5,.3);bug(4750,36/33,.32,.75);bug(3900,36/26,.18,.5);
    return [mix(Lc,bed),mix(Rc,bed)]},
  bowl(){const x=new Float32Array(N),f0=snap(174.6),parts=[[1,1,5.5],[2.71,.45,3.2],[5.15,.18,1.8],[8.1,.06,1]];
    for(const s of [-23,-11,1,13,25,37])for(const [r,a,tau] of parts){const k=TAU*snap(f0*r)/SR,i0=Math.max(0,Math.round(s*SR));
      for(let i=i0;i<N;i++){const d=i/SR-s;if(d<0)continue;const e=a*Math.min(1,d/.01)*Math.exp(-d/tau);if(e<1e-4)break;x[i]+=e*Math.sin(k*i)}}
    norm(x,1);const pad=lp(brown(),220);norm(pad,.5);return [mix(x,pad)]},
  drone(){const Lc=lp(pink(),380),Rc=lp(pink(),380);norm(Lc,.12);norm(Rc,.12);
    const parts=[[55,.5,'b'],[110,.34,'l'],[110+4/36,.34,'r'],[165,.18,'b'],[220,.12,'l'],[220+3/36,.12,'r'],[330,.05,'b']];
    parts.forEach(([f,a,ch],j)=>{const k=TAU*f/SR;for(let i=0;i<N;i++){const t=i/SR,v=a*(.75+.25*Math.sin(TAU*(1+j%3)*t/36+j))*Math.sin(k*i);
      if(ch!=='r')Lc[i]+=v;if(ch!=='l')Rc[i]+=v}});return [Lc,Rc]},
  delta(){const bed=lp(pink(),500);norm(bed,.18);const Lc=mix(tone(N,200,.35),bed),Rc=mix(tone(N,202,.35),bed);return [Lc,Rc]},
};

const SOUNDS=[
 {id:'brown',g:'Steady noise',name:'Brown noise',desc:'Deep, covers engine drone',ico:'<path d="M4 20c3-1 4-6 7-6s3 7 6 7 4-9 7-9 4 6 6 5"/><path d="M4 26h26" opacity=".35"/>'},
 {id:'cabin',g:'Steady noise',name:'Cabin hush',desc:'Soft, low rumble',ico:'<path d="M5 19c4 0 4-2 8-2s4 2 8 2 4-2 8-2"/><path d="M5 24c4 0 4-1.5 8-1.5S17 24 21 24s4-1.5 8-1.5" opacity=".5"/><circle cx="17" cy="10" r="2.5"/>'},
 {id:'fan',g:'Steady noise',name:'Fan',desc:'Bedroom fan, gentle whirr',ico:'<circle cx="17" cy="17" r="2.3"/><path d="M17 14.7c-.8-4.5.6-9 3.6-9 2.2 0 2.9 2.5 1.2 4.8l-3.4 4.6M19.2 18.2c4.2 1.6 7 5.3 5.5 7.8-1.1 1.9-3.6 1.3-4.7-1.3l-2.3-5.2M14.8 18.1c-3.4 3-8 4-9.4 1.4-1-1.9.9-3.7 3.7-3.4l5.7.6"/>'},
 {id:'pink',g:'Steady noise',name:'Pink noise',desc:'Balanced, masks voices',ico:'<path d="M4 17l2.5-5 2.5 10 2.5-8 2.5 6 2.5-9 2.5 11 2.5-7 2.5 5 2.5-4 2.5 2"/>'},
 {id:'rain',g:'Nature',name:'Soft rain',desc:'Steady rainfall',ico:'<path d="M9 15a6 6 0 0 1 11.6-2A4.5 4.5 0 1 1 24 22H11a4 4 0 0 1-2-7z"/><path d="M12 26l-1 3M18 26l-1 3M24 26l-1 3" opacity=".55"/>'},
 {id:'storm',g:'Nature',name:'Distant storm',desc:'Rain with far-off thunder',ico:'<path d="M9 14a6 6 0 0 1 11.6-2A4.5 4.5 0 1 1 24 21H11a4 4 0 0 1-2-7z"/><path d="M18 22l-3 4.5h4l-2.5 4.5"/>'},
 {id:'ocean',g:'Nature',name:'Ocean swell',desc:'Slow waves, every 12 s',ico:'<path d="M3 21c3.5 0 3.5-4 7-4s3.5 4 7 4 3.5-4 7-4 3.5 4 7 4"/><path d="M3 27c3.5 0 3.5-3 7-3s3.5 3 7 3 3.5-3 7-3 3.5 3 7 3" opacity=".45"/><path d="M10 11c2-3 6-3 8 0" opacity=".6"/>'},
 {id:'wind',g:'Nature',name:'Night wind',desc:'Rising and falling gusts',ico:'<path d="M4 13h15a3.5 3.5 0 1 0-3.5-3.5"/><path d="M4 19h20a3.5 3.5 0 1 1-3.5 3.5"/><path d="M4 25h9" opacity=".5"/>'},
 {id:'stream',g:'Nature',name:'Forest stream',desc:'Water over stones',ico:'<path d="M9 4c0 6 6 6 6 13s-6 7-6 13"/><path d="M20 4c0 6 6 6 6 13s-6 7-6 13" opacity=".5"/>'},
 {id:'fire',g:'Nature',name:'Fireplace',desc:'Warm crackle and pops',ico:'<path d="M17 30c-5 0-8-3.5-8-8 0-5 4-7 5-12 3 2 4 5 4 7 1-1 2-3 2-4 3 2.5 5 5.5 5 9 0 4.5-3 8-8 8z"/><path d="M17 30c-2 0-3.3-1.5-3.3-3.4 0-2 1.6-3 2.3-5 1.3 1 3.7 2.6 3.7 5 0 2-1 3.4-2.7 3.4z" opacity=".55"/>'},
 {id:'crickets',g:'Night & tones',name:'Summer night',desc:'Crickets in the dark',ico:'<path d="M22 23.5a9 9 0 0 1-11.5-11.5 9 9 0 1 0 11.5 11.5z"/><path d="M24 6v4M22 8h4M28 14v2.5M26.8 15.2h2.5" opacity=".6"/>'},
 {id:'bowl',g:'Night & tones',name:'Singing bowl',desc:'A soft strike every 12 s',ico:'<path d="M6 17h22a11 9 0 0 1-22 0z"/><path d="M12 29h10" opacity=".5"/><path d="M12.5 11.5c1.2-2 3.3-2 4.5 0s3.3 2 4.5 0" opacity=".6"/>'},
 {id:'drone',g:'Night & tones',name:'Deep drone',desc:'Warm low hum, slow beats',ico:'<circle cx="17" cy="17" r="3"/><path d="M10.5 10.5a9.2 9.2 0 0 0 0 13M23.5 10.5a9.2 9.2 0 0 1 0 13"/><path d="M6.2 6.2a15.3 15.3 0 0 0 0 21.6M27.8 6.2a15.3 15.3 0 0 1 0 21.6" opacity=".45"/>'},
 {id:'delta',g:'Night & tones',name:'Delta waves',desc:'2 Hz binaural beat',badge:'Headphones',ico:'<path d="M7 22v-4a10 10 0 0 1 20 0v4"/><rect x="6" y="20" width="4.5" height="8" rx="1.5"/><rect x="23.5" y="20" width="4.5" height="8" rx="1.5"/>'},
];
const BY=Object.fromEntries(SOUNDS.map(s=>[s.id,s]));

/* ---------- your own sounds: kept in IndexedDB so they play offline ---------- */
const db=(()=>{let p;
  const open=()=>p||(p=new Promise((res,rej)=>{const r=indexedDB.open('night-flight',1);
    r.onupgradeneeded=()=>{r.result.createObjectStore('tracks',{keyPath:'id'});r.result.createObjectStore('data',{keyPath:'id'})};
    r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}));
  const tx=(st,mode,fn)=>open().then(d=>new Promise((res,rej)=>{const t=d.transaction(st,mode),q=fn(t.objectStore(st));
    t.oncomplete=()=>res(q&&q.result);t.onerror=t.onabort=()=>rej(t.error)}));
  return {all:st=>tx(st,'readonly',s=>s.getAll()),get:(st,id)=>tx(st,'readonly',s=>s.get(id)),
          put:(st,v)=>tx(st,'readwrite',s=>s.put(v)),del:(st,id)=>tx(st,'readwrite',s=>s.delete(id))}})();
let OWN=[];const ownUrls={};
const isOwn=id=>id.startsWith('own:');
const ownMeta=id=>OWN.find(t=>'own:'+t.id===id);
async function ensureOwnUrl(id){const k=id.slice(4);if(ownUrls[k])return ownUrls[k];
  const d=await db.get('data',k);if(!d)throw new Error('missing');return ownUrls[k]=URL.createObjectURL(new Blob([d.buf],{type:d.type}))}

const rendered={};
function get(id){
  if(rendered[id])return rendered[id];
  const chs=MAKE[id]();
  for(const x of chs)for(let i=0;i<F;i++){const t=i/F;x[i]=x[i]*t+x[L+i]*(1-t)}
  let s=0,pk=0;for(const x of chs)for(let i=0;i<L;i++){s+=x[i]*x[i];const a=Math.abs(x[i]);if(a>pk)pk=a}
  const r=Math.sqrt(s/(L*chs.length))||1,g=Math.min(.2/r,.95/(pk||1));
  for(const x of chs)for(let i=0;i<L;i++)x[i]*=g;
  return rendered[id]=chs;
}
function encode(chs,gain){
  const C=chs.length,bytes=L*2*C,buf=new ArrayBuffer(44+bytes),v=new DataView(buf),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  w(0,'RIFF');v.setUint32(4,36+bytes,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,C,true);
  v.setUint32(24,SR,true);v.setUint32(28,SR*2*C,true);v.setUint16(32,2*C,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,bytes,true);
  let o=44;for(let i=0;i<L;i++)for(let c=0;c<C;c++){const y=Math.max(-1,Math.min(1,chs[c][i]*gain));v.setInt16(o,y*32767,true);o+=2}
  return URL.createObjectURL(new Blob([buf],{type:'audio/wav'}));
}

/* =========================================================================
   Playback and volume.
   Where the browser honours audio.volume, the slider drives it directly.
   iPhone and iPad ignore audio.volume, so there the volume is baked into the
   sound itself and the loop is swapped in place when the slider moves.
   ========================================================================= */
const audio=$('#player');
const isIOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const volCtl=!isIOS&&(()=>{try{const a=new Audio();a.volume=.5;return Math.abs(a.volume-.5)<.01}catch(e){return false}})();

let sound=store.get('sound','brown');if(!BY[sound]&&!isOwn(sound))sound='brown';
let volume=store.get('vol',45),timerMin=store.get('timer',60),pattern=store.get('pattern','478');
let playing=false,endAt=null,fadeK=1,bakeFade=1,swapping=false,curUrl=null,loadedKey='';

const curve=v=>Math.pow(v/100,1.6);
const bakedGain=()=>volCtl?1:curve(volume)*bakeFade;
const keyNow=()=>isOwn(sound)?sound:sound+'|'+bakedGain().toFixed(3);
const soundName=()=>isOwn(sound)?(ownMeta(sound)?.name||'Your sound'):soundName();
let genUrl=false;
function applyVol(){if(volCtl)audio.volume=Math.max(0,Math.min(1,curve(volume)*fadeK))}

function setSrc(keepTime){
  const own=isOwn(sound),t=audio.currentTime,url=own?ownUrls[sound.slice(4)]:encode(get(sound),bakedGain()),old=curUrl,oldGen=genUrl;
  swapping=true;audio.src=url;curUrl=url;genUrl=!own;loadedKey=keyNow();keepTime=keepTime&&!own;
  if(keepTime)audio.addEventListener('loadedmetadata',()=>{try{audio.currentTime=t%LOOP}catch(e){}},{once:true});
  if(old&&oldGen)setTimeout(()=>URL.revokeObjectURL(old),4000);
}
async function play(){
  bakeFade=1;fadeK=1;
  if(isOwn(sound)&&!ownUrls[sound.slice(4)]){try{await ensureOwnUrl(sound)}catch(e){toast('That file is no longer here');selectSound('brown');}}
  if(loadedKey!==keyNow())setSrc(false);
  applyVol();
  try{await audio.play()}catch(e){swapping=false;toast('Tap play again to start sound');return}
  swapping=false;playing=true;armTimer();media();ui();
}
function pause(){audio.pause();playing=false;endAt=null;fadeK=1;bakeFade=1;applyVol();ui()}
async function refresh(){ // re-render in place while playing (sound change, or volume on iPhone)
  if(!playing){loadedKey='';return}
  setSrc(true);try{await audio.play()}catch(e){}swapping=false;media();
}
audio.addEventListener('pause',()=>{if(playing&&!swapping){playing=false;endAt=null;ui()}});
audio.addEventListener('play',()=>{if(!playing&&!swapping){playing=true;armTimer();ui()}});

function media(){
  if(!('mediaSession' in navigator))return;
  try{navigator.mediaSession.metadata=new MediaMetadata({title:soundName(),artist:'Night Flight',
    artwork:[{src:'icon-192.png',sizes:'192x192',type:'image/png'},{src:'icon-512.png',sizes:'512x512',type:'image/png'}]});
    navigator.mediaSession.setActionHandler('play',play);navigator.mediaSession.setActionHandler('pause',pause);
    navigator.mediaSession.setActionHandler('stop',pause)}catch(e){}
}

/* ---------- timer ---------- */
const FADE=180000;
function armTimer(){endAt=timerMin?Date.now()+timerMin*60000:null}
function checkTimer(){
  if(!playing||!endAt)return;
  const left=endAt-Date.now();
  if(left<=0){pause();toast('Sleep timer ended');return}
  if(left<FADE){
    if(volCtl){fadeK=left/FADE;applyVol()}
    else if(!isOwn(sound)){const step=Math.ceil(left/FADE*6)/6;if(step!==bakeFade){bakeFade=step;refresh()}}
  }
}
audio.addEventListener('timeupdate',checkTimer);

/* ---------- breathing ---------- */
const P={
  '478':{hint:'Inhale 4 · hold 7 · exhale 8',steps:[['Breathe in',4,1],['Hold',7,1],['Breathe out',8,.72]]},
  'box':{hint:'Inhale · hold · exhale · hold, 4 s each',steps:[['Breathe in',4,1],['Hold',4,1],['Breathe out',4,.72],['Hold',4,.72]]},
  'slow':{hint:'Inhale 5 · exhale 5, about 6 breaths a minute',steps:[['Breathe in',5,1],['Breathe out',5,.72]]}};
let breathOn=store.get('breathOn',pattern!=='off');
if(!P[pattern])pattern='478';
let bt=null,bi=0,bStepEnd=0,bStepLen=1,bLabel='';
const orb=$('#orb'),bdot=$('#bdot'),prog=$('#prog');
function setScale(s,sec){[orb,bdot].forEach(el=>{el.style.transitionDuration=reduce?'0s':sec+'s';el.style.transform=`scale(${el===bdot?s*1.8:s})`})}
function breathe(){
  clearTimeout(bt);const p=P[pattern];$('#breathHint').textContent=p.hint;
  document.body.classList.toggle('breath-off',!breathOn);
  const tg=$('#breathToggle');tg.setAttribute('aria-checked',breathOn);$('#breathState').textContent=breathOn?'On':'Off';
  if(!breathOn){setScale(.8,1.2);bLabel='';prog.style.strokeDashoffset=100;cue();return}
  bi=0;step();
}
function step(){
  const [label,sec,scale]=P[pattern].steps[bi];
  bLabel=label;bStepLen=sec*1000;bStepEnd=Date.now()+bStepLen;setScale(scale,sec);
  bi=(bi+1)%P[pattern].steps.length;bt=setTimeout(step,bStepLen);
}
function cue(){
  const ph=$('#phase'),sub=$('#sub');
  if(bLabel){const left=Math.max(0,bStepEnd-Date.now());ph.textContent=bLabel;sub.textContent=Math.ceil(left/1000)+'';
    prog.style.strokeDashoffset=100*(left/bStepLen)}
  else{ph.textContent=playing?soundName():'Ready when you are';sub.textContent=playing?'Playing':'Tap play to start'}
}

/* ---------- sound cards ---------- */
const box=$('#sounds');
const NOTE='<path d="M13 25.5V8.5l13-3v16"/><circle cx="9.5" cy="25.5" r="3.5"/><circle cx="22.5" cy="21.5" r="3.5"/><path d="M13 13l13-3" opacity=".5"/>';
const card=s=>`<button class="sound" data-s="${s.id}" aria-pressed="${s.id===sound}"><svg viewBox="0 0 34 34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${s.ico}</svg><b>${s.name}</b><small>${s.desc}</small>${s.badge?`<span class="badge">${s.badge}</span>`:''}${s.rm?`<span class="rm" role="button" tabindex="0" aria-label="Remove ${s.name}" data-rm="${s.id}">×</span>`:''}</button>`;
const esc=t=>t.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const mins=d=>d?(d>=3600?`${Math.floor(d/3600)} h ${Math.round(d%3600/60)} min`:`${Math.max(1,Math.round(d/60))} min`):'';
const mb=b=>(b/1048576).toFixed(b<1048576*10?1:0)+' MB';
function renderCards(){
  box.innerHTML='';
  [...new Set(SOUNDS.map(s=>s.g))].forEach(g=>{const sec=document.createElement('div');sec.className='sg';
    sec.innerHTML=`<h3>${g}</h3><div class="sounds">${SOUNDS.filter(s=>s.g===g).map(card).join('')}</div>`;box.appendChild(sec)});
  const sec=document.createElement('div');sec.className='sg';
  sec.innerHTML=`<h3>Your sounds</h3><div class="sounds">${OWN.map(t=>card({id:'own:'+t.id,name:esc(t.name),desc:[mins(t.dur),mb(t.size)].filter(Boolean).join(' · '),ico:NOTE,rm:true})).join('')}
    <label class="sound addcard" for="filePick"><svg viewBox="0 0 34 34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M17 9v16M9 17h16"/></svg><b>Add your own</b><small>${OWN.length?'MP3, M4A, WAV':'Music or sounds from your phone'}</small></label></div>
    <input type="file" id="filePick" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac" multiple hidden>`;
  box.appendChild(sec);
  $('#filePick').onchange=e=>{importFiles([...e.target.files]);e.target.value=''};
  ownNote();
}
function ownNote(){$('#ownNote').hidden=!(isIOS&&isOwn(sound))}
function selectSound(id){sound=id;store.set('sound',id);box.querySelectorAll('.sound[data-s]').forEach(c=>c.setAttribute('aria-pressed',c.dataset.s===id));ownNote()}
let rmArm=null;
box.onclick=async e=>{
  const rm=e.target.closest('[data-rm]');
  if(rm){e.preventDefault();e.stopPropagation();const id=rm.dataset.rm;
    if(rmArm!==id){rmArm=id;rm.textContent='Remove?';rm.classList.add('armed');setTimeout(()=>{if(rmArm===id){rmArm=null;rm.textContent='×';rm.classList.remove('armed')}},3000);return}
    rmArm=null;const k=id.slice(4);
    if(sound===id){pause();selectSound('brown');loadedKey=''}
    try{await db.del('data',k);await db.del('tracks',k)}catch(err){}
    if(ownUrls[k]){URL.revokeObjectURL(ownUrls[k]);delete ownUrls[k]}
    OWN=OWN.filter(t=>t.id!==k);renderCards();toast('Removed');return}
  const b=e.target.closest('.sound[data-s]');if(!b)return;
  selectSound(b.dataset.s);
  if(sound==='delta')toast('Use headphones for the binaural effect');
  if(isOwn(sound)){try{await ensureOwnUrl(sound)}catch(err){toast('That file is no longer here');return}}
  if(playing)refresh();else play()};
box.onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-rm]'))e.target.click()};

function probe(file){return new Promise(res=>{const u=URL.createObjectURL(file),a=new Audio();let done=false;
  const fin=v=>{if(done)return;done=true;URL.revokeObjectURL(u);res(v)};
  a.preload='metadata';a.onloadedmetadata=()=>fin(isFinite(a.duration)?a.duration:0);a.onerror=()=>fin(-1);setTimeout(()=>fin(0),4000);a.src=u})}
async function importFiles(files){
  if(!files.length)return;let added=0,last=null;
  try{navigator.storage?.persist?.()}catch(e){}
  for(const f of files){
    const dur=await probe(f);if(dur<0){toast(`Can't play ${f.name} on this phone`);continue}
    const id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);
    const meta={id,name:f.name.replace(/\.[^.]+$/,'').slice(0,60),size:f.size,dur,added:Date.now()};
    try{await db.put('data',{id,buf:await f.arrayBuffer(),type:f.type||'audio/mpeg'});await db.put('tracks',meta)}
    catch(e){toast(/quota/i.test(e&&e.name||'')?'Not enough space on this phone for that file':'Could not save that file');continue}
    OWN.push(meta);added++;last='own:'+id}
  if(added){renderCards();selectSound(last);toast(added>1?`Added ${added} sounds`:'Added. Tap play to listen')}
}

renderCards();
db.all('tracks').then(list=>{OWN=(list||[]).sort((a,b)=>a.added-b.added);
  if(isOwn(sound)&&!ownMeta(sound))sound='brown';renderCards();if(isOwn(sound))ensureOwnUrl(sound).catch(()=>{})})
  .catch(()=>{if(isOwn(sound)){sound='brown';renderCards()}});

/* ---------- ui ---------- */
function fmt(d){return d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}
function ui(){
  document.body.classList.toggle('playing',playing);
  $('#icoPlay').toggleAttribute('hidden',playing);$('#icoPause').toggleAttribute('hidden',!playing);
  $('#play').setAttribute('aria-label',playing?'Pause sound':'Play sound');
  pills();
}
function pills(){
  const pill=$('#pill'),hint=$('#timerHint');
  if(playing&&endAt){const left=endAt-Date.now(),m=Math.ceil(left/60000);
    pill.hidden=false;pill.textContent=left<FADE?'Fading':(m>=60?`${Math.floor(m/60)}h ${String(m%60).padStart(2,'0')}m`:`${m} min`);
    hint.textContent=`Stops at ${fmt(new Date(endAt))}`}
  else{pill.hidden=true;hint.textContent=timerMin?'Fades out over the last 3 min':'Plays until you stop it'}
}
function press(group,btn){group.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===btn))}
function selectBy(group,attr,val){const b=group.querySelector(`[data-${attr}="${val}"]`);if(b)press(group,b)}

$('#play').onclick=()=>playing?pause():play();
const volEl=$('#vol');let vt=null;
function paintRange(){volEl.style.setProperty('--p',volume+'%');$('#volVal').textContent=volume}
volEl.oninput=()=>{volume=+volEl.value;store.set('vol',volume);paintRange();
  if(volCtl)applyVol();else{clearTimeout(vt);vt=setTimeout(()=>{if(loadedKey!==keyNow())refresh()},300)}};
volEl.onchange=()=>{if(!volCtl){clearTimeout(vt);if(loadedKey!==keyNow())refresh()}};
$('#breathToggle').onclick=()=>{breathOn=!breathOn;store.set('breathOn',breathOn);breathe()};
$('#patterns').onclick=e=>{const b=e.target.closest('button');if(!b)return;press($('#patterns'),b);pattern=b.dataset.p;store.set('pattern',pattern);breathe()};
$('#timers').onclick=e=>{const b=e.target.closest('button');if(!b)return;press($('#timers'),b);timerMin=+b.dataset.m;store.set('timer',timerMin);
  fadeK=1;applyVol();if(bakeFade!==1){bakeFade=1;refresh()}if(playing)armTimer();pills()};

selectBy($('#patterns'),'p',pattern);selectBy($('#timers'),'m',timerMin);
volEl.value=volume;paintRange();
setTimeout(()=>{try{if(!isOwn(sound))get(sound)}catch(e){}},300);

/* ---------- dim screen ---------- */
let wake=null;
async function lock(){try{wake=await navigator.wakeLock?.request('screen')}catch(e){wake=null}}
const bo=$('#blackout');
$('#dim').onclick=async()=>{if(!playing)await play();bo.hidden=false;requestAnimationFrame(()=>bo.classList.add('show'));lock();
  try{await document.documentElement.requestFullscreen?.()}catch(e){}};
bo.onclick=()=>{bo.classList.remove('show');setTimeout(()=>{bo.hidden=true},reduce?0:600);try{wake&&wake.release()}catch(e){}wake=null;
  try{document.fullscreenElement&&document.exitFullscreen()}catch(e){}};
document.addEventListener('visibilitychange',()=>{if(!bo.hidden&&document.visibilityState==='visible')lock()});

/* ---------- toast ---------- */
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),2600)}

/* ---------- clock ---------- */
function tick(){const n=fmt(new Date());$('#clock').textContent=n;$('#btime').textContent=n;checkTimer();pills();
  $('#bsub').innerHTML=(playing&&endAt?`Sound until ${fmt(new Date(endAt))}<br>`:'')+'Tap to wake'}
setInterval(tick,1000);setInterval(cue,250);tick();breathe();cue();ui();

/* ---------- stars ---------- */
const cv=$('#stars'),cx=cv.getContext('2d');let stars=[],looping=false;
function size(){const d=Math.min(devicePixelRatio||1,2);cv.width=innerWidth*d;cv.height=innerHeight*d;cx.setTransform(d,0,0,d,0,0);
  const n=Math.round(innerWidth*innerHeight/9000);stars=Array.from({length:n},()=>({x:Math.random()*innerWidth,y:Math.random()*innerHeight*.85,
  r:Math.random()*1.1+.25,a:Math.random()*.5+.15,p:Math.random()*6.28,s:Math.random()*.6+.2}))}
function paint(t){cx.clearRect(0,0,innerWidth,innerHeight);
  for(const s of stars){const a=reduce?s.a:s.a*(.65+.35*Math.sin(t/1000*s.s+s.p));cx.globalAlpha=a;cx.fillStyle='#dfe4f5';cx.beginPath();cx.arc(s.x,s.y,s.r,0,6.283);cx.fill()}}
function draw(t){paint(t);if(!reduce&&bo.hidden&&!document.hidden)requestAnimationFrame(draw);else looping=false}
function startStars(){if(!looping&&!reduce){looping=true;requestAnimationFrame(draw)}}
size();addEventListener('resize',()=>{size();paint(performance.now())});paint(0);startStars();
new MutationObserver(()=>{if(bo.hidden)startStars()}).observe(bo,{attributes:true,attributeFilter:['hidden']});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&bo.hidden)startStars()});

/* ---------- offline ---------- */
if('serviceWorker' in navigator&&location.protocol==='https:'){let reloaded=false;const hadCtl=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(hadCtl&&!reloaded&&!playing){reloaded=true;location.reload()}});
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{r.update();
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')r.update().catch(()=>{})})}).catch(()=>{})}
})();
