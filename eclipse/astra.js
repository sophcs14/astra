/* Astra viva: deforma a própria arte dela em WebGL (crina, cauda, asas, respiração, piscar, olhar).
   Nada é redesenhado em cima do personagem além das pálpebras. Coordenadas em pixels da arte original (1448x1086).
   O estado vem de body[data-astra], que só muda com trabalho real. */
(()=>{
const box=document.querySelector('.art');if(!box||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const VS='attribute vec2 a;varying vec2 p;uniform vec4 view;void main(){p=view.xy+(a*vec2(.5,-.5)+.5)*view.zw;gl_Position=vec4(a,0.,1.);}';
const FS=`precision highp float;varying vec2 p;uniform sampler2D tex;uniform vec2 size,gaze;uniform float t,lid,arc,breath,smile,wide,sway;
float g(vec2 q,vec2 c,vec2 r){vec2 d=(q-c)/r;return exp(-dot(d,d));}
vec3 eye(vec3 col,vec2 q,vec2 c,vec2 r,vec2 ax,float px){
 vec2 v=q-c,d=vec2(v.x*ax.y-v.y*ax.x,v.x*ax.x+v.y*ax.y)/r;float e=length(d);if(e>1.12)return col;
 float x2=d.x*d.x,L=mix(-1.25,.62,lid),edge=mix(L-.28*x2,-.12+.62*x2,arc),shut=smoothstep(.93,1.,max(lid,arc)),s=px/r.y;
 float cover=max(1.-smoothstep(edge-s,edge+s,d.y),shut)*(1.-smoothstep(1.01,1.07,e));
 vec3 skin=vec3(.694,.863,.996);col=mix(col,skin,cover*step(.02,max(lid,arc)));
 float line=(1.-smoothstep(.055,.055+2.*s,abs(d.y-edge)))*(1.-smoothstep(.94,1.02,e))*smoothstep(.16,.3,max(lid,arc));
 return mix(col,vec3(.07,.02,.12),line);}
void main(){
 vec2 q=p;float face=1.-g(p,vec2(625.,395.),vec2(105.,100.));
 float body=g(p,vec2(740.,650.),vec2(190.,160.));q-=body*vec2((p.x-740.)*.016,(p.y-700.)*.020)*breath;
 q.y+=g(p,vec2(620.,390.),vec2(230.,230.))*breath*2.6;
 float m=g(p,vec2(455.,590.),vec2(125.,200.))*smoothstep(300.,620.,p.y)*face;q.x-=m*sway*(sin(t*1.15+p.y*.011)*8.+sin(t*.63+p.y*.02)*3.);q.y-=m*sway*cos(t*.9+p.x*.02)*2.;
 float k=g(p,vec2(1010.,610.),vec2(140.,180.))*smoothstep(860.,1010.,p.x);q.x-=k*sway*(sin(t*.95+p.y*.012)*9.+sin(t*.5)*4.);q.y-=k*sway*sin(t*.8+p.x*.015)*5.;
 q.y-=g(p,vec2(800.,420.),vec2(100.,95.))*sway*(sin(t*1.5)*2.4);
 q.y-=g(q,vec2(605.,437.),vec2(13.,9.))*smile*-3.5;
 vec2 a1=normalize(vec2(.27,.96)),a2=vec2(0.,1.);vec2 c1=vec2(574.,389.),c2=vec2(649.,376.),s=q;
 float e1=length((q-c1)/vec2(17.,30.)),e2=length((q-c2)/vec2(35.,40.));
 s-=gaze*(1.-smoothstep(.35,.9,e2))+gaze*.55*(1.-smoothstep(.35,.9,e1));
 s=mix(s,c2+(s-c2)/(1.-.07*wide),1.-smoothstep(.3,.95,e2));
 vec3 c=texture2D(tex,s/size).rgb;float px=dFd;
 float lash=smoothstep(.93,1.,max(lid,arc));c=mix(c,vec3(.694,.863,.996),lash*max(1.-smoothstep(.9,1.05,length((q-vec2(686.,343.))/17.)),1.-smoothstep(.9,1.05,length((q-vec2(686.,396.))/vec2(13.,14.)))));
 c=mix(c,vec3(.694,.863,.996),lash*(1.-smoothstep(.85,1.,length((q-vec2(625.,404.))/vec2(19.,15.)))));
 c=eye(c,q,c1,vec2(18.5,32.),a1,px);c=eye(c,q,vec2(649.,374.),vec2(37.5,40.5),a2,px);gl_FragColor=vec4(c,1.);}`;
const W=1448,H=1086,cv=document.createElement('canvas');cv.setAttribute('aria-hidden','true');
const gl=cv.getContext('webgl',{alpha:false,antialias:false,depth:false,powerPreference:'low-power'});if(!gl)return; // sem WebGL fica a arte parada com a animação simples
const U={};let ok=false,ready=false;
function build(img){
 const pr=gl.createProgram();for(const[ty,src]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS.replace('float px=dFd;','float px=1.6;')]]){const s=gl.createShader(ty);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(pr,s)}
 gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const a=gl.getAttribLocation(pr,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);
 for(const n of['view','size','gaze','t','lid','arc','breath','smile','wide','sway'])U[n]=gl.getUniformLocation(pr,n);gl.uniform2f(U.size,W,H);ok=true}

/* Cada estado: olhar, pálpebra, sorriso, ritmo da respiração e da crina. */
const MOOD={idle:{lid:0,sway:1,br:.24},thinking:{lid:.27,gx:4,gy:-5,sway:1.1,br:.3},analyze:{lid:.1,scan:1,sway:1,br:.3},watch:{lid:.04,scan:.6,sway:1,br:.26},work:{lid:.34,gx:-3,gy:4,sway:1.2,br:.36},wait:{lid:.1,gx:3,gy:0,smile:.4,sway:.8,br:.2},happy:{arc:1,smile:1,sway:1.6,br:.45},alert:{lid:0,wide:1,gx:0,gy:1,sway:.7,br:.5}};
const s={lid:0,arc:0,gx:0,gy:0,smile:0,wide:0,sway:1},st={ms:0,frames:0,at:performance.now(),cost:0,fps:0};let last=0,phase=0,hair=0,nextBlink=2,blink=-1,clock=0,raf=0;
function pose(dt,force){
 const m=MOOD[force||document.body.dataset.astra]||MOOD.idle,k=1-Math.exp(-dt*9);clock+=dt;
 for(const n of['lid','arc','smile','wide','sway'])s[n]+=((m[n]||(n==='sway'?1:0))-s[n])*k;
 const scan=m.scan?Math.sin(clock*1.3)*5*m.scan:0;s.gx+=((m.gx||0)+scan-s.gx)*k;s.gy+=((m.gy||0)-s.gy)*k;phase+=dt*m.br*6.283;hair+=dt*s.sway;
 nextBlink-=dt;if(nextBlink<0&&blink<0){blink=0;nextBlink=2.4+Math.random()*4.2}
 let b=0;if(blink>=0){blink+=dt;const x=blink/.2;b=x>=1?0:Math.sin(Math.PI*x)**.6;if(x>=1)blink=-1}return Math.max(s.lid,b)}
function paint(lid,arc=s.arc){
 const w=box.clientWidth,h=box.clientHeight;if(!w||!h)return;const d=Math.min(devicePixelRatio||1,1.5),cw=Math.round(w*d),ch=Math.round(h*d);if(cv.width!==cw||cv.height!==ch){cv.width=cw;cv.height=ch;gl.viewport(0,0,cw,ch)}
 const bw=1.54*w,bh=bw*H/W,sx=W/bw; // mesmo enquadramento do CSS: 45% 43% / 154% auto
 gl.uniform4f(U.view,-.45*(w-bw)*sx,-.43*(h-bh)*sx,w*sx,h*sx);gl.uniform1f(U.t,hair%6283);gl.uniform1f(U.lid,lid);gl.uniform1f(U.arc,arc);gl.uniform1f(U.breath,Math.sin(phase));gl.uniform2f(U.gaze,s.gx,s.gy);gl.uniform1f(U.smile,s.smile);gl.uniform1f(U.wide,s.wide);gl.uniform1f(U.sway,s.sway);gl.drawArrays(gl.TRIANGLES,0,3)}
function frame(now){
 raf=0;if(!ok||document.hidden||!box.offsetParent||!seen){last=0;return}raf=requestAnimationFrame(frame);
 const calm=['idle','wait','watch'].includes(document.body.dataset.astra)&&blink<0,gap=calm?1000/20:1000/30;if(last&&now-last<gap-2)return;
 const dt=last?Math.min(.1,(now-last)/1000):.016;last=now;const a=performance.now();paint(pose(dt));st.ms+=performance.now()-a;st.frames++;
 if(a-st.at>=2000){const secs=(a-st.at)/1000;st.cost=st.ms/secs;st.fps=st.frames/secs;st.ms=st.frames=0;st.at=a}
 if(!ready){ready=true;box.classList.add('astra-gl')}}
let seen=true;const go=()=>{if(!raf&&ok){st.ms=st.frames=0;st.at=performance.now();raf=requestAnimationFrame(frame)}};
new IntersectionObserver(e=>{seen=e.at(-1).isIntersecting;go()}).observe(box);document.addEventListener('visibilitychange',go);buttons.forEach(b=>b.addEventListener('click',go));
cv.addEventListener('webglcontextlost',e=>{e.preventDefault();ok=false;ready=false;box.classList.remove('astra-gl')});cv.addEventListener('webglcontextrestored',()=>{try{build(img);go()}catch{}});
const img=new Image(),url=/url\("?(data:[^")]+)/.exec(getComputedStyle(box).backgroundImage);
if(url){img.src=url[1];img.decode().then(()=>{if(img.naturalWidth!==W||img.naturalHeight!==H)return;build(img);box.append(cv);go()}).catch(e=>console.warn('Animação da Astra indisponível:',e.message))}
window.eclipseAstra={get stats(){return{active:ready&&!!raf,js_ms_por_s:+st.cost.toFixed(2),quadros_s:+st.fps.toFixed(1)}},MOOD,preview(mood,lid){for(let i=0;i<60;i++)pose(.05,mood);paint(lid??s.lid);return cv.toDataURL('image/png')}};
})();
