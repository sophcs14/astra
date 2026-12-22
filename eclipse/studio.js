/* Eclipse Studio: descrição por tipo de peça e editor local de texturas (não usa IA nem internet). */
(()=>{
const KIND={livre:['Livre',''],bloco:['Textura de bloco','textura de bloco para Minecraft, vista frontal plana, sem perspectiva, sem sombra projetada, bordas que se repetem sem emenda, preenchendo todo o quadro'],item:['Ícone de item','ícone de item para Minecraft, objeto único e centralizado, contorno legível em tamanho pequeno, fundo liso de uma só cor'],pelagem:['Referência de pelagem','folha de referência de pelagem de cavalo, vista lateral, luz neutra e uniforme, padrão de cor bem visível, fundo cinza-claro liso'],conceito:['Arte de conceito','arte de conceito, composição clara, luz coerente'],ui:['Elemento de interface','elemento de interface de jogo, plano, limpo, legível, fundo liso de uma só cor, sem texto']};
const sel=$('stuKind');sel.replaceChildren(...Object.entries(KIND).map(([k,v])=>new Option(v[0],k)));
function prompt(){const t=$('assetPrompt').value.trim(),k=KIND[sel.value][1];return k&&t?t+'. Formato: '+k+'.':t}

/* ---------- processamento puro em ImageData ---------- */
function shrink(src,w,h){ // média por área, ponderada pela transparência: sem franjas nem serrilhado aleatório
 const o=new ImageData(w,h),a=src.data,sx=src.width/w,sy=src.height/h;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const x0=Math.floor(x*sx),x1=Math.max(x0+1,Math.floor((x+1)*sx)),y0=Math.floor(y*sy),y1=Math.max(y0+1,Math.floor((y+1)*sy));let r=0,g=0,b=0,al=0,c=0;
  for(let j=y0;j<y1&&j<src.height;j++)for(let i=x0;i<x1&&i<src.width;i++){const p=(j*src.width+i)*4,q=a[p+3];r+=a[p]*q;g+=a[p+1]*q;b+=a[p+2]*q;al+=q;c++}
  const p=(y*w+x)*4;if(al){o.data[p]=r/al;o.data[p+1]=g/al;o.data[p+2]=b/al}o.data[p+3]=c?al/c:0}return o}
function palette(img,k){ // corte mediano + 4 refinamentos
 const a=img.data,px=[];for(let i=0;i<a.length;i+=4)if(a[i+3]>127)px.push([a[i],a[i+1],a[i+2]]);if(!px.length)return[];
 const step=Math.max(1,Math.floor(px.length/20000)),s=px.filter((_,i)=>i%step===0);let boxes=[s];
 const span=b=>{let best=[0,0];for(let c=0;c<3;c++){let lo=255,hi=0;for(const p of b){if(p[c]<lo)lo=p[c];if(p[c]>hi)hi=p[c]}if(hi-lo>best[0])best=[hi-lo,c]}return best};
 while(boxes.length<k){let i=-1,m=0,c=0;boxes.forEach((b,j)=>{if(b.length<2)return;const[w,x]=span(b);if(w*Math.sqrt(b.length)>m){m=w*Math.sqrt(b.length);i=j;c=x}});if(i<0)break;const b=boxes[i].sort((x,y)=>x[c]-y[c]),h=b.length>>1;boxes.splice(i,1,b.slice(0,h),b.slice(h))}
 let pal=boxes.map(b=>[0,1,2].map(c=>b.reduce((t,p)=>t+p[c],0)/b.length));
 for(let z=0;z<4;z++){const sum=pal.map(()=>[0,0,0,0]);for(const p of s){const t=sum[near(pal,p[0],p[1],p[2])];t[0]+=p[0];t[1]+=p[1];t[2]+=p[2];t[3]++}pal=pal.map((c,i)=>sum[i][3]?[0,1,2].map(j=>sum[i][j]/sum[i][3]):c)}return pal.map(c=>c.map(Math.round))}
function near(pal,r,g,b){let d=1e9,k=0;for(let i=0;i<pal.length;i++){const p=pal[i],x=2*(p[0]-r)**2+4*(p[1]-g)**2+3*(p[2]-b)**2;if(x<d){d=x;k=i}}return k}
function quantize(img,k){const pal=palette(img,k),a=img.data;if(!pal.length)return img;for(let i=0;i<a.length;i+=4){if(a[i+3]<=127){a[i]=a[i+1]=a[i+2]=a[i+3]=0;continue}const c=pal[near(pal,a[i],a[i+1],a[i+2])];a[i]=c[0];a[i+1]=c[1];a[i+2]=c[2];a[i+3]=255}return img}
function cutout(img,tol){ // remove só o fundo ligado às bordas; detalhes internos da mesma cor ficam
 const{width:w,height:h,data:a}=img,seen=new Uint8Array(w*h),q=[],ref=[];for(const p of[0,w-1,(h-1)*w,h*w-1])ref.push([a[p*4],a[p*4+1],a[p*4+2]]);
 const ok=p=>ref.some(c=>Math.abs(a[p*4]-c[0])+Math.abs(a[p*4+1]-c[1])+Math.abs(a[p*4+2]-c[2])<=tol*3);const push=p=>{if(!seen[p]&&ok(p)){seen[p]=1;q.push(p)}};
 for(let x=0;x<w;x++){push(x);push((h-1)*w+x)}for(let y=0;y<h;y++){push(y*w);push(y*w+w-1)}
 while(q.length){const p=q.pop(),x=p%w,y=(p-x)/w;a[p*4+3]=0;if(x)push(p-1);if(x<w-1)push(p+1);if(y)push(p-w);if(y<h-1)push(p+w)}return img}
function seamless(img){ // funde a faixa de cada borda com o lado oposto, para repetir sem emenda
 const{width:w,height:h}=img;let a=Float32Array.from(img.data);const pass=(len,other,at)=>{const m=Math.max(1,Math.floor(len/4)),b=a.slice();for(let o=0;o<other;o++)for(let i=0;i<m;i++){const t=.5*(1-(i+.5)/m);for(let c=0;c<4;c++){const l=at(i,o)+c,r=at(len-1-i,o)+c;b[l]=a[l]*(1-t)+a[r]*t;b[r]=a[r]*(1-t)+a[l]*t}}a=b};
 pass(w,h,(i,o)=>(o*w+i)*4);pass(h,w,(i,o)=>(i*w+o)*4);img.data.set(a.map(Math.round));return img}

function adjust(img,bri,con,sat,hue){ // matiz e saturação mantendo a luminosidade percebida
 const a=img.data,r=hue*Math.PI/180,c=Math.cos(r),s=Math.sin(r),k=1+sat/100,g=1+con/75,R=.213,G=.715,B=.072,m=[R+c*(1-R)-s*R,G-c*G-s*G,B-c*B+s*(1-B),R-c*R+s*.143,G+c*(1-G)+s*.14,B-c*B-s*.283,R-c*R-s*(1-R),G-c*G+s*G,B+c*(1-B)+s*B];
 for(let i=0;i<a.length;i+=4){const x=a[i],y=a[i+1],z=a[i+2],l=R*x+G*y+B*z;for(let q=0;q<3;q++)a[i+q]=((l+(m[q*3]*x+m[q*3+1]*y+m[q*3+2]*z-l)*k)-128)*g+128+bri}return img}
function turn(img,flip){const w=img.width,h=img.height,o=flip?new ImageData(w,h):new ImageData(h,w);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=(y*w+x)*4,q=flip?(y*w+w-1-x)*4:(x*h+h-1-y)*4;for(let c=0;c<4;c++)o.data[q+c]=img.data[p+c]}return o}

