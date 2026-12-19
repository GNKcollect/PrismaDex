/* PrismaDex – repérage des étoiles du shiny ADVERSE (Détection auto, en essai sur la branche test).
   Moteur seul : pas de page, pas de réseau, rien d'enregistré. La page lui donne, à chaque image de la vidéo,
   la zone de l'adversaire réduite à la taille de l'écran du jeu (1 case = 1 pixel de la console) et l'heure de l'image.
   Il ne touche jamais au compteur : il rend au plus un « événement » (1 = soupçon, 2 = étoiles du shiny reconnues).
   Testé sans vraie console par tools/etoiles (combats fabriqués, voir tools/etoiles/README.md).

   Modèle de l'animation (3e génération : Rubis, Saphir, Émeraude, Rouge Feu, Vert Feuille, même code dans les 5 jeux) :
   valeurs lues dans le code décompilé pret/pokeemerald et pret/pokefirered (TryShinyAnimation), rien n'est recopié.
   2 groupes de 5 étoiles autour d'un point FIXE de l'écran (176, 40 pour l'adversaire en combat simple), une étoile
   toutes les 4 images (1 grande, 3 moyennes, 1 petite) : groupe 1 = cercle de rayon 24 (12/256 de tour par image,
   21 images), groupe 2 = diagonale de (−32, +32) vers (+32, −32), 5 px par image après 4 images cachées. Le tout dure
   ~38 images (0,64 s). Les étoiles du Pokémon du joueur tournent autour de (72, 80) : hors de la zone lue.

   Méthode : 1) chaque image : taches dorées (rouge − bleu) plus vives que leur voisinage ET qui n'étaient pas là
   0,15 à 0,65 s avant (le décor, le Pokémon immobile, les barres de PV ne comptent pas) ; 2) toutes les ~66 ms :
   vote (centre, taille, instant de départ) : chaque tache « vote » pour les centres qui l'expliqueraient avec chacune
   des étoiles du modèle ; le meilleur centre est vérifié (étoiles différentes retrouvées, les 2 groupes, plusieurs
   images, part des étoiles attendues vraiment vues). Le score n'est pas une probabilité. */
(function(G){'use strict';
const RATE=59.7275,TAU=Math.PI*2;
const PRO={
  g3:{nm:'Rubis, Saphir, Émeraude, Rouge Feu, Vert Feuille',
    box:[112,0,128,88],                 // partie de l'écran (240×160) lue : x, y, largeur, hauteur
    cen:[[176,40],[200,40],[152,32]],    // centres des étoiles de l'adversaire : combat simple, puis les 2 adversaires d'un combat double
    pl:[[72,80],[32,80],[90,88]],        // centres côté joueur (jamais lus : hors de la zone)
    F:38,                                // durée en images
    big:96,                              // surface de la grande étoile (px du jeu), moyenne ≈ 20, petite ≈ 5
    st(f,o){let k=0;for(let i=0;i<5;i++){const cl=i?(i<4?1:0):2,a=f-4*i;
      if(a>=1&&a<22){const p=12*Math.floor(a-1)*TAU/256;o[k++]=24*Math.sin(p);o[k++]=24*Math.cos(p);o[k++]=cl;o[k++]=i}
      if(a>=5&&a<17){const q=Math.floor(a-4);o[k++]=-32+5*q;o[k++]=32-5*q;o[k++]=cl;o[k++]=5+i}}
      return k}}
};
const DEF={T0:26,kS:5,tol:5,ev:66,sc:[.92,1,1.08],cr:12,win:1700,vw:950,mb:14,stp:2.5,stt:100};
const SB=new Float64Array(80);
// poids d'une tache de surface a (px du jeu) pour une étoile de classe cl (2 grande, 1 moyenne, 0 petite)
const wt=(cl,a)=>cl===2?(a>=28?1:a>=10?.5:.15):cl===1?(a>=3&&a<=45?1:a<3?.5:.25):(a<=25?.6:.15);

function make(k,o){const P=PRO[k];if(!P)return null;return{P,o:Object.assign({},DEF,o||{}),H:[],B:[],Fr:[],le:-1e9,ev:[],dbg:null,w:0,h:0,tm:[]}}
function reset(S){S.ub=-1e9;S.H=[];S.B=[];S.Fr=[];S.ev=[];S.dbg=null;S.le=-1e9}

// maximum sur un carré de côté 2r+1 (deux passes)
function dil(a,w,h,r,S){const o=new Int16Array(a.length),tm=S.dt&&S.dt.length===a.length?S.dt:(S.dt=new Int16Array(a.length));
  for(let y=0;y<h;y++){const q=y*w;for(let x=0;x<w;x++){let m=-999;for(let d=Math.max(0,x-r),e=Math.min(w-1,x+r);d<=e;d++)if(a[q+d]>m)m=a[q+d];tm[q+x]=m}}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=-999;for(let d=Math.max(0,y-r),e=Math.min(h-1,y+r);d<=e;d++){const v=tm[d*w+x];if(v>m)m=v}o[y*w+x]=m}return o}
// moyenne sur un carré de côté 2r+1 (image intégrale I, bords rognés)
function boxm(a,w,h,r,o,I){const W1=w+1;for(let x=0;x<=w;x++)I[x]=0;
  for(let y=0;y<h;y++){let s=0;const r1=(y+1)*W1,r0=y*W1,q=y*w;I[r1]=0;for(let x=0;x<w;x++){s+=a[q+x];I[r1+x+1]=I[r0+x+1]+s}}
  for(let y=0;y<h;y++){const y0=Math.max(0,y-r),y1=Math.min(h,y+r+1),q=y*w;for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1);
    o[q+x]=(I[y1*W1+x1]-I[y0*W1+x1]-I[y1*W1+x0]+I[y0*W1+x0])/((y1-y0)*(x1-x0))}}}

