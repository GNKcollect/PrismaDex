"""Combats de 2e génération (Or, Argent, Cristal) fabriqués pour tester le profil g2 de docs/etoiles.js.

python3 synth2.py <graine> <nombre> [cas] [--png dossier]
 même sortie que synth.py : 1 ligne JSON par combat, puis ses images (heure en ms + zone de l'adversaire en RGBA 76×64).
 cas = shiny | normal | joueur | combat | dresseur | tout (défaut, mélange).
Modèle tiré du code décompilé pret/pokecrystal (BattleAnim_SendOutMon .Shiny, Flash, Mur Lumière) : rien n'est recopié.
 - écran 160×144, fond blanc, image de l'adversaire 56×56 en (96, 0), dos du joueur en (8, 40), boîte de texte en bas ;
 - étincelles du shiny : 8 points fixes sur un cercle de rayon 16 autour de (124, 24), une toutes les 4 images, vie de
   20 images (grande étoile 16×16 pendant 4 images puis petite croix 8×8), couleurs jaune / orange qui clignotent ;
 - décor inversé (blanc ↔ noir) aux images 0-4 et 10-14 ;
 - pièges : shiny du joueur (même animation autour de (40, 80) avec le même décor inversé), Mur Lumière de l'adversaire
   (cercle autour de (100, 40)), Flash du joueur (cercle autour de (128, 40), décor inversé pendant ~4 s), étincelles
   qui tournent (Métronome), anneau d'étoiles à un autre endroit, Pokémon qui clignote, écran qui tremble, flash blanc,
   animation du Pokémon adverse (Cristal), Poké Ball d'un dresseur."""
import sys,io,json,math,random,struct
import numpy as np
from PIL import Image
from sprites import load
from synth import Cam

RATE=59.7275;SCR=(160,144);BOX=(84,0,76,64);OW,OH=76,64;CEN=(124,24)
Q=["       2","       2","       2","      21","      21","     211","   22111","22211111"]  # tuile 6 de la planche SPEED (quart d'étoile)
T0=["        ","   2    ","   2    ","  212   ","2211122 ","  212   ","   2    ","   2    "]
T1=["        ","        ","   2    ","   1    "," 21112  ","   1    ","   2    ","        "]
def tile(L):return np.array([[int(c) if c in '12' else 0 for c in r] for r in L],np.uint8)
q=tile(Q);BIG=np.zeros((16,16),np.uint8);BIG[:8,:8]=q;BIG[:8,8:]=q[:,::-1];BIG[8:,:8]=q[::-1];BIG[8:,8:]=q[::-1,::-1]
SM0,SM1=tile(T0),tile(T1)
# palette jaune de Cristal (couleur 1 jaune, 2 orange) ; phase claire : 1 blanc, 2 jaune
PY={1:(255,255,57),2:(255,132,8)};PL={1:(255,255,255),2:(255,255,57)}

