"""Combats de 3e génération fabriqués pour tester docs/etoiles.js sans vraie console (voir README.md).

python3 synth.py <graine> <nombre> [cas] [--png dossier]
 écrit sur la sortie, pour chaque combat : 1 ligne JSON (vérité : départs des étoiles adverses / du joueur, réglages)
 puis ses images : 8 octets (heure en ms, double) + la zone de l'adversaire en RGBA (128×88), comme la page la donnera.
 cas = shiny | normal | joueur | combat | double | trans | dresseur | tout (défaut, mélange).
Ce que la « caméra » fait subir : émulateur (net), carte d'acquisition (mise à l'échelle + compression),
webcam (perspective, flou, moiré, reflet, balance des blancs, couleurs ternes, bruit, JPEG, tremblement, images perdues).
Les étoiles sont redessinées à la main (formes approchées), leur trajet suit le modèle de etoiles.js."""
import sys,io,json,math,random,struct
import numpy as np
from PIL import Image,ImageFilter
from sprites import load

RATE=59.7275;BOX=(112,0,128,88);OW,OH=128,88
STAR_BIG=["       aa       ","       bb       ","      abba      ","      bccb      ","      bccb      ",
          "abbbbccccccbbbba"," abccccccccccba ","   acccccccca   ","    bccccccb    ","    accccccca   ",
          "    accbbcca    ","   accb  bcca   ","   aca    aca   ","   b        b   "]
STAR_MED=[" ab   ","abcba "," bcb  "," c c  "]
STAR_SM=[" c ","ccc"," c "]
PAL={'a':(255,148,24),'b':(255,197,32),'c':(255,222,139)}
def art(L):
    h=len(L);w=max(len(r) for r in L);a=np.zeros((h,w,4),np.uint8)
    for y,r in enumerate(L):
        for x,ch in enumerate(r):
            if ch in PAL:a[y,x,:3]=PAL[ch];a[y,x,3]=255
    return a
SB,SM,SS=art(STAR_BIG),art(STAR_MED),art(STAR_SM)

def stars(f):
    """étoiles visibles à l'image f depuis la 1re : (x,y,classe) — même modèle que etoiles.js"""
    o=[]
    for i in range(5):
        cl=2 if i==0 else (1 if i<4 else 0);a=f-4*i
        if 1<=a<22:p=12*(a-1)*2*math.pi/256;o.append((24*math.sin(p),24*math.cos(p),cl))
        if 5<=a<17:q=a-4;o.append((-32+5*q,32-5*q,cl))
    return o

def blit(img,spr,cx,cy,alpha=1.0):
    h,w=spr.shape[:2];x0=int(round(cx-w/2));y0=int(round(cy-h/2))
    X0,Y0=max(0,x0),max(0,y0);X1,Y1=min(img.shape[1],x0+w),min(img.shape[0],y0+h)
    if X1<=X0 or Y1<=Y0:return
    s=spr[Y0-y0:Y1-y0,X0-x0:X1-x0];m=(s[...,3:4]/255.0)*alpha
    img[Y0:Y1,X0:X1]=img[Y0:Y1,X0:X1]*(1-m)+s[...,:3]*m

def draw_stars(img,f,cx,cy):
    for x,y,cl in stars(f):blit(img,(SB,SM,SS)[2-cl],cx+x,cy+y)

