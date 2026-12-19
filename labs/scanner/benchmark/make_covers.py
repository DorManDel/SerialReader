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
def photo(im,seed):
    r=random.Random(seed);np.random.seed(seed);W,H=1500,2000
    bg=np.full((H,W,3),(70,95,120),np.uint8);bg=cv2.add(bg,np.random.randint(0,25,bg.shape,np.uint8))
    h,w=im.shape[:2];j=lambda:r.randint(-45,45)
    dst=np.float32([[250+j(),250+j()],[1250+j(),250+j()],[1250+j(),1750+j()],[250+j(),1750+j()]])
    M=cv2.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]),dst)
    cv2.warpPerspective(im,M,(W,H),dst=bg,borderMode=cv2.BORDER_TRANSPARENT)
    g=np.tile(np.linspace(1.12,.72,W,dtype=np.float32)[None,:,None],(H,1,3));x=np.clip(bg*g,0,255).astype(np.uint8)
    x=cv2.GaussianBlur(x,(0,0),1.7);return cv2.add(x,np.random.randint(0,16,x.shape,np.uint8))
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=br.new_page(viewport={'width':800,'height':1200})
    for i,b in enumerate(B):
        pg.set_content(html(b));im=cv2.imdecode(np.frombuffer(pg.screenshot(),np.uint8),1)
        cv2.imwrite(str(out/f'{i:02d}-clean.jpg'),im,[1,92]);ph=photo(im,i);cv2.imwrite(str(out/f'{i:02d}-photo.jpg'),ph,[1,85])
        # Phone-style file: sensor pixels sideways, orientation 6 in a little-endian (Android-style) EXIF header.
        side=Image.fromarray(cv2.cvtColor(cv2.rotate(ph,cv2.ROTATE_90_COUNTERCLOCKWISE),cv2.COLOR_BGR2RGB))
        ex=b'Exif\0\0II*\0\x08\0\0\0'+struct.pack('<H',1)+struct.pack('<HHIHH',0x112,3,1,6,0)+b'\0\0\0\0'
        side.save(out/f'{i:02d}-exif.jpg',quality=85,exif=ex)
    br.close()
