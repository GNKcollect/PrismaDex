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
      return k}},
  /* 2e génération (Or, Argent, Cristal : même code, pret/pokegold et pret/pokecrystal, BattleAnim_SendOutMon .Shiny).
     8 étincelles qui ne bougent PAS, posées sur un cercle de rayon 16 autour d'un point fixe de l'écran (124, 24 pour
     l'adversaire, écran 160×144), une toutes les 4 images, dans l'ordre du cercle (45° d'écart) ; chacune vit 20 images
     (grande étoile 16×16 pendant 4 images, puis petite croix 8×8). En même temps, tout le décor s'inverse 2 fois
     (images 0-4 et 10-14). Les étoiles ne bougeant pas, on ne cherche pas des trajets : on vérifie, pour un départ donné,
     que chaque point du cercle s'allume au bon moment (et pas avant). Côté joueur : (40, 80), hors de la zone lue.
     Pièges du jeu qui posent les mêmes étincelles : Mur Lumière de l'adversaire (centre 100, 40) et Flash du joueur
     (128, 40) : autre centre, refusés. */
  g2:{nm:'Or, Argent, Cristal',fix:1,scr:[160,144],
    box:[84,0,76,64],cen:[[124,24]],pl:[[40,80]],R:16,n:8,dt:4,life:20,big:4,
    F:48,ra:[50,58],                    // durée ; images de référence (après les étincelles, Pokémon encore immobile)
    st(f,o){let k=0;for(let j=0;j<8;j++){const a=f-4*j;if(a>=0&&a<20){const p=j*Math.PI/4;o[k++]=16*Math.cos(p);o[k++]=16*Math.sin(p);o[k++]=a<4?2:0;o[k++]=j}}return k}}
  ,
  /* 4e génération (Diamant, Perle, Platine, HeartGold, SoulSilver) : même animation dans les 5 jeux, vue sur de vraies
     vidéos (pas de code décompilé lisible : c'est un émetteur de particules). Une gerbe de ~20 étincelles en losange,
     blanches puis cyan, qui jaillit autour du Pokémon adverse et s'écarte pendant ~0,7 s, puis quelques petites
     étincelles qui restent. Les positions changent d'une fois à l'autre : on ne suit pas des trajets, on reconnaît
     une « gerbe » (beaucoup d'étincelles claires, nouvelles, tout autour d'un même point, après un moment calme). */
  g4:{nm:'Diamant, Perle, Platine, HeartGold, SoulSilver',burst:1,F:60,scr:[256,192],box:[112,0,144,144],cz:[150,50,220,105]},
  /* 5e génération (Noir, Blanc, Noir 2, Blanc 2), vue sur de vraies vidéos : ~8 étoiles cyan à 4 branches jaillissent
     du Pokémon adverse et s'écartent en anneau (~0,6 s), puis deviennent des points blancs qui montent et s'éteignent. */
  g5:{nm:'Noir, Blanc, Noir 2, Blanc 2',burst:1,F:60,scr:[256,192],box:[112,0,144,144],cz:[140,45,235,105],rq:.45},
  // 3DS : étoiles au hasard autour du Pokémon, caméra qui bouge ; mais toute la scène s'assombrit d'un coup (≈ ×0,5) pendant ≈ 1 s, puis revient
  g6:{nm:'X, Y, Rubis Oméga, Saphir Alpha',dim:1,scr:[400,240],box:[0,0,400,240]},
  g7:{nm:'Soleil, Lune, Ultra-Soleil, Ultra-Lune',dim:1,pl:[0,.35,.77,.96],scr:[400,240],box:[0,0,400,240]}
};
// 3DS (20/12/2026, vidéos de rencontres sauvages) : pixels comptés dès 20 de clarté (scènes de nuit : à 60, l'encadré de texte faussait le rapport),
// image de référence 0,15 s avant (caméra qui bouge juste avant les étoiles : pêche, hordes), stable si ressemblance ≥ 0,7.
const DEF4={yt:20,sc0:.7,b0:150,bs:300,st:.9,lo:.3,l2:.62,l1:.75,u2:.5,u1:.4,c2:.45,dmin:300,dmax:1800,rec:.88};
const DEF3={win:600,pw:700,vT:22,nT:26,dr:2,ew:7};
const DEF2={off:3,th:12,kn:4,gap:300};
const DEF={T0:26,kS:5,tol:5,ev:66,sc:[.92,1,1.08],cr:12,win:1700,vw:950,mb:14,stp:2.5,stt:100};
const SB=new Float64Array(80);
// poids d'une tache de surface a (px du jeu) pour une étoile de classe cl (2 grande, 1 moyenne, 0 petite)
const wt=(cl,a)=>cl===2?(a>=28?1:a>=10?.5:.15):cl===1?(a>=3&&a<=45?1:a<3?.5:.25):(a<=25?.6:.15);