/* Une image : px = pixels RGBA de la zone (w×h), t = heure de l'image en ms (heure de la vidéo de préférence).
   Rend {n : taches vues, busy : image ignorée (flash, changement d'écran), ev : événement ou null, ms : temps de calcul}. */
function feed(S,px,w,h,t){const T0=nowMs(),P=S.P,o=S.o,n=w*h;
  if(S.w!==w||S.h!==h){reset(S);S.w=w;S.h=h;S.W={c:new Float32Array(n),l:new Float32Array(n),mc:new Float32Array(n),ml:new Float32Array(n),I:new Float64Array((w+1)*(h+1)),m:new Int32Array(n),q:new Int32Array(n)}}
  const W=S.W,kx=P.box[2]/w,ky=P.box[3]/h,ka=kx*ky;
  if(S.Fr.length&&t<=S.Fr[S.Fr.length-1].t){reset(S)}// heure qui recule (vidéo relue, source changée) : on repart à zéro
  const c=new Int16Array(n),L=new Uint16Array(n);let sl=0;
  for(let i=0,j=0;i<n;i++,j+=4){const R=px[j],Gg=px[j+1],B=px[j+2];c[i]=R-B;W.c[i]=R-B;const l=R+Gg+B;W.l[i]=l;L[i]=l;sl+=l}
  const mL=sl/n;
  // images de comparaison : 0,15 à 0,65 s avant (3 au plus, réparties)
  const old=S.H.filter(f=>t-f.t>=150&&t-f.t<=650);
  const ML=S.H.slice(-5).map(f=>f.mL).sort((a,b)=>a-b),mLr=ML.length?ML[ML.length>>1]:mL;
  // écran qui bouge (décor qui glisse à l'entrée en combat, changement d'écran, flash) : on attend qu'il soit calme
  // depuis au moins 0,65 s, sinon les images de comparaison sont fausses et des taches apparaissent partout
  let ch=0;const pv=S.H.filter(f=>t-f.t>=60).pop();if(pv){for(let i=0;i<n;i+=2)if(Math.abs(L[i]-pv.L[i])>45)ch++;ch/=n/2}
  if(Math.abs(mL-mLr)>70||ch>.2)S.ub=t;
  let busy=t-(S.ub??-1e9)<650,blobs=[];
  // version « élargie » (maximum à 2 px du jeu près) : un bord orange qui bouge un peu (Pokémon qui rebondit) n'est pas une tache nouvelle
  const cd=dil(c,w,h,Math.max(1,Math.round(2/kx)),S);
  S.H.push({t,c:cd,L,mL});while(S.H.length&&t-S.H[0].t>800)S.H.shift();
  if(!busy&&old.length>=2){
    const R=[old[0],old[old.length>>1],old[old.length-1]].filter((f,i,a)=>a.indexOf(f)===i).map(f=>f.c);
    const r=Math.max(2,Math.round(6/kx));boxm(W.c,w,h,r,W.mc,W.I);boxm(W.l,w,h,r,W.ml,W.I);
    // bruit de l'image (écart médian au voisinage) → seuil
    const hs=new Uint32Array(256);let ns=0;for(let i=0;i<n;i+=3){const d=Math.min(255,Math.abs(Math.round(W.c[i]-W.mc[i])));hs[d]++;ns++}
    let acc=0,md=0;for(;md<256;md++){acc+=hs[md];if(acc*2>=ns)break}
    const T=Math.max(o.T0,o.kS*1.4826*md),m=W.m;let cnt=0;
    for(let i=0;i<n;i++){m[i]=0;if(W.c[i]-W.mc[i]<=T||W.l[i]<W.ml[i]-20)continue;
      let ref;if(R.length===3){const a=R[0][i],b=R[1][i],d=R[2][i];ref=Math.max(Math.min(a,b),Math.min(Math.max(a,b),d))}else ref=Math.max(R[0][i],R[R.length-1][i]);
      if(c[i]-ref>T*.8){m[i]=1;cnt++}}
    if(cnt>n*.15)busy=true;
    else if(cnt){// taches (voisins haut, bas, gauche, droite)
      const q=W.q;for(let i=0;i<n;i++){if(m[i]!==1)continue;let top=0,a=0,sx=0,sy=0,sv=0;q[top++]=i;m[i]=2;
        while(top){const j=q[--top],x=j%w,y=(j-x)/w;a++;sx+=x;sy+=y;sv+=W.c[j]-W.mc[j];
          if(x>0&&m[j-1]===1){m[j-1]=2;q[top++]=j-1}if(x<w-1&&m[j+1]===1){m[j+1]=2;q[top++]=j+1}
          if(y>0&&m[j-w]===1){m[j-w]=2;q[top++]=j-w}if(y<h-1&&m[j+w]===1){m[j+w]=2;q[top++]=j+w}}
        const A=a*ka;if(A<.8||A>300)continue;
        blobs.push({t,x:P.box[0]+(sx/a+.5)*kx,y:P.box[1]+(sy/a+.5)*ky,a:A,s:sv})}
      // morceaux d'une même étoile (sur fond jaune, seul son bord orange ressort) : réunis s'ils sont à moins de 5 px du jeu
      for(let i=0;i<blobs.length;i++)for(let j=i+1;j<blobs.length;j++){const a=blobs[i],b=blobs[j];if(Math.hypot(a.x-b.x,a.y-b.y)<5){const A=a.a+b.a;
        a.x=(a.x*a.a+b.x*b.a)/A;a.y=(a.y*a.a+b.y*b.a)/A;a.a=A;a.s+=b.s;blobs.splice(j,1);j=i}}
      if(blobs.length>o.mb){blobs.sort((u,v)=>v.s-u.s);blobs.length=o.mb}}}
  // tache immobile : une étoile avance d'au moins 5 px du jeu par image. Une tache restée au même endroit
  // dans toutes les images des 100 dernières ms (Pokémon adverse qui prend ses couleurs en début de combat,
  // reflet) n'est pas une étoile : elle est retirée, avec ses copies des images d'avant.
  if(blobs.length&&S.Fr.length){const keep=[],gone=new Set();
    for(const b of blobs){let t1=t,M=[],nb=0;
      for(let k=S.Fr.length-1;k>=0&&t-S.Fr[k].t<=400;k--){const f=S.Fr[k];if(!f.b){nb=f.busy;break}
        const m=f.b.find(u=>Math.hypot(u.x-b.x,u.y-b.y)<o.stp);if(!m)break;M.push(m);t1=f.t}
      // juste après un écran agité (entrée en combat), on ne sait pas depuis quand la tache est là :
      // 2 images de suite au même endroit suffisent (une étoile avance de 5 px par image)
      if(t-t1>=o.stt||(nb&&M.length)){gone.add(b);M.forEach(m=>gone.add(m))}else keep.push(b)}
    if(gone.size)S.B=S.B.filter(u=>!gone.has(u));
    S.ns=(S.ns||0)+blobs.length-keep.length;S.Fr.push({t,busy,b:blobs});blobs=keep}
  else S.Fr.push({t,busy,b:busy?null:blobs});
  blobs.forEach(b=>S.B.push(b));
  while(S.Fr.length&&t-S.Fr[0].t>o.win)S.Fr.shift();while(S.B.length&&t-S.B[0].t>o.win)S.B.shift();
  let ev=null;
  if(t-S.le>=o.ev&&S.B.some(b=>b.t>S.le&&t-b.t<700)&&S.B.length>=4){S.le=t;ev=evalH(S,t)}
  const ms=nowMs()-T0;S.tm.push(ms);if(S.tm.length>300)S.tm.shift();
  S.dbg={t,blobs,busy,T:S.dbg&&S.dbg.T};
  return{n:blobs.length,busy,ev,ms}}

