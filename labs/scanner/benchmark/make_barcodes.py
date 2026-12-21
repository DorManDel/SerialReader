# Synthetic EAN-13 barcodes on simulated back covers: size, rotation, blur, noise, glare.
import random,json,numpy as np,cv2,sys
from pathlib import Path
out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
L='0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011'.split();P='LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL'.split()
def bits(c):
    R=[''.join('10'[int(b)] for b in x) for x in L];G=[x[::-1] for x in R]
    return '101'+''.join((L if p=='L' else G)[int(d)] for p,d in zip(P[int(c[0])],c[1:7]))+'01010'+''.join(R[int(d)] for d in c[7:])+'101'
def isbn(r):
    s=r.choice(['978','978965'])  ;s+=''.join(str(r.randint(0,9)) for _ in range(12-len(s)));return s+str((10-sum(int(c)*(3 if i%2 else 1) for i,c in enumerate(s))%10)%10)
truth={}
for i in range(60):
    r=random.Random(i);code=isbn(r);m=r.choice([2,3,4,6]);W,H=3000,4000
    im=np.full((H,W,3),r.randint(150,235),np.uint8)
    for k in range(40):cv2.putText(im,'lorem ipsum dolor sit amet consectetur',(200,300+k*55),cv2.FONT_HERSHEY_SIMPLEX,1.3,(60,60,60),3)
    b=bits(code);bw=len(b)*m+20*m;bh=45*m;lab=np.full((bh+20*m,bw,3),250,np.uint8)
    for k,x in enumerate(b):
        if x=='1':lab[6*m:6*m+bh,(10+k)*m:(11+k)*m]=20
    x0,y0=r.randint(300,W-bw-300),r.randint(2700,H-bh-400);im[y0:y0+lab.shape[0],x0:x0+bw]=lab
    ang=r.choice([0,0,3,-6,12,90,180]);M=cv2.getRotationMatrix2D((W/2,H/2),ang,1 if ang not in(90,) else .74);im=cv2.warpAffine(im,M,(W,H),borderValue=(90,90,90))
    g=r.choice([0,.8,1.4,2.2]);im=cv2.GaussianBlur(im,(0,0),g) if g else im;np.random.seed(i);im=cv2.add(im,np.random.randint(0,22,im.shape,np.uint8))
    cv2.imwrite(str(out/f'{i:02d}.jpg'),im,[1,82]);truth[f'{i:02d}']=dict(code=code,module=m,angle=ang,blur=g)
(out/'truth.json').write_text(json.dumps(truth))
