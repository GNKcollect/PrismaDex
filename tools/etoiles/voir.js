/* Montre ce que le moteur voit sur un combat fabriqué : node voir.js <graine> [cas] → planche PNG dans le dossier donné en 3e argument.
   Taches vues (cercles blancs), étoiles du modèle à l'endroit trouvé (croix orange), événements. Sert à comprendre un raté. */
const {execFileSync}=require('child_process'),fs=require('fs'),path=require('path');const ET=require('../../docs/etoiles.js');
const seed=process.argv[2]||'1',kind=process.argv[3]||'tout',out=process.argv[4]||'.';
const B=execFileSync('python3',[path.join(__dirname,'synth.py'),seed,'1',kind],{maxBuffer:1<<30,cwd:__dirname});
const i=B.indexOf(10),h=JSON.parse(B.slice(0,i).toString());let o=i+1;const st=ET.make('g3'),F=[];
for(let k=0;k<h.n;k++){const t=B.readDoubleLE(o),px=new Uint8ClampedArray(B.slice(o+8,o+8+128*88*4));o+=8+128*88*4;const r=ET.feed(st,px,128,88,t);
  F.push({t,b:st.dbg.blobs.map(b=>[b.x,b.y,b.a]),busy:r.busy,ev:r.ev?{lvl:r.ev.lvl,x:r.ev.x,y:r.ev.y,s:r.ev.s,t0:r.ev.t0,nS:r.ev.nS,cov:r.ev.cov,pr:r.ev.pr}:null,T:st.dbg.T?{x:st.dbg.T.x,y:st.dbg.T.y,s:st.dbg.T.s,t0:st.dbg.T.t0,lvl:st.dbg.T.lvl,sc:st.dbg.T.sc}:null})}
fs.writeFileSync(path.join(out,'voir_'+seed+'.json'),JSON.stringify({h,F}));
execFileSync('python3',[path.join(__dirname,'voir.py'),seed,kind,out],{cwd:__dirname,stdio:'inherit'});
