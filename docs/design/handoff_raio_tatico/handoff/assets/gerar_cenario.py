from PIL import Image, ImageDraw
import random
random.seed(7)
W,H=640,67
im=Image.new('RGBA',(W,H),(0,0,0,0))
d=ImageDraw.Draw(im)
G=58
def R(x0,y0,x1,y1,c): d.rectangle([x0,y0,x1,y1],fill=c)
def P(pts,c,o=None): d.polygon(pts,fill=c,outline=o)
def E(x0,y0,x1,y1,c): d.ellipse([x0,y0,x1,y1],fill=c)
BLUE='#2f4f9a'; BLUE2='#2a4488'; BLUEH='#5f86d4'; CREAM='#f0e0c0'; WOOD='#8a5a34'
def tiles(poly_bbox,base,dark):
    x0,y0,x1,y1=poly_bbox
    for y in range(y0,y1+1):
        for x in range(x0,x1+1):
            if im.getpixel((x,y))[:3]==tuple(int(base[i:i+2],16) for i in (1,3,5)):
                if (y-y0)%3==2 or ((x+ (3 if ((y-y0)//3)%2 else 0))%6==0):
                    im.putpixel((x,y),tuple(int(dark[i:i+2],16) for i in (1,3,5))+(255,))
def kid(cx,yb,shirt,hair,skin='#f1c9a5',up=True):
    R(cx-2,yb-3,cx-1,yb,'#2a3a6a'); R(cx+1,yb-3,cx+2,yb,'#2a3a6a')
    R(cx-3,yb-10,cx+3,yb-4,shirt)
    if up:
        R(cx-5,yb-15,cx-4,yb-8,skin); R(cx+4,yb-15,cx+5,yb-8,skin)
    else:
        R(cx-5,yb-9,cx-4,yb-5,skin); R(cx+4,yb-9,cx+5,yb-5,skin)
    R(cx-3,yb-17,cx+3,yb-11,skin)
    R(cx-3,yb-18,cx+3,yb-15,hair); R(cx-4,yb-16,cx-3,yb-13,hair); R(cx+3,yb-16,cx+4,yb-13,hair)
    d.point((cx-1,yb-13),fill='#2a1a14'); d.point((cx+1,yb-13),fill='#2a1a14')
    d.point((cx,yb-11),fill='#c0584a')
def tree(cx,yb,r):
    R(cx-2,yb-r,cx+2,yb,'#6b4226'); R(cx+1,yb-r,cx+2,yb,'#523018')
    cy=yb-r-r//2
    for dx,dy,rr in [(-r*0.6,r*0.3,r*0.8),(r*0.6,r*0.3,r*0.8),(0,-r*0.4,r)]:
        E(cx+dx-rr-1,cy+dy-rr-1,cx+dx+rr+1,cy+dy+rr+1,'#1f5a2e')
    for dx,dy,rr in [(-r*0.6,r*0.3,r*0.8),(r*0.6,r*0.3,r*0.8),(0,-r*0.4,r)]:
        E(cx+dx-rr,cy+dy-rr,cx+dx+rr,cy+dy+rr,'#3f9a47')
    for dx,dy,rr in [(-r*0.2,-r*0.6,r*0.5),(-r*0.8,r*0.1,r*0.35),(r*0.5,-r*0.2,r*0.3)]:
        E(cx+dx-rr,cy+dy-rr,cx+dx+rr,cy+dy+rr,'#66c466')
    for dx,dy in [(r*0.6,r*0.7),(r*0.1,r*0.9),(-r*0.5,r*0.8)]:
        E(cx+dx-r*0.35,cy+dy-r*0.25,cx+dx+r*0.35,cy+dy+r*0.25,'#2d7a3a')
def bush(cx,yb,w):
    E(cx-w-1,yb-w//2-1,cx+w+1,yb+1,'#1f5a2e'); E(cx-w,yb-w//2,cx+w,yb,'#3f9a47'); E(cx-w//2,yb-w//2,cx,yb-w//4,'#66c466')
ox=30
# ---------- ESCOLA ----------
# parede principal
R(72+ox,34,150+ox,G,CREAM)
for x in range(72+ox,151+ox,13): R(x,34,x+1,G,WOOD)
R(72+ox,G-4,150+ox,G,'#a87a4a')
# telhado principal
P([(66+ox,16),(156+ox,16),(166+ox,35),(56+ox,35)],BLUE,'#1b2f66')
tiles((56+ox,17,166+ox,35),BLUE,BLUE2)
R(66+ox,15,156+ox,16,BLUEH)
R(56+ox,35,166+ox,36,'#1b2f66')
# frontão central
P([(90+ox,27),(111+ox,5),(132+ox,27)],'#2f4f9a','#1b2f66')
tiles((90+ox,6,132+ox,27),BLUE,BLUE2)
P([(94+ox,27),(111+ox,9),(128+ox,27)],None,'#6a90d8')
R(97+ox,27,125+ox,40,CREAM)
R(97+ox,27,125+ox,28,'#c9b898')
# logo da equipe (escudo vermelho com raio)
P([(104+ox,28),(118+ox,28),(118+ox,35),(111+ox,41),(104+ox,35)],'#d9382e','#ffffff')
P([(112+ox,29),(108+ox,35),(111+ox,35),(110+ox,40),(115+ox,33),(112+ox,33),(114+ox,29)],'#ffd24a')
# varanda e porta
P([(99+ox,42),(123+ox,42),(127+ox,47),(95+ox,47)],BLUE,'#1b2f66')
R(104+ox,47,118+ox,G,'#7a4a2a'); R(110+ox,47,111+ox,G,'#4a2a14')
for x in (106,113): R(x+ox,49,x+3+ox,54,'#cfe9ff')
R(100+ox,G,122+ox,G+2,'#b8b8c4')
# janelas
for x in (78,90,128,140):
    R(x+ox,41,x+9+ox,50,'#f4ead0'); R(x+1+ox,42,x+8+ox,49,'#7fb3e0'); R(x+4+ox,42,x+5+ox,49,'#f4ead0'); R(x+1+ox,45,x+8+ox,45,'#f4ead0')
# ---------- BANCO + TORCEDORES ----------
bx=196
R(bx,G-8,bx+34,G-6,'#b07a45'); R(bx+2,G-6,bx+3,G,'#6b4226'); R(bx+31,G-6,bx+32,G,'#6b4226')
for i,(c,h) in enumerate([('#d9382e','#6b3b1d'),('#e8a0b0','#2a1a12'),('#d9382e','#2a1a12')]):
    kid(bx+6+i*11,G-8,c,h,up=True)
# ---------- ARQUIBANCADA ----------
sx0,sx1=430,520
R(sx0-2,G-38,sx1+2,G-36,'#a0693a')
for x in range(sx0,sx1+1,15): R(x,G-38,x+1,G,'#8a5a34')
tiers=[(G-24,'#b8834a'),(G-15,'#c08a4e'),(G-6,'#c9945a')]
random.seed(3)
cols=['#d9382e','#3a6ad8','#3fbf6a','#e8a23a','#e58ab0','#8a5ad8']
hairs=['#2a1a12','#6b3b1d','#e0b04a','#1b1f3a']
for ti,(ty,c) in enumerate(tiers):
    n=7+ti
    for i in range(n):
        x=sx0+8+i*(sx1-sx0-16)//(n-1)+(0 if ti%2==0 else 2)
        kid(x,ty,random.choice(cols),random.choice(hairs),up=random.random()<.6)
    R(sx0,ty,sx1,ty+2,c); R(sx0,ty+2,sx1,ty+3,'#7a4a24')
R(sx0,G-3,sx1,G,'#8a5a34')
# ---------- ÁRVORES E ARBUSTOS ----------
tree(246,G,11); tree(266,G-1,8)
bush(288,G,7); bush(318,G,6)
tree(345,G,10)
bush(372,G,7)
tree(404,G,12)
bush(424,G,6); bush(528,G,7)
tree(540,G,10)
big=im.resize((W*3,H*3),Image.NEAREST)
big.save('/home/claude/rt/backdrop.png')
print(big.size)
