from PIL import Image, ImageDraw, ImageFilter
import random, math
S=4  # сверхвыборка: рисуем в 4x от CSS-пикселя, сохраняем в 2x
def lerp(a,b,t): return tuple(int(a[i]+(b[i]-a[i])*t) for i in range(3))
C0,C1,C2=(0x2A,0x23,0x40),(0x4A,0x3A,0x8C),(0x6E,0x56,0xCF)
def bg(w,h):
    im=Image.new('RGB',(w,h)); px=im.load()
    for y in range(h):
        for x in range(w):
            t=min(1,max(0,(x/w*0.45+y/h*0.75)))
            px[x,y]=lerp(C0,C1,t/0.7) if t<0.7 else lerp(C1,C2,(t-0.7)/0.3)
    return im
def glow(layer,x,y,r,col):
    d=ImageDraw.Draw(layer); d.ellipse((x-r,y-r,x+r,y+r),fill=col)
def scene(w,h,consts,seed,nstars):
    W,H=w*S,h*S
    base=bg(W//8,H//8).resize((W,H),Image.BICUBIC)
    rnd=random.Random(seed)
    halo=Image.new('RGBA',(W,H),(0,0,0,0)); sharp=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(sharp)
    for _ in range(nstars):
        x,y=rnd.uniform(0,W),rnd.uniform(0,H); r=rnd.choice([1,1,1.4,1.8])*S*0.55
        a=rnd.randint(90,200); d.ellipse((x-r,y-r,x+r,y+r),fill=(255,255,255,a))
    for pts,edges,col in consts:
        P=[(x*S,y*S) for x,y in pts]
        for a,b in edges: d.line((P[a],P[b]),fill=col+(150,),width=int(S*1.1))
        for i,(x,y) in enumerate(P):
            big=(i%3==0); r=(3.4 if big else 2.4)*S
            glow(halo,x,y,r*3.2,col+(150,)); d.ellipse((x-r,y-r,x+r,y+r),fill=(255,255,255,255))
    halo=halo.filter(ImageFilter.GaussianBlur(S*4))
    out=Image.alpha_composite(Image.alpha_composite(base.convert('RGBA'),halo),sharp).convert('RGB')
    return out.resize((w*2,h*2),Image.LANCZOS)
PINK=(0xF2,0x76,0x8A); LIL=(0xC9,0xB8,0xFF)
chain=lambda n:[(i,i+1) for i in range(n-1)]
# шапка 600x620 CSS: созвездия в верхней полосе слева и справа от надписи и по бокам ниже
dipper=([(28,58),(62,44),(96,50),(128,66),(136,98),(176,104),(172,72)],chain(7)+[(6,3)],LIL)
cass=([(430,40),(462,78),(498,48),(534,84),(570,46)],chain(5),PINK)
tri=([(388,18),(410,30),(396,52)],[(0,1),(1,2),(2,0)],LIL)
crown=([(206,22),(222,40),(244,46),(266,38),(280,20)],chain(5),PINK)
head=scene(600,620,[dipper,cass,tri,crown],7,150)
head.save('img/email-header-v1.jpg',quality=86,optimize=True)
# подвал 600x200 CSS
f1=([(26,36),(58,60),(48,96),(92,112),(124,84),(98,48)],chain(6)+[(5,1)],LIL)
f2=([(476,30),(506,52),(540,40),(574,70),(548,104),(512,92)],chain(6)+[(5,1)],PINK)
f3=([(150,150),(180,134),(214,152)],chain(3),PINK)
f4=([(392,148),(424,160),(452,140)],chain(3),LIL)
foot=scene(600,200,[f1,f2,f3,f4],11,70)
foot.save('img/email-footer-v1.jpg',quality=86,optimize=True)
import os; print([ (f,os.path.getsize('img/'+f)) for f in os.listdir('img')])