class Scene:
    def __init__(s,rng,SP,kind,seed=0):
        s.seed=seed;s.r=rng;s.kind=kind;s.T=[];s.P=[];s.ev=[]
        r=rng;s.bgk=r.choice(['herbe','grotte','eau','sable','batiment','herbe'])
        s.bg=s.mkbg();s.opp=[];s.ofs=r.uniform(-3,6)
        doubles=kind=='double'
        cen=[(200,40),(152,32)] if doubles else [(176,40)]
        for c in cen:
            sp=SP[r.randrange(len(SP))];a=np.array(sp).astype(np.float32)
            s.opp.append({'a':a,'c':c})
        s.pl=np.array(SP[r.randrange(len(SP))].transpose(Image.FLIP_LEFT_RIGHT).resize((64,64))).astype(np.float32)
        s.plc=(32,80) if doubles else (72,80)
        s.N=200;s.slide=0;s.intro=-99
        if kind in('shiny','normal','joueur','double','trans'):
            s.slide=40;s.intro=s.slide+r.randint(0,10)
            s.f0=s.intro+60+r.randint(0,8)
            if kind in('shiny','double') or (kind=='trans' and r.random()<.5):
                c=r.choice(cen);s.T.append({'f':s.f0,'x':c[0],'y':c[1]})
            s.send=s.f0+(45 if s.T else 5)+r.randint(0,20)
            if kind=='joueur' or (kind=='normal' and r.random()<.3) or (kind=='double' and r.random()<.3):
                s.P.append({'f':s.send+25+60,'x':s.plc[0],'y':s.plc[1]})
            s.N=max(200,(s.P[0]['f']+45) if s.P else 0)
        elif kind=='dresseur':
            s.ball=20+r.randint(0,10);s.f0=s.ball+30+60+r.randint(0,6)
            if r.random()<.5:s.T.append({'f':s.f0,'x':176,'y':40})
            s.send=s.f0+50;s.N=200
        else: # combat : attaques, météo, flashs ; parfois un shiny du joueur qui entre (relais)
            s.N=240;s.send=-999
            for _ in range(r.randint(2,4)):s.ev.append((r.choice(['meteores','meteores','etincelles','gerbe','anneau','flash','coup','sable','pluie','ble']),r.randint(0,s.N-50)))
            if r.random()<.25:s.P.append({'f':r.randint(30,150),'x':72,'y':80})
        if kind=='trans':s.tr=r.randint(0,8)
        # comme dans le jeu : l'adversaire arrive sombre puis prend ses couleurs (tirage à part : les autres tirages ne bougent pas)
        rf=random.Random(s.seed*7919+11);s.fade=getattr(s,'intro',-99)>=0 and rf.random()<.7;s.fdl=rf.randint(10,20)
        s.hp=r.uniform(.2,1)
    def mkbg(s):
        r=s.r;k=s.bgk;y=np.arange(160)[:,None,None];img=np.zeros((160,240,3),np.float32)
        top={'herbe':(200,232,192),'grotte':(70,60,60),'eau':(150,200,240),'sable':(240,220,160),'batiment':(210,210,220)}[k]
        bot={'herbe':(120,200,100),'grotte':(110,90,70),'eau':(60,130,220),'sable':(230,200,120),'batiment':(170,170,190)}[k]
        t=np.clip(y/120,0,1);img[:]=np.array(top)*(1-t)+np.array(bot)*t
        tex=(np.random.RandomState(r.randrange(1<<30)).rand(160,240,1)-.5)*r.uniform(4,22);img+=tex
        for (cx,cy,rx,ry) in [(176,62,46,10),(72,108,60,12)]:
            yy,xx=np.ogrid[:160,:240];m=((xx-cx)/rx)**2+((yy-cy)/ry)**2<=1;img[m]=img[m]*.8+np.array(bot)*.2-12
        return np.clip(img,0,255)
    def frame(s,f):
        r=s.r;img=s.bg.copy();sh=0
        if s.slide and f<s.slide:sh=int((1-f/s.slide)*-240)
        if sh:img=np.roll(img,sh,axis=1)
        # adversaires (petit rebond à l'arrivée)
        for o in s.opp:
            dy=0
            if s.kind!='combat' and getattr(s,'intro',-1)<=f<getattr(s,'intro',-1)+30:dy=-3*abs(math.sin((f-s.intro)/30*math.pi*3))
            if s.kind=='dresseur' and f<s.ball+30:continue
            vis=True
            for k,t in s.ev:
                if k=='coup' and t<=f<t+16 and (f//2)%2:vis=False
            if vis:
                a=o['a']
                if s.fade and f<s.intro+s.fdl:
                    k=0 if f<s.intro else (f-s.intro)/s.fdl;a=a.copy();a[...,:3]=a[...,:3]*(.3+.7*k)+np.array([40,30,60])*(1-k)*.5
                blit(img,a,o['c'][0]+sh,o['c'][1]+s.ofs+dy)
        # joueur
        if f>=s.send+25 or s.kind=='combat':blit(img,s.pl,s.plc[0],s.plc[1]+4)
        # Poké Ball qui s'ouvre (particules qui s'écartent du centre)
        for bc,bt in ([(s.plc,s.send)] + ([((176,40),s.ball)] if s.kind=='dresseur' else [])):
            a=f-bt
            if 0<=a<24:
                col=s.ballc if hasattr(s,'ballc') else (255,255,200)
                for i in range(12):
                    an=i/12*2*math.pi+a*.08;rr=3+a*1.6
                    img[int(np.clip(bc[1]+rr*math.sin(an),0,159)),int(np.clip(bc[0]+rr*math.cos(an),0,239))]=col
                    blit(img,SS,bc[0]+rr*math.cos(an),bc[1]+rr*math.sin(an),.7)
        # barres d'infos et boîte de texte
        img[12:40,8:104]=(248,248,232);img[30:33,40:40+int(56*s.hp)]=(88,208,128) if s.hp>.5 else (248,224,0)
        img[74:110,126:232]=(248,248,232);img[92:95,170:170+int(50*s.hp)]=(88,208,128) if s.hp>.5 else (248,224,0)
        img[112:160]=(40,80,104);img[118:154,4:236]=(248,248,248)
        for k,t in s.ev:self_fx(s,img,k,f-t)
        for T in s.T:
            if 0<=f-T['f']<40:draw_stars(img,f-T['f'],T['x']+sh,T['y'])
        for T in s.P:
            if 0<=f-T['f']<40:draw_stars(img,f-T['f'],T['x'],T['y'])
        if s.kind=='trans' and f<s.slide:
            # entrée en combat : barres noires et flash
            if f<s.tr+12:img[:]=0 if (f//3)%2 else 255
        return img

def self_fx(s,img,k,a):
    r=s.r
    if a<0:return
    if k=='meteores' and a<40:# étoiles jaunes du joueur vers l'adversaire, une toutes les 4 images
        for i in range(6):
            b=a-4*i
            if 0<=b<14:u=b/14;blit(img,SM if i%2 else SB,72+104*u+4*math.sin(b),80-40*u)
    elif k=='etincelles' and a<20:
        rr=random.Random(a*7+1)
        for i in range(10):
            x,y=176+rr.uniform(-30,30),40+rr.uniform(-28,28);img[int(y),int(x)-2:int(x)+3]=(255,240,80);img[int(y)-2:int(y)+3,int(x)]=(255,255,180)
    elif k=='gerbe' and a<24:
        for i in range(10):
            an=i/10*2*math.pi;rr=4+a*2;blit(img,SM,176+rr*math.cos(an),40+rr*math.sin(an))
    elif k=='anneau' and a<40:# anneau d'étoiles qui tourne (attaque qui ressemble au cercle du shiny)
        R=r.uniform(16,30) if not hasattr(s,'_R') else s._R;s._R=R
        for i in range(6):
            p=a*.25+i/6*2*math.pi;blit(img,SM if i else SB,176+R*math.sin(p),40+R*math.cos(p))
    elif k=='flash' and a<6:img[:]=img*.2+255*.8
    elif k=='sable' and a<50:
        rr=random.Random(5)
        for i in range(60):
            x=(rr.uniform(0,240)+a*6)%240;y=(rr.uniform(0,112)-a*3)%112;img[int(y),int(x):int(x)+2]=(220,170,90)
    elif k=='pluie' and a<50:
        rr=random.Random(9)
        for i in range(50):
            x=(rr.uniform(0,240)-a*3)%240;y=(rr.uniform(0,112)+a*8)%112
            for d in range(4):
                if 0<=y+d<112 and 0<=x-d/2<240:img[int(y+d),int(x-d/2)]=(200,220,255)
    elif k=='ble' and a<30:# Pokémon adverse qui scintille en jaune (attaque électrique)
        if (a//2)%2:
            yy,xx=np.ogrid[:160,:240];m=((xx-176)**2+(yy-40)**2)<26**2;img[m]=img[m]*.5+np.array([255,230,60])*.5

class Cam:
    def __init__(s,r,mode,scr=(240,160),box=BOX,out=(OW,OH)):
        s.r=r;s.mode=mode;s.scr=scr;s.box=box;s.out=out;SW,SH=scr
        s.fps={'emu':60,'carte':r.choice([60,30]),'webcam':r.choice([30,30,60])}[mode]
        W,H=1280,720
        if mode=='emu':
            k=r.choice([2,3,4]);s.q=[(0,0),(SW*k,0),(SW*k,SH*k),(0,SH*k)]
        elif mode=='carte':
            cw=min(1280,720*SW/SH);s.q=[((W-cw)/2,0),((W+cw)/2,0),((W+cw)/2,720),((W-cw)/2,720)]
        else:
            w=r.uniform(.45,.92)*min(W,H*SW/SH);h=w*SH/SW;x0=r.uniform(0,W-w);y0=r.uniform(0,max(1,H-h))
            j=lambda:(r.uniform(-.07,.07)*w,r.uniform(-.07,.07)*h)
            s.q=[(x0+a+j()[0],y0+b+j()[1]) for a,b in [(0,0),(w,0),(w,h),(0,h)]]
        s.blur=0 if mode=='emu' else (r.uniform(.3,.9) if mode=='carte' else r.uniform(.6,2.4))
        s.jq=95 if mode=='emu' else (r.randint(60,90) if mode=='carte' else r.randint(35,80))
        s.drop=0 if mode=='emu' else r.uniform(0,.08)
        s.wb=np.array([r.uniform(.85,1.15) for _ in range(3)]) if mode=='webcam' else np.ones(3)
        s.sat=r.uniform(.55,1) if mode=='webcam' else 1;s.gain=r.uniform(.7,1.25) if mode=='webcam' else 1
        s.gam=r.uniform(.8,1.25) if mode=='webcam' else 1;s.noise=r.uniform(1,6) if mode=='webcam' else 0
        s.moire=r.uniform(0,.12) if mode=='webcam' else 0;s.mf=(r.uniform(.02,.15),r.uniform(.02,.15))
        s.glare=r.uniform(0,60) if mode=='webcam' and r.random()<.5 else 0;s.gp=(r.random(),r.random())
        s.shake=r.uniform(0,.8) if mode=='webcam' else 0;s.drift=r.uniform(-1,1)*(r.uniform(0,.01) if mode=='webcam' else 0)
        s.zerr=(r.uniform(-.05,.05),r.uniform(-.05,.05),r.uniform(.94,1.06)) if mode=='webcam' else (r.uniform(-.02,.02),r.uniform(-.02,.02),r.uniform(.98,1.02))
        s.H=homog([(0,0),(SW,0),(SW,SH),(0,SH)],s.q)
        # zone de l'adversaire telle que l'utilisateur l'entourera (rectangle autour de la boîte vue par la caméra, un peu à côté)
        B=box;bx=[app(s.H,(B[0]+a,B[1]+b)) for a,b in [(0,0),(B[2],0),(B[2],B[3]),(0,B[3])]]
        x0,x1=min(p[0] for p in bx),max(p[0] for p in bx);y0,y1=min(p[1] for p in bx),max(p[1] for p in bx)
        w,h=(x1-x0)*s.zerr[2],(y1-y0)*s.zerr[2];cx,cy=(x0+x1)/2+s.zerr[0]*(x1-x0),(y0+y1)/2+s.zerr[1]*(y1-y0)
        s.z=(cx-w/2,cy-h/2,w,h)
    def shot(s,gimg,t):
        x0,y0,w,h=s.z;W,H=max(8,int(round(w))),max(8,int(round(h)))
        dx=s.drift*t*30+s.r.gauss(0,s.shake);dy=s.drift*t*20+s.r.gauss(0,s.shake)
        # image de la caméra dans la zone : pour chaque pixel de la zone, point de l'écran du jeu (homographie inverse)
        Hz=np.array([[1,0,x0-dx],[0,1,y0-dy],[0,0,1]]);M=np.linalg.inv(s.H)@Hz;M=M/M[2,2]
        k=4;up=Image.fromarray(gimg.astype(np.uint8)).resize((s.scr[0]*k,s.scr[1]*k),Image.NEAREST)
        S=np.diag([k,k,1])@M;S=S/S[2,2]
        im=up.transform((W,H),Image.PERSPECTIVE,tuple(S.flatten()[:8]),Image.BILINEAR,fillcolor=(20,20,20))
        if s.blur:im=im.filter(ImageFilter.GaussianBlur(s.blur*W/ (s.box[2]*4)))
        a=np.asarray(im).astype(np.float32)
        if s.mode=='webcam':
            g=a.mean(2,keepdims=True);a=g+(a-g)*s.sat;a=a*s.wb*s.gain
            yy,xx=np.mgrid[:H,:W]
            if s.moire:a*=1+s.moire*np.sin(2*np.pi*(xx*s.mf[0]+yy*s.mf[1]))[...,None]
            if s.glare:a+=s.glare*np.exp(-(((xx/W-s.gp[0])**2+(yy/H-s.gp[1])**2)/.08))[...,None]
            a=255*np.clip(a/255,0,1)**s.gam;a+=np.random.normal(0,s.noise,a.shape)
        a=np.clip(a,0,255).astype(np.uint8);b=io.BytesIO();Image.fromarray(a).save(b,'JPEG',quality=s.jq);b.seek(0)
        return np.asarray(Image.open(b).convert('RGBA').resize(s.out,Image.BOX))

def homog(src,dst):
    A=[]
    for (x,y),(u,v) in zip(src,dst):A+= [[x,y,1,0,0,0,-u*x,-u*y,-u],[0,0,0,x,y,1,-v*x,-v*y,-v]]
    _,_,V=np.linalg.svd(np.array(A,float));H=V[-1].reshape(3,3);return H/H[2,2]
def app(H,p):
    v=H@np.array([p[0],p[1],1.0]);return v[0]/v[2],v[1]/v[2]

KINDS=['shiny','shiny','shiny','normal','normal','joueur','combat','combat','double','trans','dresseur']
def clip(seed,kind,SP):
    r=random.Random(seed);np.random.seed(seed%(1<<31))
    if kind=='tout':kind=r.choice(KINDS)
    sc=Scene(r,SP,kind,seed);cam=Cam(r,r.choice(['emu','carte','webcam','webcam']))
    ph=r.uniform(0,1/cam.fps);fr=[];t=ph;prev=None
    while t*RATE<sc.N-1:
        f=int(t*RATE)
        if r.random()>=cam.drop:
            g=sc.frame(f)
            if cam.fps==30 and cam.mode!='emu':g=(g+sc.frame(f+1))/2  # pose de 1/30 s : 2 images mélangées
            fr.append((t*1000+r.gauss(0,1.5 if cam.mode=='webcam' else .3),cam.shot(g,t)))
        t+=1/cam.fps
    fr.sort(key=lambda x:x[0])
    head={'seed':seed,'kind':kind,'bg':sc.bgk,'cam':cam.mode,'fps':cam.fps,'blur':round(cam.blur,2),'jq':cam.jq,
          'T':[{'t':T['f']*1000/RATE,'x':T['x'],'y':T['y']} for T in sc.T],'P':[{'t':T['f']*1000/RATE} for T in sc.P],'n':len(fr)}
    return head,fr

def main():
    a=sys.argv[1:];png=None
    if '--png' in a:i=a.index('--png');png=a[i+1];a=a[:i]+a[i+2:]
    s0,n=int(a[0]),int(a[1]);kind=a[2] if len(a)>2 else 'tout';SP=load()
    out=sys.stdout.buffer
    for s in range(s0,s0+n):
        h,fr=clip(s,kind,SP)
        if png:
            for i,(t,im) in enumerate(fr):Image.fromarray(im).save(f'{png}/c{s}_{i:03d}_{int(t)}.png')
        out.write((json.dumps(h)+'\n').encode())
        for t,im in fr:out.write(struct.pack('<d',t));out.write(np.ascontiguousarray(im,np.uint8).tobytes())
        out.flush()
if __name__=='__main__':main()
