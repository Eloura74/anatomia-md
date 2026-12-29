import { spawn } from 'node:child_process';
import { existsSync, renameSync } from 'node:fs';
import { session } from '../../tests/e2e/parcours.mjs';
const D=(process.env.FILM || './'),[,,which,still]=process.argv,FPS=30;
const clock=()=>{const real=performance.now.bind(performance),raf=window.requestAnimationFrame.bind(window);let V=null,q=[];
 performance.now=()=>V??real();window.requestAnimationFrame=f=>V===null?raf(t=>{V===null?f(t):q.push(f);}):(q.push(f),q.length);
 window.__film={start(){V=real();},step(dt){V+=dt;const c=q;q=[];for(const f of c)f(V);for(const a of document.getAnimations()){a.pause();a.currentTime=(Number(a.currentTime)||0)+dt;}}};};
const CSS=`#gpu-pill,#toast,#streaming{display:none!important}#film{position:fixed;inset:0;z-index:99;pointer-events:none;color:#fff;font-family:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif}
#film .band{position:absolute;inset:auto 0 0;height:44%;background:linear-gradient(transparent,rgba(1,4,10,.82))}#film h2{color:#fff;position:absolute;left:96px;bottom:96px;margin:0;max-width:1250px;font-weight:400;font-size:88px;line-height:1.06;letter-spacing:-.01em;text-shadow:0 2px 30px rgba(0,0,0,.6)}
#film.ui h2{font-size:72px;bottom:60px}#film.ui .band{height:30%;background:linear-gradient(transparent,rgba(1,4,10,.9) 70%)}
#film .end{position:absolute;inset:0;background:rgba(1,4,10,.5);display:grid;place-content:center;text-align:center}#film .end b{font-weight:400;font-size:190px;line-height:1;letter-spacing:-.02em}#film .end i{color:#8fd8ff}#film .end p{font-size:46px;margin:26px 0 0;color:#dbe9f3}#film .end small{position:absolute;left:0;right:0;bottom:54px;font:22px "Segoe UI",system-ui,sans-serif;color:rgba(225,236,245,.75)}#film .black{position:absolute;inset:0;background:#000}`;
const cine=(id,cam,phase)=>({level:'universite',set:async P=>{await P.evaluate(async([i,p])=>{document.body.classList.add('vitrine');window.dispatchEvent(new Event('resize'));await window.atlas.startPhysiology(i,p||0);const v=window.atlas.viewer;v.flight=null;v.cruise=null;v.scan=null;v.shared.uReveal.value=100;},[id,phase]);},cam});
const P0=[0,.84,0],mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),E=t=>t*t*(3-2*t);
const orbit=(a0,a1,r0,r1,h0,h1,t0=P0,t1=P0)=>u=>{const a=a0+(a1-a0)*u,r=r0+(r1-r0)*u,h=h0+(h1-h0)*u,T=mix(t0,t1,u);return[[T[0]+Math.sin(a)*r,h,T[2]+Math.cos(a)*r],T];};
export const S={
 a:{s:8.2,level:'universite',set:P=>P.evaluate(()=>{window.atlas.setOpening();document.querySelector('#opening small').remove();}),tick:t=>`window.atlas.openingFrame(${t})`},
 b:{s:4.6,text:'Voici le corps humain. Il marche.',shift:-.26,...cine('marche',orbit(-.55,-1.25,3.9,3.5,1.2,1.0))},
 c:{s:3.6,text:'Il court.',shift:-.22,...cine('course',orbit(-.62,-.42,3.6,3.1,.42,.5,[0,.92,0],[0,.92,0]))},
 d:{s:3.4,text:'Il joue.',shift:-.1,...cine('tir',orbit(-1.35,-1.05,4.4,4.6,1.0,1.1,[0,.86,.3],[0,.9,.6]))},
 e:{s:4.6,text:'Chaque muscle s’allume au moment où il travaille.',shift:-.3,...cine('escalier',orbit(-2.1,-1.5,3.9,3.6,1.5,1.2,[0,1,.05],[0,1,.05]))},
 f:{s:5,text:'Le cœur bat, les poumons se remplissent.',shift:-.26,...cine('vivant',orbit(.75,.2,1.5,1.25,1.32,1.28,[0,1.2,.05],[0,1.2,.05]))},
 g:{s:4.6,text:'On ouvre le corps, là où l’on veut.',shift:-.26,level:'universite',set:P=>P.evaluate(()=>{const A=window.atlas;document.body.classList.add('vitrine');window.dispatchEvent(new Event('resize'));A.preset(A.PRESETS[0]);Object.assign(A.state.clip,{axis:1,position:.985,tilt:.5,flip:false});A.refresh();A.viewer.cruise=null;A.viewer.flight=null;}),cam:orbit(.25,.8,2.5,1.9,2.0,2.05,[0,1.3,0],[0,1.2,0]),tick:(t,u)=>`window.atlas.viewer.setClip(1,${.985-.27*E(u)},false,.5)`},
 h:{s:5.6,text:'On comprend une maladie, de l’état sain au traitement.',level:'universite',set:P=>P.evaluate(async()=>{document.body.classList.add('vitrine');window.dispatchEvent(new Event('resize'));await window.atlas.startPhysiology('infarctus',1);const e=document.getElementById('physio-time');e.value=1900;e.dispatchEvent(new Event('input'));window.atlas.viewer.flight=null;}),tick:(t,u)=>`(()=>{const e=document.getElementById('physio-time');e.value=${1900+u*4300};e.dispatchEvent(new Event('input'));})()`,warm:60},
 i:{s:2.5,text:'Au primaire, on joue.',ui:1,level:'primaire',wait:9000,set:P=>P.evaluate(()=>{window.atlas.enter('os');}),at0:`window.atlas.startGame('ranger')`},
 j:{s:2.5,text:'Au collège, on enquête.',ui:1,level:'college',set:async P=>{await P.evaluate(()=>window.atlas.openLab());await P.evaluate(()=>[...document.querySelectorAll('#lab-here .seg button')][3].click());},warm:150},
 k:{s:2.8,text:'Au lycée, on expérimente.',ui:1,level:'lycee',set:P=>P.evaluate(()=>window.atlas.openBench('reflexe')),warm:40,at0:`document.getElementById('reflex-tap').click()`,rate:1.5},
 l:{s:2.7,text:'À l’université, on approfondit.',ui:1,level:'universite',set:P=>P.evaluate(()=>window.atlas.startPhysiology('cerveau',0)),warm:40},
 m:{s:6.6,end:1,...cine('marche',orbit(.35,-.15,5.2,4.1,1.0,.95,[0,.9,0],[0,.9,0]))},
};
async function film(k){const c=S[k],s=await session({width:1920,height:1080}),P=s.page;
 await P.addInitScript(clock);
 await P.addInitScript(l=>{for(const [k,v] of [['anatomia.intro','1'],['anatomia.tutoriel','{"vu":1}'],['anatomia.voix','{"sound":false}'],['anatomia.prefs',JSON.stringify({quality:'haute',still:'simple',level:l})]])localStorage.setItem(k,v);try{sessionStorage.setItem('anatomia.ouverture','1')}catch{}},c.level);
 await s.load();await P.waitForFunction(()=>!window.atlas.viewer.loading&&window.atlas.viewer.lightened);if(c.wait)await P.waitForTimeout(c.wait);
 await P.addStyleTag({content:CSS});
 await P.evaluate(async c=>{const d=document.createElement('div');d.id='film';if(c.ui)d.className='ui';d.innerHTML=(c.text?'<div class="band"></div><h2></h2>':'')+(c.end?'<div class="end"><b>Anatomia <i>MD</i></b><p>L’anatomie, du primaire à l’université</p><small>Modèles : BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japon · Voix de synthèse · Outil pédagogique, non relu par un professionnel de santé</small></div>':'')+'<div class="black" style="opacity:0"></div>';if(c.text)d.querySelector('h2').textContent=c.text;document.body.append(d);},{text:c.text,end:c.end,ui:c.ui});
 await c.set(P);await P.waitForTimeout(800);
 await P.evaluate(sh=>{window.atlas.viewer.shift(sh||0,0);window.__film.start();},c.shift).catch(()=>{});
 if(c.end||c.cam)await P.evaluate(()=>{});
 await P.waitForTimeout(300);
 for(let i=0;i<(c.warm||4);i++)await P.evaluate(()=>window.__film.step(1000/30));
 if(c.at0)await P.evaluate(c.at0);
 const n=Math.round(c.s*FPS);let ff;const out=`${D}${k}.mp4`,tmp=`${D}${k}.part.mp4`;
 if(!still){ff=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-r','30','-video_track_timescale','15360',tmp],{stdio:['pipe','inherit','inherit']});}
 const list=still?still.split(',').map(x=>Math.round(Number(x)*FPS)):[...Array(n).keys()];let done=0;
 for(let i=0;i<n;i++){const t=i/FPS,u=i/(n-1);if(still&&i>Math.max(...list))break;
  const cam=c.cam?.(E(u)),tick=c.tick?.(t,u)||'';
  await P.evaluate(([cam,tick,t,s,rate,k])=>{const v=window.atlas.viewer;if(cam){v.flight=null;v.camera.position.set(...cam[0]);v.controls.target.set(...cam[1]);v.invalidate();}if(tick){(0,eval)(tick);v.invalidate();}
   window.__film.step(1000/30*(rate||1));
   const E=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)},f=document.getElementById('film'),h=f.querySelector('h2'),e=f.querySelector('.end'),b=f.querySelector('.black');
   if(h){const a=E((t-.15)/.5);h.style.opacity=a;h.style.transform='translateY('+(1-a)*26+'px)';}
   if(e){e.style.opacity=E((t-.5)/.9);e.querySelector('b').style.letterSpacing=(.08*(1-E((t-.5)/1.6))-.02)+'em';e.querySelector('p').style.opacity=E((t-1.5)/.8);}
   b.style.opacity=k==='m'?E((t-s+.7)/.6):k==='a'?1-E(t/.5):Math.max(1-E((t+.05)/.18),0)*.55;},[cam,tick,t,c.s,c.rate,k]);
  if(!still||list.includes(i)){const img=await P.screenshot({type:'jpeg',quality:92});if(still){(await import('node:fs')).writeFileSync(`${D}t-${k}${done++}.jpg`,img);}else if(!ff.stdin.write(img))await new Promise(r=>ff.stdin.once('drain',r));}}
 if(ff){ff.stdin.end();const code=await new Promise(r=>ff.on('close',r));if(code===0)renameSync(tmp,out);}
 console.log(k,n,s.errors.slice(0,3));await s.close();}
for(const k of which.split('')){if(!still&&existsSync(`${D}${k}.mp4`))continue;const t=Date.now();await film(k);console.log('  ',Math.round((Date.now()-t)/1000),'s');}