const nowMs=()=>typeof performance!=='undefined'?performance.now():Date.now();

// vote : pour chaque instant de départ τ0 et chaque taille s, chaque tache vote pour les centres qui l'expliquent
function evalH(S,t){const P=S.P,o=S.o,B=S.B,bx=P.box,BW=2,gw=Math.ceil(bx[2]/BW)+1,gh=Math.ceil(bx[3]/BW)+1;
  const A=S.A||(S.A=new Float32Array(gw*gh)),U=S.U||(S.U=new Int32Array(gw*gh));let best=[];
  const df=1000/RATE;
  const Bv=B.filter(b=>t-b.t<=o.vw);
  for(let t0=t-o.vw;t0<=t-100;t0+=df){
    const Bs=Bv.filter(b=>{const f=(b.t-t0)*RATE/1000;return f>=1&&f<P.F});if(Bs.length<3)continue;
    for(const s of o.sc){let nu=0;
      for(const b of Bs){const f=(b.t-t0)*RATE/1000,k=P.st(f,SB),aa=b.a/(s*s);
        for(let j=0;j<k;j+=4){const cx=b.x-s*SB[j],cy=b.y-s*SB[j+1];
          if(!P.cen.some(E=>Math.abs(cx-E[0])<=o.cr&&Math.abs(cy-E[1])<=o.cr))continue;
          const gx=Math.round((cx-bx[0])/BW),gy=Math.round((cy-bx[1])/BW);if(gx<0||gy<0||gx>=gw||gy>=gh)continue;
          const g=gy*gw+gx;if(!A[g])U[nu++]=g;A[g]+=wt(SB[j+2],aa)}}
      for(let u=0;u<nu;u++){const g=U[u],gx=g%gw,gy=(g-gx)/gw;let v=0;
        for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const X=gx+dx,Y=gy+dy;if(X>=0&&Y>=0&&X<gw&&Y<gh)v+=A[Y*gw+X]}
        if(v>=2.5&&(best.length<6||v>best[best.length-1].v)){best.push({v,t0,s,x:bx[0]+gx*BW,y:bx[1]+gy*BW});best.sort((a,b)=>b.v-a.v);if(best.length>6)best.length=6}}
      for(let u=0;u<nu;u++)A[U[u]]=0}}
  S.byT=new Map();S.B.forEach(b=>{const L=S.byT.get(b.t);if(L)L.push(b);else S.byT.set(b.t,[b])});
  // les étoiles se suivent sur le même chemin : départ décalé de 4 ou 8 images = presque la même image ; on vérifie
  // aussi ces voisins (et ±1 image, ±4 % de taille) et on garde le meilleur (la grande étoile ouvre la marche)
  let top=null;const sn=new Set(),tryH=K=>{const key=Math.round(K.t0/df)+'|'+K.s.toFixed(2)+'|'+K.x+'|'+K.y;if(sn.has(key))return;sn.add(key);
    const r=verify(S,K);if(!top||r.sc>top.sc)top=r};
  for(const H of best.slice(0,4))for(const d of [0,-8,-4,4,8])tryH({x:H.x,y:H.y,s:H.s,t0:H.t0+d*df});
  if(top){const H0={x:top.x,y:top.y,s:top.s,t0:top.t0};for(const d of [-1,0,1])for(const ds of [-.04,0,.04])tryH({x:H0.x,y:H0.y,s:H0.s+ds,t0:H0.t0+d*df})}
  if(S.dbg)S.dbg.T=top;if(!top||!(top.lvl||S.o.cal))return null;
  // un seul événement par animation ; un soupçon peut devenir « reconnu » ; un autre shiny plus tard = nouvel événement
  const same=S.ev.find(e=>Math.abs(e.t0-top.t0)<300&&Math.hypot(e.x-top.x,e.y-top.y)<20);
  if(S.o.cal){if(!top.cand)return null;if(same){if(top.sc>same.sc)Object.assign(same,top);return null}S.ev.push(Object.assign({},top,{t}));return null}
  if(same){if(top.lvl>same.lvl){Object.assign(same,top,{t:t,up:1});return Object.assign({},same)}return null}
  const e=Object.assign({},top,{t});S.ev.push(e);if(S.ev.length>20)S.ev.shift();return Object.assign({},e)}

