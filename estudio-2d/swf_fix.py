"""Gera SWFs sintéticos (zlib e LZMA) para os testes: um retângulo vermelho + um sprite com um quadrado azul, mais um DoAction."""
import struct,zlib,lzma
class BW:
    def __init__(s):s.b=[];
    def u(s,v,n):
        for i in range(n-1,-1,-1):s.b.append((v>>i)&1)
    def s_(s,v,n):s.u(v&((1<<n)-1),n)
    def al(s):
        while len(s.b)%8:s.b.append(0)
    def by(s):
        s.al();return bytes(int(''.join(map(str,s.b[i:i+8])),2) for i in range(0,len(s.b),8))
def rect(x0,x1,y0,y1,n=16):
    w=BW();w.u(n,5);[w.s_(v,n) for v in (x0,x1,y0,y1)];return w.by()
def mat(tx,ty,n=14):
    w=BW();w.u(0,1);w.u(0,1);w.u(n,5);w.s_(tx,n);w.s_(ty,n);return w.by()
def shape(id,cor,w,h,x=0,y=0,fill=None):
    b=BW();b.al()
    d=struct.pack('<H',id)+rect(0,w,0,h)
    d+=bytes([1])+(fill if fill is not None else bytes([0,*cor]))+bytes([0])
    b.u(1,4);b.u(0,4)
    b.u(0,1);b.u(0b00101,5);b.u(12,5);b.s_(x,12);b.s_(y,12);b.u(1,1)  # moveTo + fill1=1
    for dx,dy in((w,0),(0,h),(-w,0),(0,-h)):
        b.u(1,1);b.u(1,1);b.u(10,4);b.u(1,1);b.s_(dx,12);b.s_(dy,12)
    b.u(0,1);b.u(0,5)
    return d+b.by()
def matr(sc,rot,tx,ty):
    import math
    w=BW();k=20;a=int(sc*math.cos(rot)*65536);b=int(sc*math.sin(rot)*65536)
    w.u(1,1);w.u(k,5);w.s_(a,k);w.s_(a,k);w.u(1,1);w.u(k,5);w.s_(b,k);w.s_(-b,k);w.u(16,5);w.s_(tx,16);w.s_(ty,16);return w.by()
def mover(dep,sc,rot,tx,ty,alfa):
    w=BW();w.u(0,1);w.u(1,1);w.u(10,4);[w.s_(256,10) for _ in range(3)];w.s_(int(alfa*256),10);cx=w.by()
    return tag(26,bytes([1|4|8])+struct.pack('<H',dep)+matr(sc,rot,tx,ty)+cx)
def tag(t,d):return struct.pack('<HI',(t<<6)|63,len(d))+d
def place(dep,id,tx,ty):return tag(26,bytes([6])+struct.pack('<HH',dep,id)+mat(tx,ty))
def swf(comp,anim=False):
    sp=struct.pack('<HH',3,1)+place(1,2,0,0)+tag(1,b'')+tag(0,b'')
    corpo=rect(0,11000,0,8000)+struct.pack('<BBH',0,24,2 if anim else 1)
    corpo+=tag(2,shape(1,(255,0,0),2000,1200,0,0))+tag(2,shape(2,(0,0,255),800,800,0,0))+tag(39,sp)
    corpo+=place(1,1,1000,1000)+place(2,3,4000,2000)+tag(12,bytes([0,0]))
    grad=bytes([0x10])+mat(0,0)+bytes([2,0,255,0,0,255,255,0,0]) # linear: 0 vermelho -> 255 amarelo? (ratio,r,g,b)
    grad=bytes([0x10])+mat(0,0)+bytes([2, 0,255,0,0, 255,0,0,255])
    px=bytes([255,255,0,0, 255,0,255,0, 255,0,0,255, 255,9,9,9]);bmp=struct.pack('<HBHH',7,5,2,2)+zlib.compress(px)
    bfill=bytes([0x40])+struct.pack('<H',7)+mat(0,0)
    corpo+=tag(2,shape(4,(0,0,0),1000,500,0,0,grad))+tag(36,bmp)+tag(2,shape(5,(0,0,0),1000,500,0,0,bfill))+place(3,4,100,100)+place(4,5,2000,100)
    corpo+=tag(1,b'')
    if anim:corpo+=mover(1,2.0,0.7854,3000,1000,0.5)+tag(1,b'')
    corpo+=tag(0,b'')
    tot=8+len(corpo)
    if comp=='zlib':return b'CWS\x09'+struct.pack('<I',tot)+zlib.compress(corpo)
    if comp=='lzma':
        r=lzma.compress(corpo,format=lzma.FORMAT_ALONE,filters=[{'id':lzma.FILTER_LZMA1,'lc':3,'lp':0,'pb':2,'dict_size':1<<16}])
        s=r[13:];return b'ZWS\x0d'+struct.pack('<I',tot)+struct.pack('<I',len(s))+r[:5]+s
    return b'FWS\x09'+struct.pack('<I',tot)+corpo
