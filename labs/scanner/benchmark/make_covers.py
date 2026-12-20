# Synthetic covers only: generated text on plain backgrounds, real bibliographic titles, no cover artwork.
import json,sys,io,random,struct
from pathlib import Path
import numpy as np,cv2
from PIL import Image
from playwright.sync_api import sync_playwright
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
B=json.loads(Path(sys.argv[2]).read_text())['covers']
def html(b):
    rtl=b['lang']=='he';title='<br>'.join(b['lines'])
    a=f'<div style="font-size:{b.get("as",46)}px;margin:30px 0">{b["author"]}</div>'
    t=f'<div style="font-size:{b.get("ts",100)}px;font-weight:700;line-height:1.12">{title}</div>'
    n=f'<div style="font-size:30px;margin:26px 0">{b.get("blurb","")}</div>'
    body=(n+a+t) if b.get('top') else (n+t+a)
    return f'<body style="margin:0;width:800px;height:1200px;background:{b["bg"]};color:{b["fg"]};font-family:{b["font"]};text-align:center;display:flex;flex-direction:column;justify-content:space-evenly;direction:{"rtl" if rtl else "ltr"}">{body}</body>'
STYLES=['letter-spacing:.28em;font-weight:400','-webkit-text-stroke:3px currentColor;color:transparent','transform:skewY(-9deg) skewX(-12deg);font-style:italic','font-family:FreeSerif;font-weight:400;text-shadow:7px 7px 0 #0008','transform:scaleX(.52);font-size:150px','background:repeating-linear-gradient(45deg,#0003 0 9px,transparent 9px 22px);letter-spacing:-.05em']
def styled(b,i):return html(b).replace('font-weight:700;line-height:1.12','line-height:1.12;'+STYLES[i%len(STYLES)]).replace('<body style="','<body style="background-image:radial-gradient(circle at 30% 70%,#0004,transparent 60%),linear-gradient(120deg,transparent 40%,#fff3 50%,transparent 60%);')
def photo(im,seed):
    r=random.Random(seed);np.random.seed(seed);W,H=1500,2000
    bg=np.full((H,W,3),(70,95,120),np.uint8);bg=cv2.add(bg,np.random.randint(0,25,bg.shape,np.uint8))
    h,w=im.shape[:2];j=lambda:r.randint(-45,45)
    dst=np.float32([[250+j(),250+j()],[1250+j(),250+j()],[1250+j(),1750+j()],[250+j(),1750+j()]])
    M=cv2.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]),dst)
    cv2.warpPerspective(im,M,(W,H),dst=bg,borderMode=cv2.BORDER_TRANSPARENT)
    g=np.tile(np.linspace(1.12,.72,W,dtype=np.float32)[None,:,None],(H,1,3));x=np.clip(bg*g,0,255).astype(np.uint8)
    x=cv2.GaussianBlur(x,(0,0),1.7);return cv2.add(x,np.random.randint(0,16,x.shape,np.uint8))
def hard(ph,seed):
    """Phone-photo problems on the same covers, one at a time and all together."""
    H,W=ph.shape[:2];r=random.Random(1000+seed);np.random.seed(1000+seed);out={}
    out['blur']=cv2.GaussianBlur(ph,(0,0),5.5)
    k=np.zeros((25,25),np.float32);cv2.line(k,(0,r.randint(4,20)),(24,r.randint(4,20)),1,1);out['shake']=cv2.filter2D(ph,-1,k/k.sum())
    g=np.zeros((H,W),np.float32);cv2.ellipse(g,(r.randint(500,1000),r.randint(500,1300)),(r.randint(200,330),r.randint(350,600)),r.randint(0,180),0,360,1,-1);g=cv2.GaussianBlur(cv2.resize(g,(W//4,H//4)),(0,0),28);g=cv2.resize(g,(W,H))[...,None];out['glare']=np.clip(ph+g*235,0,255).astype(np.uint8)
    d=r.choice([-1,1]);q=np.float32([[0,0],[W,0],[W,H],[0,H]]);t=np.float32([[W*.12,H*.10],[W*.92,H*.0],[W*.98,H*.98],[W*.0,H*.80]]) if d>0 else np.float32([[W*.08,0],[W*.88,H*.10],[W,H*.80],[W*.02,H*.98]]);out['tilt']=cv2.warpPerspective(ph,cv2.getPerspectiveTransform(q,t),(W,H),borderValue=(60,70,80))
    dark=(ph.astype(np.float32)*.20+6);out['dark']=np.clip(dark+np.random.normal(0,7,ph.shape),0,255).astype(np.uint8)
    turn=cv2.getRotationMatrix2D((W/2,H/2),r.choice([-14,-10,10,14]),.92);out['turned']=cv2.warpAffine(ph,turn,(W,H),borderValue=(60,70,80))
    m=cv2.GaussianBlur(out['tilt'],(0,0),2.6);m=np.clip(m.astype(np.float32)*.45+g*110+np.random.normal(0,6,ph.shape),0,255).astype(np.uint8);out['all']=m
    return out
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=br.new_page(viewport={'width':800,'height':1200})
    for i,b in enumerate(B):
        pg.set_content(html(b));im=cv2.imdecode(np.frombuffer(pg.screenshot(),np.uint8),1)
        cv2.imwrite(str(out/f'{i:02d}-clean.jpg'),im,[1,92]);ph=photo(im,i);pg.set_content(styled(b,i));cv2.imwrite(str(out/f'{i:02d}-type.jpg'),photo(cv2.imdecode(np.frombuffer(pg.screenshot(),np.uint8),1),i),[1,85]);cv2.imwrite(str(out/f'{i:02d}-photo.jpg'),ph,[1,85])
        for name,x in hard(ph,i).items():cv2.imwrite(str(out/f'{i:02d}-{name}.jpg'),x,[1,82])
        # Phone-style file: sensor pixels sideways, orientation 6 in a little-endian (Android-style) EXIF header.
        side=Image.fromarray(cv2.cvtColor(cv2.rotate(ph,cv2.ROTATE_90_COUNTERCLOCKWISE),cv2.COLOR_BGR2RGB))
        ex=b'Exif\0\0II*\0\x08\0\0\0'+struct.pack('<H',1)+struct.pack('<HHIHH',0x112,3,1,6,0)+b'\0\0\0\0'
        side.save(out/f'{i:02d}-exif.jpg',quality=85,exif=ex)
    br.close()
