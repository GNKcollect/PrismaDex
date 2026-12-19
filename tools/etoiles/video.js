/* Passe une vraie vidéo (jamais dans le dépôt) dans docs/etoiles.js.
   node tools/etoiles/video.js <vidéo> <x,y,l,h de l'écran GBA dans la vidéo | auto> [--dbg=sortie.json] [--persp=x0,y0,x1,y1,x2,y2,x3,y3]
   --persp : 4 coins de l'écran filmé (haut gauche, haut droit, bas gauche, bas droit), redressé avant la découpe (mettre alors « auto »).
   ffmpeg découpe l'écran, le ramène à 240 × 160, puis la zone de l'adversaire (x 112-240, y 0-88) va au moteur.
   Affiche chaque événement (1 = soupçon, 2 = reconnu) avec son heure dans la vidéo. */
const {spawn,execFileSync}=require('child_process'),fs=require('fs');
const ET=require('../../docs/etoiles.js');
const A=process.argv.slice(2).filter(a=>!a.startsWith('--')),FL=process.argv.slice(2).filter(a=>a.startsWith('--'));
const V=A[0],CR=A[1]||'auto',DBG=(FL.find(a=>a.startsWith('--dbg='))||'').slice(6),PV=(FL.find(a=>a.startsWith('--persp='))||'').slice(8);
const info=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,r_frame_rate','-of','json',V]).toString()).streams[0];
const [fn,fd]=info.r_frame_rate.split('/').map(Number),FPS=fn/fd;
const c=CR==='auto'?[0,0,info.width,info.height]:CR.split(',').map(Number);
const PRK=(FL.find(a=>a.startsWith('--pro='))||'--pro=g3').slice(6),PR=ET.PRO[PRK],W=(PR.scr||[240,160])[0],H=(PR.scr||[240,160])[1],FS=W*H*4,bx=PR.box,OW=bx[2],OH=bx[3];
const p=spawn('ffmpeg',['-v','error','-i',V,'-vf',(PV?`perspective=${PV.split(',').map((v,i)=>(i%2?'y':'x')+(i>>1)+'='+v).join(':')},`:'')+`crop=${c[2]}:${c[3]}:${c[0]}:${c[1]},scale=${W}:${H}:flags=area`,'-f','rawvideo','-pix_fmt','rgba','-']);
const st=ET.make(PRK),z=new Uint8ClampedArray(OW*OH*4),E=[],TM=[],D=[];let buf=Buffer.alloc(0),k=0;
p.stdout.on('data',d=>{buf=Buffer.concat([buf,d]);while(buf.length>=FS){const f=buf.subarray(0,FS);
  for(let y=0;y<OH;y++)f.copy(Buffer.from(z.buffer),y*OW*4,((y+bx[1])*W+bx[0])*4,((y+bx[1])*W+bx[0]+OW)*4);
  const t=k*1000/FPS;if(DBG)st.dbg={};const r=ET.feed(st,z,OW,OH,t);TM.push(r.ms);
  if(DBG&&st.dbg)D.push({t,n:r.n,busy:r.busy,b:(st.dbg.blobs||[]).map(b=>[+b.x.toFixed(1),+b.y.toFixed(1),b.s])});
  if(r.ev){const e=Object.assign({tv:t},r.ev);delete e.m;E.push(e)}buf=buf.subarray(FS);k++}});
const mm=s=>{s/=1000;return Math.floor(s/60)+':'+(s%60).toFixed(2).padStart(5,'0')};
p.on('close',()=>{TM.sort((a,b)=>a-b);
  console.log(`${k} images à ${FPS.toFixed(2)} i/s, calcul médian ${TM[k>>1].toFixed(2)} ms, 99 % ${TM[Math.floor(k*.99)].toFixed(2)} ms, max ${TM[k-1].toFixed(1)} ms`);
  E.forEach(e=>console.log(`${e.lvl===2?'RECONNU':'soupçon'}  1re étoile ${mm(e.t0)}  vu à ${mm(e.tv)}  centre (${e.x|0},${e.y|0})`+Object.entries(e).filter(([k])=>!['lvl','t0','tv','x','y','t'].includes(k)).map(([k,v])=>` ${k}=${typeof v=='number'?+v.toFixed(2):v}`).join('')));
  if(!E.length)console.log('aucun événement');if(DBG)fs.writeFileSync(DBG,JSON.stringify({E,D}))});