/* ---------- editor: sempre parte do original ---------- */
let source=null,result=null;const out=$('stuOut'),ox=out.getContext('2d');
async function load(src,name){const im=new Image();im.src=src;await im.decode();const k=Math.min(1,2048/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*k));c.height=Math.max(1,Math.round(im.naturalHeight*k));const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0,c.width,c.height);source={img:x.getImageData(0,0,c.width,c.height),src,name:name||'textura'};$('stuEditor').hidden=false;$('stuName').value=source.name.replace(/\.[^.]+$/,'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9_]+/g,'_').slice(0,40)||'textura';apply()}
function apply(){if(!source)return;const size=+$('stuSize').value,col=+$('stuColors').value;let d=new ImageData(new Uint8ClampedArray(source.img.data),source.img.width,source.img.height);
 if($('stuCut').checked)d=cutout(d,+$('stuTol').value);
 const ad=['stuBri','stuCon','stuSat','stuHue'].map(i=>+$(i).value);if(ad.some(Boolean))d=adjust(d,...ad);
 if(size){const k=size/Math.max(d.width,d.height);if(k<1)d=shrink(d,Math.max(1,Math.round(d.width*k)),Math.max(1,Math.round(d.height*k)))}
 if($('stuSeam').checked)d=seamless(d);if(col)d=quantize(d,col);result=d;
 const t=document.createElement('canvas');t.width=d.width;t.height=d.height;t.getContext('2d').putImageData(d,0,0);const rep=$('stuTile').checked?3:1,z=Math.max(1,Math.floor(384/(Math.max(d.width,d.height)*rep))),fit=Math.min(1,768/(Math.max(d.width,d.height)*rep*z));out.width=Math.round(d.width*rep*z*fit);out.height=Math.round(d.height*rep*z*fit);ox.imageSmoothingEnabled=fit<1;
 const w=out.width/rep,h=out.height/rep;for(let y=0;y<rep;y++)for(let x=0;x<rep;x++)ox.drawImage(t,x*w,y*h,w,h);
 const set=new Set();for(let i=0;i<d.data.length&&set.size<1025;i+=4)if(d.data[i+3])set.add(d.data[i]<<16|d.data[i+1]<<8|d.data[i+2]);$('stuInfo').textContent=d.width+'×'+d.height+' pixels · '+(set.size>1024?'mais de 1.024':set.size)+' cores'}
function png(){const c=document.createElement('canvas');c.width=result.width;c.height=result.height;c.getContext('2d').putImageData(result,0,0);return c.toDataURL('image/png')}
$('stuFlip').onclick=()=>{if(source){source.img=turn(source.img,true);apply()}};$('stuTurn').onclick=()=>{if(source){source.img=turn(source.img,false);apply()}};$('stuReset').onclick=()=>{for(const i of['stuBri','stuCon','stuSat','stuHue'])$(i).value=0;apply()};
for(const id of['stuBri','stuCon','stuSat','stuHue','stuSize','stuColors','stuCut','stuTol','stuSeam','stuTile'])$(id).addEventListener('input',()=>{try{apply()}catch(e){$('stuInfo').textContent='Não foi possível aplicar: '+e.message}});
$('stuSend').onclick=()=>{if(!result)return;const L=window.eclipseLink;if(!L?.active?.ready){$('stuInfo').textContent='Conecte o Ally em Dispositivos para enviar.';return}const name=($('stuName').value.trim().replace(/[^a-z0-9_\-]/gi,'_')||'textura')+'.png';$('stuInfo').textContent='Aprove o recebimento no Ally.';L.sendFiles([new File([L.unb64(png().split(',')[1])],name,{type:'image/png'})]).then(()=>$('stuInfo').textContent=$('elkFileStatus').textContent)};
$('stuKeep').onclick=async()=>{if(!result)return;try{await window.eclipseHistory.store('images',{id:'stu'+Date.now(),t:Date.now(),prompt:$('stuName').value||'textura',src:png(),p:window.eclipseWork?.project?.id});window.eclipseImages.gallery();$('stuInfo').textContent='Guardada na galeria.'}catch(e){$('stuInfo').textContent='Não foi possível guardar: '+e.message}};
const drop=$('stuDrop');for(const e of['dragenter','dragover'])drop.addEventListener(e,x=>{x.preventDefault();drop.classList.add('over')});for(const e of['dragleave','drop'])drop.addEventListener(e,x=>{x.preventDefault();drop.classList.remove('over')});
const read=f=>{if(!f||!/^image\/(png|jpeg|webp|gif)$/.test(f.type)){$('stuInfo').textContent='Use uma imagem PNG, JPEG ou WebP.';return}if(f.size>30*1048576){$('stuInfo').textContent='A imagem passa de 30 MB.';return}const r=new FileReader();r.onload=()=>{$('assetPreview').src=r.result;load(r.result,f.name).catch(()=>$('stuInfo').textContent='Essa imagem não pôde ser aberta.')};r.readAsDataURL(f)};
drop.addEventListener('drop',e=>read(e.dataTransfer?.files?.[0]));$('assetFile').addEventListener('change',e=>read(e.target.files?.[0]));
/** Referência reduzida para o provedor (só quando a opção está marcada). */
function reference(){if(!$('stuRef').checked)return null;if(!source)throw Error('abra ou escolha uma imagem no editor para usar como referência');const k=Math.min(1,1024/Math.max(source.img.width,source.img.height)),c=document.createElement('canvas'),t=document.createElement('canvas');t.width=source.img.width;t.height=source.img.height;t.getContext('2d').putImageData(source.img,0,0);c.width=Math.round(t.width*k);c.height=Math.round(t.height*k);c.getContext('2d').drawImage(t,0,0,c.width,c.height);let u=c.toDataURL('image/png');if(u.length>3800000)u=c.toDataURL('image/jpeg',.9);return u.split(',')[1]}
window.eclipseStudio={prompt,load,reference,adjust,turn,shrink,quantize,cutout,seamless,palette,get result(){return result}};
})();