function make(k,o){const P=PRO[k];if(!P)return null;return{P,o:Object.assign({},DEF,P.fix?DEF2:{},P.burst?DEF3:{},P.dim?DEF4:{},o||{}),H:[],B:[],Fr:[],le:-1e9,ev:[],dbg:null,w:0,h:0,tm:[]}}
function reset(S){S.lt=null;S.ub=-1e9;S.H=[];S.B=[];S.Fr=[];S.ev=[];S.dbg=null;S.le=-1e9}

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
function feed(S,px,w,h,t){if(S.P.dim)return feedDim(S,px,w,h,t);if(S.P.fix)return feedFix(S,px,w,h,t);if(S.P.burst)return feedBurst(S,px,w,h,t);const T0=nowMs(),P=S.P,o=S.o,n=w*h;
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


/* ---- Étincelles fixes (2e génération) ----
   Chaque image est gardée ~1,3 s. Pour chaque instant de départ t0 possible (pas d'une image), une fois que les
   étincelles et quelques images d'après sont passées : référence = moyenne des images 50 à 58 après t0 ; écart de
   chaque image à la référence ; images où tout l'écran a changé (décor inversé, entrée en combat) ignorées. Pour
   chacun des 8 points du cercle (centre décalé de ±3 px au plus : cadre entouré un peu à côté), on regarde s'il est
   « allumé » (écart local nettement au-dessus du reste) pendant sa vie prévue, et éteint avant et après. */
function feedFix(S,px,w,h,t){const T0=nowMs(),P=S.P,o=S.o,n=w*h,df=1000/RATE;
  if(S.w!==w||S.h!==h){reset(S);S.w=w;S.h=h;fixInit(S)}
  if(S.Fr.length&&t<=S.Fr[S.Fr.length-1].t){reset(S);S.w=w;S.h=h;fixInit(S)}
  // image intégrale (3 couleurs) → moyenne de chaque case 5×5 autour des 8 points, pour chaque décalage du centre
  const K=S.K,W1=w+1,I=K.I;for(let x=0;x<W1*3;x++)I[x]=0;
  for(let y=0;y<h;y++){let r=0,g=0,bb=0;const q1=(y+1)*W1*3,q0=y*W1*3;I[q1]=I[q1+1]=I[q1+2]=0;
    for(let x=0,j=y*w*4;x<w;x++,j+=4){r+=px[j];g+=px[j+1];bb+=px[j+2];const k=q1+(x+1)*3,k0=q0+(x+1)*3;I[k]=I[k0]+r;I[k+1]=I[k0+1]+g;I[k+2]=I[k0+2]+bb}}
  const c=new Float32Array(K.R.length/4*3);
  for(let i=0,u=0;i<K.R.length;i+=4,u+=3){const x0=K.R[i],y0=K.R[i+1],x1=K.R[i+2],y1=K.R[i+3],ar=(x1-x0)*(y1-y0);
    if(ar<=0){c[u]=c[u+1]=c[u+2]=-1;continue}const A=(y1*W1+x1)*3,B=(y0*W1+x1)*3,C=(y1*W1+x0)*3,D=(y0*W1+x0)*3;
    c[u]=(I[A]-I[B]-I[C]+I[D])/ar;c[u+1]=(I[A+1]-I[B+1]-I[C+1]+I[D+1])/ar;c[u+2]=(I[A+2]-I[B+2]-I[C+2]+I[D+2])/ar}
  // quelques pixels de toute la zone : écran qui change en entier (décor inversé, entrée en combat)
  const g=new Uint8Array(K.G.length*3);K.G.forEach((j,i)=>{g[i*3]=px[j];g[i*3+1]=px[j+1];g[i*3+2]=px[j+2]});
  let busy=false;const pv=S.Fr[S.Fr.length-1];if(pv){let d=0;for(let k=0;k<g.length;k++)d+=Math.abs(g[k]-pv.g[k]);busy=d/K.G.length>90}
  S.Fr.push({t,c,g,busy});while(S.Fr.length&&t-S.Fr[0].t>(P.ra[1]+16)*df)S.Fr.shift();
  let ev=null;const t1=t-(P.ra[1]+.5)*df,tA=S.Fr[0].t+6*df;
  if(S.lt==null||S.lt<tA-df)S.lt=tA-df;if(t1-S.lt>5*df)S.lt=t1-5*df;// en retard (image figée, onglet caché) : on saute
  // les départs voisins d'un vrai départ ressemblent aussi un peu : on garde le meilleur à ±0,4 s, annoncé une fois les voisins vus
  const fin=()=>{const p=S.pd;S.pd=null;if(!p)return;const e=Object.assign({},p,{t});S.ev.push(e);if(S.ev.length>20)S.ev.shift();ev=Object.assign({},e)};
  for(let t0=S.lt+df;t0<=t1;t0+=df){S.lt=t0;const r=hypFix(S,t0);if(r){S.dbg=S.dbg||{};if(!S.dbg.T||r.sc>=S.dbg.T.sc||t0-S.dbg.T.t0>400)S.dbg.T=r}
    if(S.pd&&t0-S.pd.t0>o.gap){if(r&&r.lvl&&r.t0-S.pd.t0<=o.gap){}else fin()}
    if(r&&r.lvl){if(!S.pd)S.pd=r;else if(r.t0-S.pd.t0<=o.gap){if(r.lvl>S.pd.lvl||(r.lvl===S.pd.lvl&&r.sc>S.pd.sc))S.pd=Object.assign(r,{t0a:S.pd.t0a??S.pd.t0})}else{fin();S.pd=r}}}
  const ms=nowMs()-T0;S.tm.push(ms);if(S.tm.length>300)S.tm.shift();
  S.dbg=Object.assign(S.dbg||{},{t,blobs:[],busy});
  return{n:0,busy,ev,ms}}

// cases lues : pour chaque décalage du centre (±off px), chaque point du cercle, 3×3 cases de 5×5 px du jeu
function fixInit(S){const P=S.P,o=S.o,w=S.w,h=S.h,kx=P.box[2]/w,ky=P.box[3]/h,M=o.off,C=P.cen[0],R=[];
  for(let dy=-M;dy<=M;dy++)for(let dx=-M;dx<=M;dx++)for(let j=0;j<P.n;j++){const p=j*Math.PI/4,X=C[0]+dx+P.R*Math.cos(p),Y=C[1]+dy+P.R*Math.sin(p);
    for(let cy=-1;cy<=1;cy++)for(let cx=-1;cx<=1;cx++){const gx=X+5*cx,gy=Y+5*cy;
      R.push(Math.max(0,Math.min(w,Math.round((gx-2.5-P.box[0])/kx))),Math.max(0,Math.min(h,Math.round((gy-2.5-P.box[1])/ky))),
             Math.max(0,Math.min(w,Math.round((gx+2.5-P.box[0])/kx))),Math.max(0,Math.min(h,Math.round((gy+2.5-P.box[1])/ky))))}}
  const G=[];for(let y=1;y<h;y+=Math.max(1,Math.round(3/ky)))for(let x=1;x<w;x+=Math.max(1,Math.round(3/kx)))G.push((y*w+x)*4);
  S.K={R:new Int16Array(R),G,I:new Float64Array((w+1)*(h+1)*3),NO:(2*M+1)*(2*M+1)};S.pd=null}

function hypFix(S,t0){const P=S.P,o=S.o,K=S.K,df=1000/RATE,N=P.n,PL=N*27,NO=K.NO,M=o.off;
  const ref=[],W=[];for(const x of S.Fr){const f=(x.t-t0)/df;if(f>=P.ra[0]&&f<=P.ra[1])ref.push(x);if(f>=-6&&f<P.F+2)W.push({f,x})}
  if(!ref.length||W.length<12)return null;
  const L=K.R.length/4*3,Rc=S.Rc&&S.Rc.length===L?S.Rc:(S.Rc=new Float32Array(L)),ng=K.G.length*3,Rg=new Float32Array(ng);Rc.fill(0);
  for(const x of ref){for(let k=0;k<L;k++)Rc[k]+=x.c[k];for(let k=0;k<ng;k++)Rg[k]+=x.g[k]}for(let k=0;k<L;k++)Rc[k]/=ref.length;for(let k=0;k<ng;k++)Rg[k]/=ref.length;
  for(const v of W){let d=0;for(let k=0;k<ng;k++)d+=Math.abs(v.x.g[k]-Rg[k]);v.G=d/K.G.length}
  const Gs=W.map(v=>v.G).sort((p,q)=>p-q),gT=Math.max(40,3*Gs[Math.floor(Gs.length*.2)]);const V=W.filter(v=>v.G<=gT);if(V.length<8)return null;
  // écart d'un point (décalage oi, point j) à la référence dans l'image v : [grand carré 15×15, case du milieu]
  const eOf=(v,oi,j)=>{const b=(oi*N+j)*27,c=v.x.c;let s=0,m=0;for(let q=0;q<9;q++){const k=b+q*3;if(c[k]<0)continue;const d=Math.abs(c[k]-Rc[k])+Math.abs(c[k+1]-Rc[k+1])+Math.abs(c[k+2]-Rc[k+2]);s+=d;if(q===4)m=d}return[s/9,m]};
  const one=oi=>{const E=[];for(let j=0;j<N;j++)E.push(V.map(v=>eOf(v,oi,j)));
    const qn=k=>{const a=[];E.forEach(r=>r.forEach(v=>a.push(v[k])));a.sort((p,q)=>p-q);return a[Math.floor(a.length*.3)]||0};const th=Math.max(o.th,o.kn*qn(0)+4),th1=Math.max(o.th*1.5,o.kn*qn(1)+6);let B=null;
    for(const dir of [1,-1]){let on=0,hit=0,off=0,fa=0,pos=0,ord=0,big=0;
      for(let j=0;j<N;j++){const jj=dir>0?j:(N+4-j)%N,s0=P.dt*j;let jo=0,jh=0,pre=0,preF=0;// sens inverse = même points, autre ordre
        V.forEach((v,i)=>{const e=E[jj][i],g=v.f-s0;
          if(g>=.5&&g<=P.life-1){jo++;const x=g<P.big?e[0]:Math.max(e[0],e[1]*.6);if(x>th){jh++;if(g<P.big)big++}}
          else if(g<-1.5||g>P.life+1.5){off++;if(e[1]>th1){fa++;if(g<0)preF++}if(g<0)pre++}});// éteint : case du milieu seulement (la grande étoile du point voisin déborde sur le grand carré)
        on+=jo;hit+=jh;if(jo&&jh>=Math.max(1,jo*.5))pos++;if(pre>=1&&!preF&&jh>=Math.max(1,jo*.5)&&s0>=12)ord++}
      if(!on)continue;const A=hit/on,Bf=off?fa/off:1,sc=pos+4*A-8*Bf+.5*ord;
      if(!B||sc>B.sc){const oy=Math.floor(oi/(2*M+1))-M,ox=oi%(2*M+1)-M;B={sc,x:P.cen[0][0]+ox,y:P.cen[0][1]+oy,dir,t0,s:1,nS:pos,nF:hit,cov:A,pr:1-Bf,ord,big,th,th1,nv:V.length,E:on,gr:1,pre:0,m:[]}}}
    return B};
  const c0=(NO-1)/2;let best=one(c0);if(!best||best.nS<4)return best?Object.assign(best,{lvl:0,cand:0}):null;
  for(let oi=0;oi<NO;oi++){if(oi===c0)continue;const r=one(oi);if(r&&r.sc>best.sc)best=r}
  const b=best;// seuils choisis sur 100 combats fabriqués (tools/etoiles/synth2.py), vérifiés sur 300 autres
  b.lvl=b.nS>=7&&b.cov>=.8&&b.pr>=.95&&b.ord>=2&&b.big>=3?2:(b.nS>=6&&b.cov>=.7&&b.pr>=.92&&b.ord>=2&&b.big>=2?1:0);b.cand=b.nS>=4;return b}

/* ---- Gerbe d'étincelles (4e et 5e générations) ----
   Chaque image : « clarté froide » v = min(vert, bleu) (une étincelle blanche ou cyan est claire en vert ET en bleu ;
   le décor orange, vert, bleu foncé, un Pokémon jaune ne le sont pas). Une tache = v plus fort que son voisinage
   ET que la même place 0,12 à 0,5 s avant (maximum à 2 px près). Puis, sur les 0,6 dernières secondes : nombre de
   taches, images qui en ont plusieurs, répartition tout autour de leur centre, part de cyan, calme juste avant. */
function feedBurst(S,px,w,h,t){const T0=nowMs(),P=S.P,o=S.o,n=w*h,kx=P.box[2]/w,ky=P.box[3]/h,ka=kx*ky;
  if(S.w!==w||S.h!==h){reset(S);S.w=w;S.h=h;S.W={v:new Int16Array(n),mv:new Float32Array(n),I:new Float64Array((w+1)*(h+1)),m:new Uint8Array(n),q:new Int32Array(n),f:new Float32Array(n)}}
  if(S.Fr.length&&t<=S.Fr[S.Fr.length-1].t){reset(S);S.W=null;return feedBurst(S,px,w,h,t)}
  const W=S.W,v=W.v,L=new Uint16Array(n);
  for(let i=0,j=0;i<n;i++,j+=4){const g=px[j+1],b=px[j+2];v[i]=g<b?g:b;L[i]=px[j]+g+b}
  let ch=0,sl=0;for(let i=0;i<n;i++)sl+=L[i];const mL=sl/n/3,pv=S.H.filter(f=>t-f.t>=50).pop(),p3=S.H.find(f=>t-f.t<=300);
  if(pv){for(let i=0;i<n;i+=2)if(Math.abs(L[i]-pv.L[i])>60)ch++;ch/=n/2}
  // écran qui change en entier ou qui s'éclaire / s'assombrit peu à peu (fondu au noir) : on attend qu'il soit calme
  if(ch>.2||(p3&&Math.abs(mL-p3.mL)>10))S.ub=t;
  // entrée en combat = presque toute la zone change d'un coup (flash, écran noir) : les étoiles viennent dans les secondes qui suivent
  if(ch>.85)S.ent=t;
  let busy=t-(S.ub??-1e9)<o.pw,blobs=[];
  const vd=dil(v,w,h,Math.max(1,Math.round(o.dr/kx)),S);
  const old=S.H.filter(f=>t-f.t>=120&&t-f.t<=500);
  S.H.push({t,v:vd,L,mL});while(S.H.length&&t-S.H[0].t>600)S.H.shift();
  if(!busy&&old.length>=2){
    const R=[old[0],old[old.length>>1],old[old.length-1]].filter((f,i,a)=>a.indexOf(f)===i).map(f=>f.v);
    for(let i=0;i<n;i++)W.f[i]=v[i];boxm(W.f,w,h,Math.max(2,Math.round(4/kx)),W.mv,W.I);
    const m=W.m;let cnt=0;
    for(let i=0;i<n;i++){m[i]=0;const x=v[i];if(x<90||x-W.mv[i]<o.vT)continue;let r=R[0][i];for(let k=1;k<R.length;k++)if(R[k][i]>r)r=R[k][i];
      if(x-r>o.nT){m[i]=1;cnt++}}
    if(cnt>n*.12)busy=true;
    else if(cnt){const q=W.q;
      for(let i=0;i<n;i++){if(m[i]!==1)continue;let top=0,a=0,sx=0,sy=0,sr=0,sb=0,sv=0;q[top++]=i;m[i]=2;
        while(top){const j=q[--top],x=j%w,y=(j-x)/w;a++;sx+=x;sy+=y;sr+=px[j*4];sb+=px[j*4+2];sv+=v[j]-W.mv[j];
          if(x>0&&m[j-1]===1){m[j-1]=2;q[top++]=j-1}if(x<w-1&&m[j+1]===1){m[j+1]=2;q[top++]=j+1}
          if(y>0&&m[j-w]===1){m[j-w]=2;q[top++]=j-w}if(y<h-1&&m[j+w]===1){m[j+w]=2;q[top++]=j+w}}
        const A=a*ka;if(A<.8||A>90)continue;
        blobs.push({t,x:P.box[0]+(sx/a+.5)*kx,y:P.box[1]+(sy/a+.5)*ky,a:A,s:sv/a,cy:(sb-sr)/a})}}}
  S.Fr.push({t,busy,b:busy?null:blobs});while(S.Fr.length&&t-S.Fr[0].t>o.win+o.pw+200)S.Fr.shift();
  blobs.forEach(b=>S.B.push(b));while(S.B.length&&t-S.B[0].t>1500)S.B.shift();
  let ev=null;const r=evalB(S,t);if(r){S.dbg=S.dbg||{};S.dbg.T=r;
    if(r.lvl&&(!S.pe||t-S.pe.t>2500||r.lvl>S.pe.lvl)){S.pe={t,lvl:r.lvl};ev=Object.assign({},r);S.ev.push(ev);if(S.ev.length>20)S.ev.shift()}}
  const ms=nowMs()-T0;S.tm.push(ms);if(S.tm.length>300)S.tm.shift();
  S.dbg=Object.assign(S.dbg||{},{t,blobs,busy});
  return{n:blobs.length,busy,ev,ms}}

/* 3DS (profils g6, g7) : « ombre » = la scène devient environ deux fois plus sombre partout à la fois (même image, même rapport
   pour presque tous les pixels), reste sombre 0,3 à 1,8 s, puis revient comme avant. Fondu au noir, changement de plan,
   attaque avec de gros effets : refusés (rapport trop bas, image qui ne ressemble plus, rapport pas uniforme). */
function dRc(a,b,yt){yt=yt||60;let n=0,sa=0,sb=0,saa=0,sbb=0,sab=0;const q=[];
  for(let i=0;i<a.length;i+=2){const x=a[i],y=b[i];sa+=x;sb+=y;saa+=x*x;sbb+=y*y;sab+=x*y;n++;if(y>yt)q.push(x/y)}
  if(q.length<100)return{r:1,c:0,q};q.sort((p,r)=>p-r);const r=q[q.length>>1],va=saa-sa*sa/n,vb=sbb-sb*sb/n;
  return{r,c:va>0&&vb>0?(sab-sa*sb/n)/Math.sqrt(va*vb):0,q}}
// 7e gén. : quand c'est TON Pokémon shiny qui arrive (envoyé ou rappelé au combat), ta barre de PV (bleu-vert, en bas à gauche)
// est affichée pendant l'assombrissement ; jamais pour un shiny adverse (sauvage, appel SOS). Part de pixels bleu-vert dans `pl`
// (fractions de l'image) ≥ 0,15 = ton shiny : pas d'alerte (vidéo SOS de l'utilisatrice : 0,27 ; shiny adverses : 0 à 0,02).
function dPl(px,w,h,z){const x0=Math.floor(z[0]*w),x1=Math.ceil(z[1]*w),y0=Math.floor(z[2]*h),y1=Math.ceil(z[3]*h);let n=0,c=0;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const j=(y*w+x)*4,r=px[j],g=px[j+1],b=px[j+2];n++;if(g>110&&b>110&&b-r>60&&g-r>40)c++}return n?c/n:0}
function feedDim(S,px,w,h,t){const T0=nowMs(),o=S.o,n=w*h;
  if(S.w!==w||S.h!==h){reset(S);S.w=w;S.h=h;S.D=null}
  if(S.H.length&&t<=S.H[S.H.length-1].t){reset(S);S.D=null}
  const L=new Float32Array(n);for(let i=0,j=0;i<n;i++,j+=4)L[i]=(px[j]+px[j+1]+px[j+2])/3;
  S.H.push({t,L});while(S.H.length&&t-S.H[0].t>2500)S.H.shift();
  const at=d=>{let f=null;for(const x of S.H){if(t-x.t>=d)f=x;else break}return f};
  let ev=null,D=S.D;
  if(!D){const B=at(o.b0),B0=at(o.bs);
    if(B&&B0){const k=dRc(L,B.L,o.yt);
      if(k.r>=o.lo&&k.r<=o.st&&k.c>=.6){const k0=dRc(B.L,B0.L,o.yt);
        if(k0.r>=.9&&k0.r<=1.1&&k0.c>=o.sc0)D=S.D={t0:t,B:B.L,mn:9,u:0,cm:0,nF:0}}}}
  if(D){const k=dRc(L,D.B,o.yt);D.nF++;if(S.P.pl){const v=dPl(px,w,h,S.P.pl);if(v>(D.pl||0))D.pl=v}
    if(k.r<D.mn){D.mn=k.r;let u=0;for(const x of k.q)if(Math.abs(x-k.r)<.12)u++;D.u=u/k.q.length;D.cm=k.c}
    D.r=k.r;D.c=k.c;
    if(k.r<.25||k.c<.35)S.D=null;
    else if(k.r>=o.rec&&k.c>=.6){const d=t-D.t0;S.D=null;
      if(d>=o.dmin&&d<=o.dmax){const lvl=D.mn>=o.lo&&D.mn<=o.l2&&D.u>=o.u2&&D.cm>=o.c2?2:(D.mn<=o.l1&&D.u>=o.u1&&D.cm>=.4?1:0);
        const pl=S.P.pl&&D.pl>=.15?1:0;const r={pl,t0:D.t0,x:200,y:120,s:1,mn:D.mn,u:D.u,cm:D.cm,du:d/1000,rc:k.c,nF:D.nF,lvl,cand:D.mn<=o.l1,sc:(1-D.mn)*10+D.u*5};
        S.dbg=Object.assign(S.dbg||{},{T:r});
        if(pl)r.lvl=0;
        if(r.lvl){ev=r;S.ev.push(ev);if(S.ev.length>20)S.ev.shift()}}}
    else if(t-D.t0>o.dmax)S.D=null}
  const ms=nowMs()-T0;S.tm.push(ms);if(S.tm.length>300)S.tm.shift();
  S.dbg=Object.assign(S.dbg||{},{t,blobs:[],busy:false,D:S.D?{t0:S.D.t0,r:S.D.r,mn:S.D.mn}:null});
  return{n:0,busy:false,ev,ms}}