// vérifie une hypothèse (centre x,y ; taille s ; départ t0)
function verify(S,H){const P=S.P,o=S.o,tol=o.tol*Math.max(1,H.s),bx=P.box,stars=new Set(),fr=new Set(),gr=new Set(),M=[];let big=0;
  const byT=S.byT;
  let nb=0,nx=0;
  byT.forEach((L,ft)=>{const f=(ft-H.t0)*RATE/1000;if(f<1||f>=P.F)return;const k=P.st(f,SB);
    for(const b of L){let bd=1e9,bj=-1;for(let j=0;j<k;j+=4){const d=Math.hypot(b.x-H.x-H.s*SB[j],b.y-H.y-H.s*SB[j+1]);if(d<bd){bd=d;bj=j}}
      if(Math.hypot(b.x-H.x,b.y-H.y)<=44*H.s){nb++;if(bd<=2*tol)nx++}if(bd>tol)bj=-1;
      if(bj>=0&&wt(SB[bj+2],b.a/(H.s*H.s))>=.5){const id=SB[bj+3];stars.add(id);fr.add(ft);gr.add(id<5?0:1);if(SB[bj+2]===2)big|=id<5?1:2;M.push(b)}}});
  // étoiles grandes et moyennes attendues dans la zone, image par image : combien ont vraiment été vues ?
  let E=0,Mm=0;S.Fr.forEach(F=>{if(F.busy)return;const f=(F.t-H.t0)*RATE/1000;if(f<1.5||f>=P.F-1)return;const k=P.st(f,SB),L=byT.get(F.t)||[];
    for(let j=0;j<k;j+=4){if(SB[j+2]<1)continue;const X=H.x+H.s*SB[j],Y=H.y+H.s*SB[j+1];if(X<bx[0]+4||Y<bx[1]+4||X>bx[0]+bx[2]-4||Y>bx[1]+bx[3]-4)continue;E++;
      if(L.some(b=>Math.hypot(b.x-X,b.y-Y)<=tol))Mm++}});
  // part des taches autour du centre qui sont sur le trajet prévu (à 2 × tol près) : un décor agité ou une attaque en donnent ailleurs
  const cov=E?Mm/E:0,nS=stars.size,nF=fr.size,pr=nb?nx/nb:0,sc=nS+4*cov+4*pr+(gr.size>1?2:0)+((big&1)?1.5:0)+((big&2)?1.5:0);
  // avant les étoiles, le jeu attend 1 s sans rien autour du Pokémon (ni particules de Poké Ball) : des taches juste avant = autre chose (attaque…)
  const pre=new Set();S.B.forEach(b=>{if(b.t>=H.t0-300&&b.t<=H.t0-30&&Math.hypot(b.x-H.x,b.y-H.y)<=40*H.s)pre.add(b.t)});
  // seuils choisis sur 400 combats fabriqués (tools/etoiles : --cal puis ana.py), vérifiés sur d'autres combats
  let lvl=0;if(nS>=5&&gr.size>1&&nF>=3&&cov>=.45&&pr>=.8&&big&&pre.size<6)lvl=2;else if(nS>=4&&nF>=2&&cov>=.3&&pr>=.65)lvl=1;
  return{lvl,cand:nS>=3&&nF>=2,sc,x:H.x,y:H.y,s:H.s,t0:H.t0,nS,nF,cov,pr,pre:pre.size,E,gr:gr.size,big,m:M}}

const ET={PRO,make,feed,reset,RATE,v:1};
if(typeof module!=='undefined'&&module.exports)module.exports=ET;else G.ET=ET;
})(typeof self!=='undefined'?self:this);
