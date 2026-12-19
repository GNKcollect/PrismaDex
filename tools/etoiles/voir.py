import sys,json,math,os
from PIL import Image,ImageDraw
from synth import clip,stars,BOX
from sprites import load
seed,kind,out=int(sys.argv[1]),sys.argv[2],sys.argv[3]
D=json.load(open(os.path.join(out,f'voir_{seed}.json')));h,F=D['h'],D['F']
_,fr=clip(seed,kind,load())
T=[x['t'] for x in h['T']];t0=float(sys.argv[4]) if len(sys.argv)>4 else T[0] if T else (next((f['ev']['t0'] for f in F if f['ev']),F[len(F)//2]['t']))
sel=[k for k,f in enumerate(F) if t0-150<=f['t']<=t0+900][:32]
K=3;W=Image.new('RGB',(8*128*K,((len(sel)+7)//8)*(88*K+14)),'black');d=ImageDraw.Draw(W)
hyp=None
if len(sys.argv)>4:
    hyp=min([f['ev'] for f in F if f['ev']],key=lambda e:abs(e['t0']-t0))
if hyp is None:
    for f in F:
        if f['ev']:hyp=f['ev']
for n,k in enumerate(sel):
    f=F[k];im=Image.fromarray(fr[k][1]).convert('RGB').resize((128*K,88*K),Image.NEAREST);x0,y0=(n%8)*128*K,(n//8)*(88*K+14);W.paste(im,(x0,y0))
    P=lambda x,y:(x0+(x-BOX[0])*K,y0+(y-BOX[1])*K)
    for bx,by,a in f['b']:
        X,Y=P(bx,by);r=max(3,math.sqrt(a)*K/2);d.ellipse([X-r,Y-r,X+r,Y+r],outline=(255,255,255))
    H=hyp
    if H:
        ff=(f['t']-H['t0'])*59.7275/1000
        for sx,sy,cl in stars(math.floor(ff) if ff>=1 else -99):
            X,Y=P(H['x']+H['s']*sx,H['y']+H['s']*sy);d.line([X-4,Y,X+4,Y],fill=(255,140,0));d.line([X,Y-4,X,Y+4],fill=(255,140,0))
    d.text((x0+2,y0+88*K),f"{int(f['t'])}ms{' OCC' if f['busy'] else ''}{' EV'+str(f['ev']['lvl']) if f['ev'] else ''}",fill=(255,255,0) if f['ev'] else (200,200,200))
W.save(os.path.join(out,f'voir_{seed}.png'));print(h);print('événements',[f['ev'] for f in F if f['ev']])