function evalB(S,t){const o=S.o,F=S.Fr.filter(f=>t-f.t<=o.win);if(F.length<8)return null;
  const B=[];let f3=0,mx=0,nb=0;for(const f of F){if(!f.b){nb++;continue}if(f.b.length>=3)f3++;if(f.b.length>mx)mx=f.b.length;f.b.forEach(b=>B.push(b))}
  if(B.length<6)return null;
  const t0=(F.find(f=>f.b&&f.b.length>=2)||F[0]).t;
  let sx=0,sy=0;B.forEach(b=>{sx+=b.x;sy+=b.y});const cx=sx/B.length,cy=sy/B.length;
  const oc=new Set();let rd=[];B.forEach(b=>{const d=Math.hypot(b.x-cx,b.y-cy);rd.push(d);if(d>=6)oc.add(Math.floor((Math.atan2(b.y-cy,b.x-cx)+Math.PI)/(Math.PI/4))&7)});
  rd.sort((p,q)=>p-q);const rm=rd[rd.length>>1];
  // la gerbe s'écarte : taches du début plus près du centre que celles de la fin (pluie, neige, grêle : non)
  const med=a=>{a.sort((p,q)=>p-q);return a.length?a[a.length>>1]:0},tm=t0+(t-t0)/2;
  const ex=med(B.filter(b=>b.t>tm).map(b=>Math.hypot(b.x-cx,b.y-cy)))-med(B.filter(b=>b.t<=tm).map(b=>Math.hypot(b.x-cx,b.y-cy)));
  const cyf=B.filter(b=>b.cy>35).length/B.length;
  // anneau : dans chaque image, les étincelles sont à peu près à la même distance du centre (écart relatif des distances).
  // Caméra qui recule, bord d'une plateforme qui entre dans l'image : taches en ligne, distances très différentes.
  // Vrais shiny : 0,01 à 0,2, et jusqu'à 0,43 en combat double de 5e gén. (l'autre Pokémon animé à côté) ; faux : 0,58 et plus.
  // Seuil « reconnu » : 0,35, ou rq du profil (g5 : 0,45) ; soupçon : +0,1.
  const rv=[];for(const f of F){if(!f.b||f.b.length<4)continue;const d=f.b.map(b=>Math.hypot(b.x-cx,b.y-cy)),m=d.reduce((p,q)=>p+q,0)/d.length;if(m<3)continue;rv.push(Math.sqrt(d.reduce((p,q)=>p+(q-m)*(q-m),0)/d.length)/m)}
  const rq=rv.length?med(rv):1;
  // calme juste avant : taches par image dans les 0,6 s avant le départ (une attaque, de la neige… en ont déjà)
  const Pr=S.Fr.filter(f=>f.t<t0-40&&t0-f.t<=o.pw);let pb=0,pn=0,pbz=0;Pr.forEach(f=>{if(f.b){pb+=f.b.length;pn++}else pbz++});
  const pre=pn?pb/pn:0;
  const ag=(t0-(S.ub??-1e9))/1000,C=S.P.cz,inC=cx>=C[0]&&cx<=C[2]&&cy>=C[1]&&cy<=C[3];
  const r={t0,x:cx,y:cy,s:1,ex,nB:B.length,f3,mx,oc:oc.size,rm,cyf,pre,pn,ag,nF:F.length-nb,rq};
  // calme avant : mesuré sur 10 images au moins ; sinon (la caméra de la 5e gén. bouge jusqu'aux étoiles) il faut du cyan
  const qu=pn>=10?pre<1.2:(pre<1.2&&cyf>=.1);
  r.lvl=!inC||cyf<.08?0:(r.nB>=30&&f3>=8&&oc.size>=6&&rm>=10&&rm<=60&&mx<=24&&qu&&ag<=2.5&&rq<=(S.P.rq||.35))?2:(r.nB>=18&&f3>=5&&oc.size>=5&&pre<1.5&&rq<=(S.P.rq||.35)+.1)?1:0;
  // passé la fenêtre de l'entrée en combat, les étoiles d'un shiny sont déjà passées : plus rien (attaques)
  const ae=S.ent==null?null:(t0-S.ent)/1000;r.ae=ae;const ew=ae!=null&&ae>=0&&ae<=o.ew;
  if(!ew)r.lvl=0;
  r.cand=ew&&r.nB>=18&&inC;r.sc=r.nB/10+f3/4+oc.size;return r}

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
