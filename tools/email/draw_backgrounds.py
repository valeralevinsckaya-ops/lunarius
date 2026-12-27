from PIL import Image, ImageDraw, ImageFilter
import random
S=4
def lerp(a,b,t): return tuple(int(a[i]+(b[i]-a[i])*t) for i in range(3))
C0,C1,C2=(0x2A,0x23,0x40),(0x4A,0x3A,0x8C),(0x6E,0x56,0xCF)
def bg(w,h):
    im=Image.new('RGB',(w,h)); px=im.load()
    for y in range(h):
        for x in range(w):
            t=min(1,max(0,(x/w*0.45+y/h*0.75)))
            px[x,y]=lerp(C0,C1,t/0.7) if t<0.7 else lerp(C1,C2,(t-0.7)/0.3)
    return im
def scene(w,h,consts,seed,nstars):
    W,H=w*S,h*S
    base=bg(W//8,H//8).resize((W,H),Image.BICUBIC).convert('RGBA')
    rnd=random.Random(seed)
    halo=Image.new('RGBA',(W,H),(0,0,0,0)); hd=ImageDraw.Draw(halo)
    sharp=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(sharp)
    for _ in range(nstars):
        x,y=rnd.uniform(0,W),rnd.uniform(0,H); r=rnd.choice([0.45,0.45,0.6,0.8])*S
        d.ellipse((x-r,y-r,x+r,y+r),fill=(255,255,255,rnd.randint(50,150)))
    for pts,edges,col,keys in consts:
        P=[(x*S,y*S) for x,y in pts]
        for a,b in edges: d.line((P[a],P[b]),fill=col+(85,),width=max(2,int(S*0.55)))
        for i,(x,y) in enumerate(P):
            key=i in keys; r=(1.9 if key else 1.25)*S
            g=r*(3.0 if key else 2.2); hd.ellipse((x-g,y-g,x+g,y+g),fill=col+(110 if key else 70,))
            d.ellipse((x-r,y-r,x+r,y+r),fill=(255,255,255,255))
            if key:  # тонкие лучи
                L=7*S
                for dx,dy in ((1,0),(0,1)):
                    d.line((x-dx*L,y-dy*L,x+dx*L,y+dy*L),fill=(255,255,255,120),width=max(1,int(S*0.3)))
    halo=halo.filter(ImageFilter.GaussianBlur(S*2.5))
    out=Image.alpha_composite(Image.alpha_composite(base,halo),sharp).convert('RGB')
    return out.resize((w*2,h*2),Image.LANCZOS)
PINK=(0xF2,0x9A,0xAA); LIL=(0xD6,0xCA,0xFF)
ch=lambda n:[(i,i+1) for i in range(n-1)]
# шапка 600x420 CSS: верхняя полоса и края, центр свободен под заголовок
dipper=([(30,52),(60,40),(90,46),(118,60),(124,88),(160,94),(156,66)],ch(7)+[(6,3)],LIL,{3,6})
cass=([(440,34),(468,66),(500,40),(532,72),(566,38)],ch(5),PINK,{2})
crown=([(214,22),(228,36),(248,42),(268,36),(282,22)],ch(5),PINK,{2})
tri=([(372,20),(392,30),(380,48)],[(0,1),(1,2),(2,0)],LIL,{0})
sideL=([(22,180),(44,206),(30,238),(58,262)],ch(4),PINK,{1})
sideR=([(578,170),(556,196),(572,226),(546,254),(570,280)],ch(5),LIL,{3})
head=scene(600,420,[dipper,cass,crown,tri,sideL,sideR],7,110)
head.save('img/email-header-v2.jpg',quality=88,optimize=True)
# подвал 600x200 CSS: созвездия у краев
f1=([(20,60),(44,78),(36,106),(70,118),(92,98)],ch(5),LIL,{3})
f2=([(506,58),(532,48),(560,70),(582,96),(554,118)],ch(5),PINK,{2})
f3=([(120,152),(146,140),(172,154)],ch(3),PINK,{1})
f4=([(430,150),(456,160),(480,144)],ch(3),LIL,{1})
foot=scene(600,200,[f1,f2,f3,f4],11,50)
foot.save('img/email-footer-v2.jpg',quality=88,optimize=True)
