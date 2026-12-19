/* Passe des combats fabriqués (synth.py) dans docs/etoiles.js et compte : shiny adverses trouvés, ratés,
   fausses alertes (dont shiny du joueur), délai, temps de calcul.
   node tools/etoiles/run.js [nombre=400] [graine=1] [cas=tout] [--detail]
   4 fabricants en parallèle. Résultat aussi écrit dans tools/etoiles/resultats.json si --save. */
const {spawn}=require('child_process'),path=require('path'),fs=require('fs');
const ET=require(process.env.ETJS||'../../docs/etoiles.js');
const A=process.argv.slice(2).filter(a=>!a.startsWith('--')),FL=process.argv.slice(2).filter(a=>a.startsWith('--'));
const N=+(A[0]||400),S0=+(A[1]||1),KIND=A[2]||'tout',DET=FL.includes('--detail'),PRK=(FL.find(a=>a.startsWith('--pro='))||'--pro=g3').slice(6),OW=ET.PRO[PRK].box[2],OH=ET.PRO[PRK].box[3],FS=OW*OH*4,
  SY=PRK==='g2'?'synth2.py':'synth.py',XA=FL.includes('--webcam')?['--webcam']:[];
const CAL=FL.includes('--cal'),P=Math.min(4,N),R=[],TM=[];
function job(s0,n){return new Promise(res=>{const p=spawn('python3',[path.join(__dirname,SY),String(s0),String(n),KIND,...XA],{cwd:__dirname});
  let buf=Buffer.alloc(0),head=null,st=null,got=0,out=[];p.stderr.on('data',d=>process.stderr.write(d));
  p.stdout.on('data',d=>{buf=Buffer.concat([buf,d]);for(;;){
    if(!head){const i=buf.indexOf(10);if(i<0)break;head=JSON.parse(buf.slice(0,i).toString());buf=buf.slice(i+1);st=ET.make(PRK,CAL?{cal:1}:{});got=0;head.E=[];continue}
    if(got===head.n){fin(head);head=null;continue}
    if(buf.length<8+FS)break;const t=buf.readDoubleLE(0),px=new Uint8ClampedArray(buf.buffer.slice(buf.byteOffset+8,buf.byteOffset+8+FS));buf=buf.slice(8+FS);
    const r=ET.feed(st,px,OW,OH,t);TM.push(r.ms);if(r.ev)head.E.push(Object.assign({tr:t},r.ev));got++}
    if(head&&got===head.n){fin(head);head=null}});
  const fin=h=>{if(CAL)h.E=st.ev.map(e=>Object.assign({},e));delete h.E.m;h.E.forEach(e=>delete e.m);R.push(h)};
  p.on('close',()=>res())})}
function score(h){const o={hit:0,sus:0,miss:0,fp:0,fps:0,fpp:0,lat:null};
  h.T.forEach(T=>{const m=h.E.filter(e=>Math.abs(e.t0-T.t)<150&&Math.hypot(e.x-T.x,e.y-T.y)<14);
    const s=m.find(e=>e.lvl===2);if(s){o.hit++;o.lat=s.t-T.t}else if(m.length)o.sus++;else o.miss++;m.forEach(e=>e.ok=1)});
  h.E.forEach(e=>{if(!e.ok&&h.P.some(p=>Math.abs(p.t-e.t0)<300))e.pl=1});
  h.E.filter(e=>!e.ok).forEach(e=>{if(e.lvl===2){o.fp++;if(h.P.length)o.fpp++}else o.fps++});return o}
(async()=>{const per=Math.ceil(N/P),J=[],SL=FL.find(a=>a.startsWith('--seeds='));
  if(SL){const L=SL.slice(8).split(',').map(Number);for(let i=0;i<P;i++)J.push((async()=>{for(let k=i;k<L.length;k+=P)await job(L[k],1)})())}
  else for(let i=0;i<P;i++){const n=Math.min(per,N-i*per);if(n>0)J.push(job(S0+i*per,n))}
  const t0=Date.now();await Promise.all(J);
  const tot={clips:R.length,shinyAdv:0,hit:0,sus:0,miss:0,sansShiny:0,fp:0,fpSoupcon:0,joueur:0,fpJoueur:0,lat:[]},byCam={},byKind={};
  R.forEach(h=>{const o=score(h);h.o=o;tot.shinyAdv+=h.T.length;tot.hit+=o.hit;tot.sus+=o.sus;tot.miss+=o.miss;if(!h.T.length)tot.sansShiny++;tot.fp+=o.fp;tot.fpSoupcon+=o.fps;
    if(h.P.length){tot.joueur++;tot.fpJoueur+=o.fpp}if(o.lat!=null)tot.lat.push(o.lat);
    for(const [k,M] of [[h.cam,byCam],[h.kind,byKind]]){const b=M[k]=M[k]||{n:0,adv:0,hit:0,sus:0,miss:0,fp:0,fps:0};b.n++;b.adv+=h.T.length;b.hit+=o.hit;b.sus+=o.sus;b.miss+=o.miss;b.fp+=o.fp;b.fps+=o.fps}});
  const q=(a,p)=>{const s=a.slice().sort((x,y)=>x-y);return s.length?Math.round(s[Math.min(s.length-1,Math.floor(p*s.length))]*100)/100:null};
  const res={clips:tot.clips,'shiny adverses':tot.shinyAdv,'reconnus':tot.hit,'seulement soupçon':tot.sus,'ratés':tot.miss,
    'taux de réussite %':tot.shinyAdv?Math.round(1000*tot.hit/tot.shinyAdv)/10:null,
    'fausses alertes (reconnu)':tot.fp,'faux soupçons':tot.fpSoupcon,'combats':tot.clips,'fausses alertes /1000 combats':Math.round(1000*tot.fp/tot.clips),
    'combats avec shiny du joueur':tot.joueur,'fausses alertes shiny du joueur':tot.fpJoueur,
    'délai médian ms':q(tot.lat,.5),'délai 90 % ms':q(tot.lat,.9),'calcul par image médian ms':q(TM,.5),'calcul 95 % ms':q(TM,.95),'calcul max ms':q(TM,1),
    'par caméra':byCam,'par cas':byKind,'durée s':Math.round((Date.now()-t0)/1000)};
  console.log(JSON.stringify(res,null,1));
  if(DET)R.filter(h=>h.o.miss||h.o.sus||h.o.fp||(FL.includes("--fps")&&h.o.fps)).forEach(h=>console.log(JSON.stringify({seed:h.seed,kind:h.kind,ev:h.ev,dir:h.dir,cam:h.cam,fps:h.fps,blur:h.blur,jq:h.jq,bg:h.bg,o:h.o,T:h.T.map(T=>Math.round(T.t)),E:h.E.map(e=>({lvl:e.lvl,ord:e.ord,dx:e.x,dy:e.y,t0:Math.round(e.t0),x:e.x,y:e.y,s:e.s,nS:e.nS,nF:e.nF,cov:Math.round(e.cov*100)/100,pr:Math.round(e.pr*100)/100,pre:e.pre,gr:e.gr,big:e.big}))})));
  const dp=FL.find(a=>a.startsWith('--dump='));if(dp)fs.writeFileSync(dp.slice(7),JSON.stringify(R.map(h=>({seed:h.seed,kind:h.kind,cam:h.cam,fps:h.fps,blur:h.blur,T:h.T,P:h.P,E:h.E}))));
  if(FL.includes('--save'))fs.writeFileSync(path.join(__dirname,PRK==='g3'?'resultats.json':'resultats-'+PRK+'.json'),JSON.stringify(res,null,1)+'\n')})();