def spark(img,cx,cy,age,ph):
    """étincelle d'âge age (images) centrée sur (cx, cy) ; ph = phase de couleur"""
    if age<0 or age>=20:return
    t=BIG if age<4 else (SM0 if (age//4)%2 else SM1);h,w=t.shape;x0=int(round(cx-w/2));y0=int(round(cy-h/2));pal=PY if ph else PL
    for y in range(h):
        for x in range(w):
            v=t[y,x]
            if v and 0<=y0+y<SCR[1] and 0<=x0+x<SCR[0]:img[y0+y,x0+x]=pal[v]

def ring(img,cx,cy,f,R=16,dir=1,ph0=0):
    for j in range(8):
        p=j*math.pi/4;spark(img,cx+dir*R*math.cos(p),cy+R*math.sin(p),f-4*j,((f+ph0)//3)%2==0)

class Scene:
    def __init__(s,r,SP,kind,seed):
        s.r=r;s.kind=kind;s.T=[];s.P=[];s.ev=[];s.inv=[];s.seed=seed
        s.opp=np.array(SP[r.randrange(len(SP))]).astype(np.float32)
        pl=SP[r.randrange(len(SP))].transpose(Image.FLIP_LEFT_RIGHT).resize((48,48),Image.NEAREST);s.pl=np.array(pl).astype(np.float32)
        s.dir=r.choice([1,-1]);s.hp=r.uniform(.2,1);s.anim=[]
        if kind in('shiny','normal','joueur','dresseur'):
            s.slide=40 if kind!='dresseur' else 0;s.f0=s.slide+r.randint(2,8)
            if kind=='dresseur':s.ball=10;s.f0=s.ball+30+r.randint(0,6)
            sh=kind=='shiny' or (kind=='dresseur' and r.random()<.5)
            if sh:s.T.append({'f':s.f0,'x':CEN[0],'y':CEN[1]});s.inv+= [(s.f0,5),(s.f0+10,5)]
            s.cry=s.f0+(62 if sh else 0)
            s.send=s.cry+60+r.randint(0,20)
            if kind=='joueur' or (kind=='normal' and r.random()<.3):
                s.P.append({'f':s.send+30});s.inv+=[(s.send+30,5),(s.send+40,5)]
            s.N=max(200,(s.send+30+70) if s.P else 0)
        else:# combat : attaques
            s.slide=0;s.f0=-99;s.cry=-99;s.send=-999;s.N=240;s.ball=-99
            for _ in range(r.randint(2,4)):
                k=r.choice(['mur','flash','metronome','anneau','coup','secousse','blanc','inverse','etincelles','cri']);t=r.randint(0,s.N-60)
                s.ev.append((k,t))
                if k=='flash':s.inv+=[(t+7*i,7) for i in range(0,32,2)]
                if k=='inverse':s.inv+=[(t,5),(t+10,5)]
                if k=='anneau':
                    while True:
                        ox,oy,R=r.uniform(-14,14),r.uniform(-10,14),r.uniform(9,24)
                        if math.hypot(ox,oy)>10 or abs(R-16)>6:break
                    s.ring=(CEN[0]+ox,CEN[1]+oy,R)
        if kind=='combat' and r.random()<.25:s.P.append({'f':r.randint(30,150)});s.inv+=[(s.P[0]['f'],5),(s.P[0]['f']+10,5)]
        # animation du Pokémon adverse (Cristal) : morceaux de l'image décalés par moments
        rr=random.Random(seed*31+7)
        for st in ([s.cry] if s.cry>=0 else [])+[t for k,t in s.ev if k=='cri']:
            for i in range(rr.randint(3,7)):
                a=st+rr.randint(0,50);s.anim.append((a,a+rr.randint(4,12),rr.randrange(0,48,8),rr.randrange(8,48,8),rr.choice([16,24]),rr.choice([-2,-1,1,2])))
    def frame(s,f):
        r=s.r;img=np.full((144,160,3),255,np.float32)
        ex=96;px_=8
        if s.slide and f<s.slide:u=f/s.slide;ex=int(-56+(96+56)*u);px_=int(160-(160-8)*u)
        shk=0
        for k,t in s.ev:
            if k=='secousse' and t<=f<t+30:shk=int(3*math.sin((f-t)*1.7))
        # Pokémon adverse
        vis=not(s.kind=='dresseur' and f<s.ball+26)
        for k,t in s.ev:
            if k=='coup' and t<=f<t+16 and (f//2)%2:vis=False
        if vis:
            a=s.opp.copy()
            for b0,b1,x,y,hh,d in s.anim:
                if b0<=f<b1:a[y:y+hh,x:x+16]=np.roll(a[y:y+hh,x:x+16],d,axis=0)
            m=a[...,3:4]/255;x0=ex+shk
            X0,X1=max(0,x0),min(160,x0+56)
            if X1>X0:img[0:56,X0:X1]=img[0:56,X0:X1]*(1-m[:,X0-x0:X1-x0])+a[:,X0-x0:X1-x0,:3]*m[:,X0-x0:X1-x0]
        # infos adversaire, joueur, boîte de texte
        img[8:30,8:80]=255;img[10:12,16:60]=(60,60,60);img[20:22,24:24+int(48*s.hp)]=(0,200,64) if s.hp>.5 else (248,200,0);img[24,8:80]=(60,60,60)
        if f>=s.send+30 or s.kind=='combat':
            a=s.pl;m=a[...,3:4]/255;y0,x0=48,px_
            X0,X1=max(0,x0),min(160,x0+48)
            if X1>X0:img[y0:y0+48,X0:X1]=img[y0:y0+48,X0:X1]*(1-m[:,X0-x0:X1-x0])+a[:,X0-x0:X1-x0,:3]*m[:,X0-x0:X1-x0]
            img[72:96,80:152]=255;img[74:76,88:130]=(60,60,60);img[84:86,96:96+int(48*s.hp)]=(0,200,64)
        img[96:144]=255;img[96:98]=(40,40,40);img[142:144]=(40,40,40);img[96:144,0:2]=(40,40,40);img[96:144,158:160]=(40,40,40)
        if f>=s.cry+70 or s.kind=='combat':img[112:114,8:120]=(60,60,60)
        # transition d'entrée en combat (bandes noires)
        if s.slide and f<12:img[:]=0 if (f//2)%2 else img
        # décor inversé (fond seulement, pas les objets)
        if any(a<=f<a+d for a,d in s.inv):img=255-img
        # objets
        if s.kind=='dresseur' and s.ball<=f<s.ball+26:
            for i in range(6):
                an=i/6*2*math.pi;rr=4+(f-s.ball)*.9;c=(124+rr*math.cos(an),28+rr*math.sin(an))
                spark(img,c[0],c[1],4+((f-s.ball)//3)%8,1)
        for T in s.T:ring(img,CEN[0],CEN[1],f-T['f'],16,s.dir)
        for T in s.P:ring(img,40,80,f-T['f'],16,s.dir)
        for k,t in s.ev:
            a=f-t
            if a<0:continue
            if k=='mur' and a<100:# Mur Lumière de l'adversaire
                if a<60 or a>=20:img[24:56,92:108]=img[24:56,92:108]*.6+np.array([180,220,255])*.4
                ring(img,100,40,a-4,16,s.dir)
            elif k=='flash' and a<230:ring(img,128,40,a-4,16,1)
            elif k=='metronome' and a<60:
                for i in range(4):
                    an=a*.15+i*math.pi/2;spark(img,124+20*math.cos(an),28+14*math.sin(an),4+(a//3)%8,(a//3)%2)
            elif k=='anneau' and a<60:
                cx,cy,R=s.ring;ring(img,cx,cy,a,R,s.dir)
            elif k=='blanc' and a<6:img[:]=img*.2+255*.8
            elif k=='etincelles' and a<24:
                rr=random.Random(a*7+3)
                for i in range(6):spark(img,124+rr.uniform(-28,28),24+rr.uniform(-22,26),rr.randint(0,19),a%2)
        return img

KINDS=['shiny','shiny','shiny','normal','normal','joueur','combat','combat','combat','dresseur']
def clip(seed,kind,SP,cams):
    r=random.Random(seed);np.random.seed(seed%(1<<31))
    if kind=='tout':kind=r.choice(KINDS)
    sc=Scene(r,SP,kind,seed);cam=Cam(r,r.choice(cams),SCR,BOX,(OW,OH))
    ph=r.uniform(0,1/cam.fps);fr=[];t=ph
    while t*RATE<sc.N-1:
        f=int(t*RATE)
        if r.random()>=cam.drop:
            g=sc.frame(f)
            if cam.fps==30 and cam.mode!='emu':g=(g+sc.frame(f+1))/2
            fr.append((t*1000+r.gauss(0,1.5 if cam.mode=='webcam' else .3),cam.shot(g,t)))
        t+=1/cam.fps
    fr.sort(key=lambda x:x[0])
    head={'seed':seed,'kind':kind,'cam':cam.mode,'fps':cam.fps,'blur':round(cam.blur,2),'jq':cam.jq,'dir':sc.dir,'ev':[k for k,t in sc.ev],
          'T':[{'t':T['f']*1000/RATE,'x':T['x'],'y':T['y']} for T in sc.T],'P':[{'t':T['f']*1000/RATE} for T in sc.P],'n':len(fr)}
    return head,fr

def main():
    a=sys.argv[1:];png=None;cams=['emu','carte']
    if '--png' in a:i=a.index('--png');png=a[i+1];a=a[:i]+a[i+2:]
    if '--webcam' in a:a.remove('--webcam');cams=['webcam']
    s0,n=int(a[0]),int(a[1]);kind=a[2] if len(a)>2 else 'tout';SP=load('crystal')
    out=sys.stdout.buffer
    for s in range(s0,s0+n):
        h,fr=clip(s,kind,SP,cams)
        if png:
            for i,(t,im) in enumerate(fr):Image.fromarray(im).resize((OW*4,OH*4),Image.NEAREST).save(f'{png}/c{s}_{i:03d}_{int(t)}.png')
        out.write((json.dumps(h)+'\n').encode())
        for t,im in fr:out.write(struct.pack('<d',t));out.write(np.ascontiguousarray(im,np.uint8).tobytes())
        out.flush()
if __name__=='__main__':main()
