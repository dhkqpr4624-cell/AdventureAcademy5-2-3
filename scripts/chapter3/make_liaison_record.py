# Phase 7: draws public/assets/chapter3/floor5/records/liaison-confirmation-record.png (연락원의 확인 기록 — no file
# was supplied). Needs Pillow and Noto Sans CJK. Prints the highlight boxes (% of the image) used in chapter3.css.
import json, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
random.seed(7)
W,H=1312,1199
FONT='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
f=lambda s: ImageFont.truetype(FONT, s, index=1)  # KR
img=Image.new('RGBA',(W,H),(0,0,0,0))
# paper polygon (slightly irregular)
pts=[(90,70),(1220,95),(1240,1110),(70,1130)]
def jag(a,b,n=26,amp=7):
    out=[]
    for i in range(n):
        t=i/n; x=a[0]+(b[0]-a[0])*t; y=a[1]+(b[1]-a[1])*t
        out.append((x+random.uniform(-amp,amp), y+random.uniform(-amp,amp)))
    return out
poly=[]
for i in range(4): poly+=jag(pts[i],pts[(i+1)%4])
paper=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(paper)
d.polygon(poly, fill=(241,217,168,255))
# shading / stains
shade=Image.new('L',(W,H),0); ds=ImageDraw.Draw(shade)
for _ in range(14):
    x,y=random.randint(120,1180),random.randint(120,1080); r=random.randint(40,150)
    ds.ellipse((x-r,y-r,x+r,y+r), fill=random.randint(18,40))
shade=shade.filter(ImageFilter.GaussianBlur(40))
stain=Image.new('RGBA',(W,H),(150,100,45,0)); stain.putalpha(shade)
mask=Image.new('L',(W,H),0); ImageDraw.Draw(mask).polygon(poly, fill=255)
stain.putalpha(Image.composite(shade, Image.new('L',(W,H),0), mask))
paper=Image.alpha_composite(paper, stain)
ImageDraw.Draw(paper).line(poly+[poly[0]], fill=(84,52,28,255), width=10, joint='curve')
img=Image.alpha_composite(img, paper)
d=ImageDraw.Draw(img)
INK=(70,40,22,255); RED=(176,40,36,255)
d.text((165,140),'연락원 확인 기록', font=f(84), fill=INK)
d.line([(165,252),(880,262)], fill=RED, width=9)
rows=[('머문 곳','국경 마을 객주 뒷방'),('운반 업무','아론 — 길 안내 및 연락'),('','테오 — 식량·약품 확인'),('물품 내역','좁쌀 두 자루 · 말린 고기'),('','상처 약 한 상자 · 붕대 천')]
y=318; boxes={}
for k,v in rows:
    if k: d.text((170,y),k, font=f(50), fill=(120,70,35,255)); d.text((215+250,y),':', font=f(50), fill=(120,70,35,255))
    d.text((505,y),v, font=f(52), fill=INK)
    y+=92
boxes['duties']=[150,400,1130,y-10]
# confirmation sentence (two lines)
d.line([(160,y+18),(1150,y+22)], fill=(150,100,55,255), width=4)
y+=48
for line in ['위 식량과 약품은 원정대가 대신','전하였음을 확인함.']:
    d.text((170,y),line, font=f(54), fill=INK); y+=86
boxes['confirm']=[150,y-190,1000,y]
# seal: red circle + five-petal flower (same mark as the supply ledger)
cx,cy,R=1035,935,118
seal=Image.new('RGBA',(W,H),(0,0,0,0)); ds=ImageDraw.Draw(seal)
ds.ellipse((cx-R,cy-R,cx+R,cy+R), outline=RED, width=16)
for i in range(5):
    a=-math.pi/2+i*2*math.pi/5; px,py=cx+52*math.cos(a), cy+52*math.sin(a)
    ds.ellipse((px-40,py-40,px+40,py+40), fill=RED)
ds.ellipse((cx-20,cy-20,cx+20,cy+20), fill=(241,217,168,255))
seal=seal.rotate(-8, center=(cx,cy))
img=Image.alpha_composite(img, seal)
boxes['seal']=[cx-R-12,cy-R-12,cx+R+12,cy+R+12]
import sys; img.save(sys.argv[1] if len(sys.argv) > 1 else 'public/assets/chapter3/floor5/records/liaison-confirmation-record.png', optimize=True)
print(json.dumps({k:[round(v[0]/W*100,1),round(v[1]/H*100,1),round((v[2]-v[0])/W*100,1),round((v[3]-v[1])/H*100,1)] for k,v in boxes.items()}))
