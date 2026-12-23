import struct,zlib,wave,io,random
def png(w=8,h=8):
    raw=b''.join(b'\0'+bytes([200,30,30,255])*w for _ in range(h))
    def ch(t,d):return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,8,6,0,0,0))+ch(b'IDAT',zlib.compress(raw))+ch(b'IEND',b'')
def wav():
    b=io.BytesIO();w=wave.open(b,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(b''.join(struct.pack('<h',int(8000*((i//10)%2*2-1))) for i in range(400)));w.close();return b.getvalue()
def cfb(path):
    S=512;A=b'\x00'*37+wav()+b'\x00'*20            # stream pequeno (mini stream)
    B=random.Random(1).randbytes(2000)+png()+random.Random(2).randbytes(3000)   # stream grande (>4096)
    nm=(len(A)+63)//64;mini=A+b'\0'*(nm*64-len(A));ms_sec=(len(mini)+S-1)//S;mini+=b'\0'*(ms_sec*S-len(mini))
    nb=(len(B)+S-1)//S;B+=b'\0'*(nb*S-len(B))
    # setores: 0 FAT,1 dir,2 miniFAT,3.. ministream,depois B
    n=3+ms_sec+nb;FAT=[0xFFFFFFFD,0xFFFFFFFE,0xFFFFFFFE]
    FAT+=[3+i+1 for i in range(ms_sec-1)]+[0xFFFFFFFE];ib=3+ms_sec
    FAT+=[ib+i+1 for i in range(nb-1)]+[0xFFFFFFFE];FAT+=[0xFFFFFFFF]*(128-len(FAT))
    mf=[i+1 for i in range(nm-1)]+[0xFFFFFFFE];mf+=[0xFFFFFFFF]*(128-len(mf))
    def ent(nome,tp,esq,dr,fil,ini,tam):
        n=nome.encode('utf-16-le')+b'\0\0';return n.ljust(64,b'\0')+struct.pack('<HBBIII',len(n),tp,1,esq,dr,fil)+b'\0'*(16+4+8+8)+struct.pack('<IQ',ini,tam)[0:4]+struct.pack('<I',tam)+b'\0\0\0\0'
    d=ent('Root Entry',5,0xFFFFFFFF,0xFFFFFFFF,1,3,len(mini))
    d+=ent('Pequeno',2,0xFFFFFFFF,2,0xFFFFFFFF,0,len(A))
    d+=ent('Grande',2,0xFFFFFFFF,0xFFFFFFFF,0xFFFFFFFF,ib,len(B))
    d+=ent('',0,0,0,0,0,0)
    h=bytes([0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1])+b'\0'*16+struct.pack('<HHHHH',0x3E,3,0xFFFE,9,6)+b'\0'*6+struct.pack('<IIIIIIIII',0,1,1,0,4096,2,1,0xFFFFFFFE,0)
    h+=struct.pack('<I',0)+b'\xff\xff\xff\xff'*108;h=h[:76]+struct.pack('<I',0)+b'\xff\xff\xff\xff'*108
    h=h.ljust(512,b'\0')
    out=h+struct.pack('<128I',*FAT)+d.ljust(512,b'\0')+struct.pack('<128I',*mf)+mini+B
    open(path,'wb').write(out)
if __name__=='__main__':
    import sys;cfb(sys.argv[1] if len(sys.argv)>1 else 'teste-cfb.fla')
