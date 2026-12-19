"""Lit les sprites fixes de la 3e génération (famille 'em') dans docs/p/u.png (tables UO et M de index.html).
Utilisé par synth.py pour fabriquer des combats d'essai. Rien n'est écrit dans le dépôt."""
import re,json,io,os
from PIL import Image
D=os.path.join(os.path.dirname(__file__),'..','..','docs')
def load(fam='em',back=False):
    s=open(os.path.join(D,'index.html'),encoding='utf8').read()
    UO=list(map(int,re.search(r'\bUO=\[([0-9,]+)\]',s).group(1).split(',')))
    j=s[re.search(r'\bM=\{"df"',s).start()+2:];d=0
    for i,c in enumerate(j):
        d+=(c=='{')-(c=='}')
        if d==0:break
    M=json.loads(j[:i+1]);B=open(os.path.join(D,'p','u.png'),'rb').read();out=[]
    for k in M[fam]:
        o,n=UO[k*2],UO[k*2+1]
        if n>0:out.append(Image.open(io.BytesIO(B[o:o+n])).convert('RGBA'))
    return out
if __name__=='__main__':
    L=load();print(len(L),L[0].size,L[24].size)
