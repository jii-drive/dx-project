"""소냐 파비콘 시안: 16x16 픽셀 그림을 SVG와 비교 그림(PNG)으로 만듭니다."""
from PIL import Image, ImageDraw, ImageFont
C=dict(G='#2d694d',D='#1f4b37',g='#4f9a72',k='#5a3520',h='#8a5a32',s='#f0c9a0',e='#231a12',w='#fff8f5',m='#c2685a',
       y='#f4c542',o='#d49b35',r='#9b2e1b',b='#3f6ea5',c='#f1e4c6',p='#e8a08c',t='#c9b8a0')
def grid(rows):
    assert len(rows)==16 and all(len(r)==16 for r in rows),[(i,len(r)) for i,r in enumerate(rows) if len(r)!=16]; return [list(r) for r in rows]
def blank(): return [['.']*16 for _ in range(16)]
def R(a,x,y,w,h,c):
    for j in range(y,y+h):
        for i in range(x,x+w): a[j][i]=c
def tile(c):
    a=blank(); R(a,0,0,16,16,c)
    for x,y in((0,0),(15,0),(0,15),(15,15)): a[y][x]='.'
    return a
face=grid([".GGGGGGGGGGGGGG.","GGGGkkkkkkkkGGGG","GGGkhhhhhhhhkGGG","GGkhhhhhhhhhhkGG","GGkhhhhshhhhhkGG","GGkhshssshsshkGG",
"GGkssssssssssKGG".replace('K','k'),"GGkoooossooookGG","GGkoweooooewokGG","GGkoweossoewokGG","GGkoooossooookGG","GGkpsssssssspkGG",
"GGkhsssmmssshkGG","GGkhhsssssshhkGG","GGkhwwwsswwwhkGG",".GkggwwggwwggkG."[:16]])
def glassesbook():
    a=blank(); R(a,2,0,12,16,'e'); R(a,3,1,10,12,'G'); R(a,3,1,2,12,'D'); R(a,3,13,10,2,'c'); R(a,3,13,1,2,'D')
    for x in(4,9): R(a,x,4,4,4,'y'); R(a,x+1,5,2,2,'w'); a[6][x+1 if x==9 else x+2]='e'
    R(a,8,5,1,1,'y'); a[9][7]='w';a[10][8]='w';a[9][10]='w';a[10][9]='w'
    return a
def shelf():
    a=tile('k'); R(a,2,2,12,12,'e')
    R(a,2,4,3,9,'r');R(a,2,6,3,1,'y'); R(a,5,3,2,10,'c'); R(a,7,5,3,8,'g');R(a,7,10,3,1,'c')
    for i in range(8): R(a,10+(i+1)//3,5+i,2,1,'o')
    R(a,1,13,14,2,'h'); return a
def stamp():
    a=blank(); R(a,2,0,12,16,'r');R(a,0,2,16,12,'r');R(a,1,1,14,14,'r')
    R(a,3,2,10,12,'w');R(a,2,3,12,10,'w');R(a,4,3,8,10,'r');R(a,3,4,10,8,'r')
    # 해냈어요 체크
    for i in range(3): R(a,4+i,7+i,1,3,'w')
    for i in range(5): R(a,7+i,9-i,1,3,'w')
    return a
def openbook():
    a=tile('G'); R(a,1,6,14,7,'e'); R(a,2,5,5,7,'w');R(a,9,5,5,7,'w');R(a,7,6,2,7,'t')
    for y in(7,9): R(a,3,y,3,1,'t');R(a,10,y,3,1,'t')
    R(a,10,5,2,5,'r');a[9][10]='r';a[10][10]='r';a[10][11]='r';a[9][11]='w';a[10][11]='w';a[10][10]='w';a[9][10]='w';R(a,10,5,2,4,'r');
    for x,y in((4,1),(3,2),(4,2),(5,2),(4,3),(11,2),(8,3)): a[y][x]='y'
    return a
def letter():
    a=blank(); R(a,1,0,14,16,'e');R(a,2,1,12,12,'G');R(a,2,1,2,12,'D');R(a,2,13,12,2,'c')
    R(a,6,2,6,2,'w');R(a,5,3,2,3,'w');R(a,6,6,5,2,'w');R(a,10,7,2,3,'w');R(a,5,10,6,2,'w');R(a,11,3,1,1,'w'); return a
opts=[('1','sonia-face','소냐 얼굴',face),('2','book-glasses','안경 쓴 책',glassesbook()),('3','bookshelf','작은 서가',shelf()),
      ('4','stamp','도장',stamp()),('5','open-book','펼친 책',openbook()),('6','letter-s','S 책',letter())]
def img(a,z):
    im=Image.new('RGBA',(16,16))
    for y in range(16):
        for x in range(16):
            if a[y][x]!='.': im.putpixel((x,y),tuple(int(C[a[y][x]][i:i+2],16) for i in(1,3,5))+(255,))
    return im.resize((16*z,16*z),0)
for n,f,_,a in opts:
    rects=''.join(f'<rect x="{x}" y="{y}" width="1" height="1" fill="{C[a[y][x]]}"/>' for y in range(16) for x in range(16) if a[y][x]!='.')
    open(f'{n}-{f}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">{rects}</svg>\n')
F=lambda s:ImageFont.truetype('/System/Library/Fonts/AppleSDGothicNeo.ttc',s)
S=Image.new('RGB',(1200,960),'#fff8f5');d=ImageDraw.Draw(S)
for i,(n,_,name,a) in enumerate(opts):
    X=30+(i%3)*390;Y=30+(i//3)*465
    d.rectangle((X,Y,X+360,Y+435),fill='#fdebde',outline='#231a12',width=3)
    big=img(a,12);S.paste(big,(X+84,Y+20),big); d.text((X+180,Y+240),f'{n}. {name}',font=F(28),fill='#231a12',anchor='mm')
    for k,(bg,tab,fg) in enumerate((('#dee1e6','#ffffff','#202124'),('#202124','#35363a','#e8eaed'))):
        y=Y+272+k*76; d.rectangle((X+16,y,X+344,y+64),fill=bg); d.rounded_rectangle((X+28,y+10,X+300,y+64),10,fill=tab)
        ic=img(a,2);S.paste(ic,(X+42,y+21),ic); d.text((X+86,y+37),'소냐 도서관',font=F(22),fill=fg,anchor='lm')
S.save('compare.png')
