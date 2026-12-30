/* Turns photo pixels into a chart. Pure functions, no page access.
   analyse(photo, crop, ops)  -> the cropped photo at one working size, with its drawn lines found and any background cleared
     ops: [{k:'clear'|'keep', x, y}] with x,y as fractions of the whole photo, or {k:'edges'} to clear in from the photo's edges
   convertPhoto(photo, {wide,cols,mode:'clean' (Flat)|'shaded'|'detailed',outline,crop:[x,y,w,h] as 0-1,ops}) -> {W,H,grid,pal} */
const Colour={};
{
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const hex=a=>'#'+a.map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('');
const LIN=Float32Array.from({length:256},(_,i)=>{const c=i/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4});
const toLab=(r,g,b)=>{ // linear rgb -> OKLab
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
};
const fromLab=([L,A,B])=>{
  const l=(L+.3963377774*A+.2158037573*B)**3,m=(L-.1055613458*A-.0638541728*B)**3,s=(L-.0894841775*A-1.291485548*B)**3;
  return hex([4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s].map(c=>255*(c<=.0031308?12.92*Math.max(c,0):1.055*c**(1/2.4)-.055)));
};
const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

/* Space for comparing colours: shading counts for less than hue, and a hint of colour is told apart from grey */
const view=(a,o,lw)=>{const C=Math.hypot(a[o+1],a[o+2]),k=1.7*.2/(C+.06);return[a[o]*lw,a[o+1]*k,a[o+2]*k]};

/* Crop and resize to a whole number of pixels per stitch, as OKLab */
function sample(src,[cx,cy,cw,ch],w,h,soft){
  const sw=src.width,sh=src.height,X=cx*sw,Y=cy*sh,kx=cw*sw/w,ky=ch*sh/h,px=src.data,out=new Float32Array(w*h*3);
  if(soft&&(kx<1||ky<1)){ // enlarging: blend neighbours so lines don't turn blocky
    for(let y=0;y<h;y++){const v=clamp(Y+(y+.5)*ky-.5,0,sh-1),y0=v|0,y1=Math.min(sh-1,y0+1),b=v-y0;for(let x=0;x<w;x++){const u=clamp(X+(x+.5)*kx-.5,0,sw-1),x0=u|0,x1=Math.min(sw-1,x0+1),a=u-x0,c=[0,0,0];
      for(let q=0;q<3;q++)c[q]=(LIN[px[(y0*sw+x0)*4+q]]*(1-a)+LIN[px[(y0*sw+x1)*4+q]]*a)*(1-b)+(LIN[px[(y1*sw+x0)*4+q]]*(1-a)+LIN[px[(y1*sw+x1)*4+q]]*a)*b;out.set(toLab(c[0],c[1],c[2]),(y*w+x)*3)}}
    return out}
  for(let y=0;y<h;y++){const y0=Math.min(sh-1,Math.floor(Y+y*ky)),y1=clamp(Math.floor(Y+(y+1)*ky),y0+1,sh);
    for(let x=0;x<w;x++){const x0=Math.min(sw-1,Math.floor(X+x*kx)),x1=clamp(Math.floor(X+(x+1)*kx),x0+1,sw);let r=0,g=0,b=0;
      for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){const o=(j*sw+i)*4;r+=LIN[px[o]];g+=LIN[px[o+1]];b+=LIN[px[o+2]]}
      const c=(y1-y0)*(x1-x0),l=toLab(r/c,g/c,b/c),o=(y*w+x)*3;out[o]=l[0];out[o+1]=l[1];out[o+2]=l[2]}}
  return out}

function resize(p,sw,sh,w,h){const o=new Float32Array(w*h*3),kx=sw/w,ky=sh/h;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const x0=Math.min(sw-1,(x*kx)|0),x1=clamp(Math.ceil((x+1)*kx),x0+1,sw),y0=Math.min(sh-1,(y*ky)|0),y1=clamp(Math.ceil((y+1)*ky),y0+1,sh);let c=0,A=0,B=0,C=0;for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){const q=(j*sw+i)*3;A+=p[q];B+=p[q+1];C+=p[q+2];c++}const q=(y*w+x)*3;o[q]=A/c;o[q+1]=B/c;o[q+2]=C/c}
  return o}

/* Kuwahara filter: each pixel takes the average of its flattest neighbouring square, which removes noise and sharpens soft edges */
function kuwahara(p,w,h,r){
  const W1=w+1,sum=[0,1,2,3].map(()=>new Float64Array(W1*(h+1)));
  for(let y=0;y<h;y++){const run=[0,0,0,0];for(let x=0;x<w;x++){const o=(y*w+x)*3,a=p[o],b=p[o+1],c=p[o+2];run[0]+=a;run[1]+=b;run[2]+=c;run[3]+=a*a+b*b+c*c;
    for(let q=0;q<4;q++)sum[q][(y+1)*W1+x+1]=sum[q][y*W1+x+1]+run[q]}}
  const[S0,S1,S2,S3]=sum,out=new Float32Array(p.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let best=1e9,A=0,B=0,C=0;
    for(let q=0;q<4;q++){const x0=Math.max(0,q&1?x:x-r),x1=Math.min(w,(q&1?x+r:x)+1),y0=Math.max(0,q&2?y:y-r),y1=Math.min(h,(q&2?y+r:y)+1),n=(x1-x0)*(y1-y0);
      const i=y1*W1+x1,j=y0*W1+x1,k=y1*W1+x0,l=y0*W1+x0,a=(S0[i]-S0[j]-S0[k]+S0[l])/n,b=(S1[i]-S1[j]-S1[k]+S1[l])/n,c=(S2[i]-S2[j]-S2[k]+S2[l])/n,v=(S3[i]-S3[j]-S3[k]+S3[l])/n-a*a-b*b-c*c+1e-4/n;
      if(v<best){best=v;A=a;B=b;C=c}}
    const o=(y*w+x)*3;out[o]=A;out[o+1]=B;out[o+2]=C}
  return out}

/* 1 in flat areas, near 0 on edges */
function flatness(p,w,h){const f=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=(y*w+x)*3,r=(x<w-1?o+3:o),l=(x>0?o-3:o),d=(y<h-1?o+w*3:o),u=(y>0?o-w*3:o);let g=0;
    for(let q=0;q<3;q++)g+=(p[r+q]-p[l+q])**2+(p[d+q]-p[u+q])**2;f[y*w+x]=1/(1+g/.0025)}
  return f}

/* ---------- drawn lines ---------- */
/* running max (or min) over a window of 2r+1, rows then columns */
function spread(a,w,h,r,max){let src=a;
  for(const across of[true,false]){const out=new Float32Array(a.length),n=across?w:h,m=across?h:w,st=across?1:w,sl=across?w:1,q=new Int32Array(n);
    for(let l=0;l<m;l++){const o=l*sl;let hd=0,tl=0;for(let i=0;i<n+r;i++){if(i<n){const v=src[o+i*st];while(tl>hd&&(max?src[o+q[tl-1]*st]<=v:src[o+q[tl-1]*st]>=v))tl--;q[tl++]=i}
      const c=i-r;if(c>=0){while(q[hd]<c-r)hd++;out[o+c*st]=src[o+q[hd]*st]}}}
    src=out}
  return src}
/* Thin dark strokes. Returns a mask, the ink colour, the usual stroke width, and whether this looks like a drawing */
function findLines(p,w,h){const n=w*h,L=new Float32Array(n);for(let i=0;i<n;i++)L[i]=p[i*3];
  const r=Math.max(4,Math.round(Math.max(w,h)*.016)),shut=spread(spread(L,w,h,r,true),w,h,r,false),mask=new Uint8Array(n),q=[];
  const dark=i=>Math.hypot(p[i*3+1],p[i*3+2])<.075+Math.max(0,.3-L[i])*.1;
  for(let i=0;i<n;i++)if(shut[i]-L[i]>.27&&L[i]<.4&&dark(i)){mask[i]=1;q.push(i)}
  while(q.length){const i=q.pop(),x=i%w;for(const j of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<n&&!mask[j]&&shut[j]-L[j]>.17&&L[j]<.56&&Math.hypot(p[j*3+1],p[j*3+2])<.13){mask[j]=1;q.push(j)}}
  // drop specks
  const seen=new Uint8Array(n),least=Math.max(6,(Math.max(w,h)*.006)**2);let area=0;
  for(let s=0;s<n;s++)if(mask[s]&&!seen[s]){const part=[s];seen[s]=1;for(let t=0;t<part.length;t++){const i=part[t],x=i%w;for(const j of[i-1,i+1,i-w,i+w,i-w-1,i-w+1,i+w-1,i+w+1])if(j>=0&&j<n&&Math.abs(j%w-x)<2&&mask[j]&&!seen[j]){seen[j]=1;part.push(j)}}
    if(part.length<least)for(const i of part)mask[i]=0;else area+=part.length}
  let ink=[0,0,0],c=0,rim=0;for(let i=0;i<n;i++)if(mask[i]){const x=i%w;if(!(x&&mask[i-1]&&x<w-1&&mask[i+1]&&mask[i-w]&&mask[i+w]))rim++;if(L[i]<.35){c++;for(let t=0;t<3;t++)ink[t]+=p[i*3+t]}}
  ink=c?ink.map(v=>v/c):[.18,0,0];const width=rim?Math.max(2,2*area/rim):2;
  // a drawing has flat colour between its lines; a photo has texture and shading
  const halo=spread(Float32Array.from(mask),w,h,3,true);let flat=0,open=0;
  for(let y=2;y<h-2;y+=2)for(let x=2;x<w-2;x+=2){const i=y*w+x;if(halo[i])continue;open++;let g=0;for(let t=0;t<3;t++)g+=Math.abs(p[(i+2)*3+t]-p[(i-2)*3+t])+Math.abs(p[(i+2*w)*3+t]-p[(i-2*w)*3+t]);if(g<.03)flat++}
  const tiles=new Set;for(let i=0;i<n;i++)if(mask[i])tiles.add(((i/w|0)*8/h|0)*8+((i%w)*8/w|0)); // lines all over, not just one word
  return{mask,ink,width,spread:tiles.size/64,drawn:area>n*.012&&area<n*.3&&tiles.size>=18&&open>0&&flat/open>.72,share:area/n,flat:open?flat/open:0}}

/* Paint the lines out with the nearest colour beside them, so the rest of the work never sees them */
function without(p,mask,w,h){const n=w*h,
  // skip the faded rim beside a line: a pixel there is darker than the flat colour one step further out
  rim=spread(Float32Array.from(mask),w,h,3,true),L=new Float32Array(n);for(let i=0;i<n;i++)L[i]=mask[i]?0:p[i*3];const top=spread(L,w,h,2,true),dimmest=i=>rim[i]?top[i]-.045:-1,
  out=p.slice(),near=spread(Float32Array.from(mask),w,h,1,true),done=new Uint8Array(n);let q=[];
  for(let i=0;i<n;i++)if(!near[i]&&p[i*3]>=dimmest(i))done[i]=1;
  for(let i=0;i<n;i++)if(done[i]){const x=i%w;if((x&&!done[i-1])||(x<w-1&&!done[i+1])||(i>=w&&!done[i-w])||(i<n-w&&!done[i+w]))q.push(i)}
  while(q.length){const nx=[];for(const i of q){const x=i%w;for(const j of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<n&&!done[j]){done[j]=1;for(let t=0;t<3;t++)out[j*3+t]=out[i*3+t];nx.push(j)}}q=nx}
  return out}

/* ---------- clearing the background ---------- */
function flood(a,starts,ref,reach,room,smooth=.05){ // similar colour, never through a line, strong edge, or gap narrower than 2 x room
  const{w,h,look,wall}=a,n=w*h,pass=new Float32Array(n);
  const far=i=>Math.hypot((look[i*3]-ref[0])*.6,(look[i*3+1]-ref[1])*1.6,(look[i*3+2]-ref[2])*1.6);
  for(let i=0;i<n;i++)pass[i]=!wall[i]&&far(i)<reach?1:0;
  const wide=room?spread(pass,w,h,room,false):pass,got=new Uint8Array(n),q=[];
  for(const i of starts)if(wide[i]&&!got[i]){got[i]=1;q.push(i)}
  const step=(i,j)=>Math.hypot(look[i*3]-look[j*3],look[i*3+1]-look[j*3+1],look[i*3+2]-look[j*3+2])<smooth;
  while(q.length){const i=q.pop(),x=i%w;for(const j of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<n&&wide[j]&&!got[j]&&step(i,j)){got[j]=1;q.push(j)}}
  if(room){const back=spread(Float32Array.from(got),w,h,room,true);for(let i=0;i<n;i++)if(back[i]&&pass[i])got[i]=1;
    // small pockets and tight corners that join it can go as well. A big area behind a narrow gap can't: that may be the character
    const seen=new Uint8Array(n);for(let s=0;s<n;s++)if(pass[s]&&!got[s]&&!seen[s]){const part=[s];let joins=false;seen[s]=1;for(let t=0;t<part.length;t++){const i=part[t],x=i%w;for(const j of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<n&&pass[j]){if(got[j])joins=true;else if(!seen[j]){seen[j]=1;part.push(j)}}}
      if(joins&&part.length<n*.02)for(const i of part)got[i]=1}}
  return got}
function applyOps(a,ops,crop){const{w,h}=a,n=w*h,refs=[],gone=new Uint8Array(n),keepR=Math.round(a.width*.9+2);a.missed=false;
  let turn=0; // gone holds the number of the tap that cleared each pixel
  const settle=()=>{ // slivers go, and so do lines that only divided two cleared areas. A line standing inside one cleared area stays: it may be an antenna or a whisker
    const rest=new Float32Array(n),seen=new Uint8Array(n),tiny=n*.0012;
    for(let s=0;s<n;s++)if(!gone[s]&&!a.wall[s]&&!seen[s]){const part=[s];seen[s]=1;for(let t=0;t<part.length;t++){const i=part[t],x=i%w;for(const j of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<n&&!seen[j]&&!gone[j]&&!a.wall[j]){seen[j]=1;part.push(j)}}
      let e=0,rim=0,lined=0;for(const i of part){const x=i%w;for(const j of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<n&&!seen[j]){rim++;if(a.wall[j])lined++}if((x&&gone[i-1])||(x<w-1&&gone[i+1])||(i>=w&&gone[i-w])||(i<n-w&&gone[i+w]))e++}
      let bit=e>part.length*.45&&part.length<n*.004;if(!bit&&part.length<tiny&&lined>rim*.6){ // a scrap of background shut in by lines
        const m=[0,1,2].map(t=>part.reduce((v,i)=>v+a.look[i*3+t],0)/part.length);bit=refs.some(q=>Math.hypot((m[0]-q[0])*.6,(m[1]-q[1])*1.6,(m[2]-q[2])*1.6)<.17)}
      if(bit)for(const i of part)gone[i]=turn;else for(const i of part)rest[i]=1}
    const by=spread(rest,w,h,keepR,true),top=spread(Float32Array.from(gone),w,h,keepR,true),low=spread(Float32Array.from(gone,v=>v||999),w,h,keepR,false);for(let i=0;i<n;i++)if(a.wall[i]&&!gone[i]&&!by[i]&&top[i]&&low[i]!==top[i])gone[i]=turn};
  for(const o of ops){turn=Math.min(250,turn+1);
    if(o.k==='edges'){const e=[];for(let x=0;x<w;x++)e.push(x,(h-1)*w+x);for(let y=1;y<h-1;y++)e.push(y*w,y*w+w-1);const ok=e.filter(i=>!a.wall[i]);if(!ok.length){a.missed=true;continue}
      const mid=[0,1,2].map(q=>ok.map(i=>a.look[i*3+q]).sort((x,y)=>x-y)[ok.length>>1]),g=flood(a,ok,mid,.13,0,.03);let c=0;for(let i=0;i<n;i++)c+=g[i];if(c<n*.03){a.missed=true;continue}refs.push(mid);for(let i=0;i<n;i++)if(g[i]&&!gone[i])gone[i]=turn;settle();continue}
    const x=((o.x-crop[0])/crop[2]*w)|0,y=((o.y-crop[1])/crop[3]*h)|0;if(x<0||y<0||x>=w||y>=h)continue;let at=y*w+x;
    if(o.k==='keep'){if(gone[at])continue;const on=new Uint8Array(n),q=[at];on[at]=1;while(q.length){const i=q.pop(),cx=i%w;for(const j of[cx?i-1:-1,cx<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<n&&!gone[j]&&!on[j]){on[j]=1;q.push(j)}}for(let i=0;i<n;i++)if(!on[i]&&!gone[i])gone[i]=turn;continue}
    // how much room is there round the finger? In a narrow place use less, so it can still be cleared
    let best=0;for(let j=Math.max(0,y-6);j<=Math.min(h-1,y+6);j++)for(let i=Math.max(0,x-6);i<=Math.min(w-1,x+6);i++){const d=a.roomy[j*w+i]-Math.hypot(i-x,j-y)*.5;if(d>best){best=d;at=j*w+i}}
    if(!best){a.missed=true;continue}
    const ref=[a.look[at*3],a.look[at*3+1],a.look[at*3+2]],room=Math.min(Math.round(Math.max(w,h)*.011),Math.max(0,Math.floor(a.roomy[at]*.6)-1)),g=flood(a,[at],ref,.17,room);refs.push(ref);for(let i=0;i<n;i++)if(g[i]&&!gone[i])gone[i]=turn;settle()}
  return gone}

/* Under a line that stays, is the nearest side cleared or not? Stops slivers of old background beside the outline */
function beneath(gone,wall,w,h){const n=w*h,near=spread(Float32Array.from(wall),w,h,1,true),out=gone.slice(),done=new Uint8Array(n);let q=[];for(let i=0;i<n;i++)if(!near[i]){done[i]=1;q.push(i)}
  while(q.length){const nx=[];for(const i of q){const x=i%w;for(const j of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<n&&!done[j]){done[j]=1;out[j]=out[i];nx.push(j)}}q=nx}return out}

let seenPhoto={};
function analyse(src,crop,ops=[]){
  const key=crop.join();let a=seenPhoto;
  if(a.src!==src||a.key!==key){const cw=crop[2]*src.width,ch=crop[3]*src.height,k=clamp(Math.max(cw,ch),700,800)/Math.max(cw,ch),w=Math.max(8,Math.round(cw*k)),h=Math.max(8,Math.round(ch*k)),p=sample(src,crop,w,h,true),l=findLines(p,w,h);
    a=seenPhoto={src,key,w,h,p,...l,wall:Uint8Array.from(spread(Float32Array.from(l.mask),w,h,1,true)),bare:without(p,l.mask,w,h)};a.look=kuwahara(a.bare,w,h,2);
    // distance to the nearest line
    const d=a.roomy=new Float32Array(w*h).fill(1e6);for(let i=0;i<d.length;i++)if(a.wall[i])d[i]=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(x)d[i]=Math.min(d[i],d[i-1]+1);if(y)d[i]=Math.min(d[i],d[i-w]+1)}
    for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){const i=y*w+x;if(x<w-1)d[i]=Math.min(d[i],d[i+1]+1);if(y<h-1)d[i]=Math.min(d[i],d[i+w]+1)}}
  const ok=JSON.stringify(ops);if(a.ops!==ok){a.ops=ok;a.gone=ops.length?applyOps(a,ops,crop):null;a.under=a.gone?beneath(a.gone,a.wall,a.w,a.h):null;a.version=(a.version||0)+1}
  return a}

/* Small areas shut in by lines (nostrils, buttons, the whites of eyes) in their own colour, so tidying up can't lose them */
function enclosed(a,W,H,on,grid,pal,full){const{w,h}=a,n=w*h,seen=new Uint8Array(n),cw=w/W,ch=h/H;
  for(let s=0;s<n;s++){if(seen[s]||a.mask[s])continue;const part=[s],sum=[0,0,0];let edge=0,wall=0;seen[s]=1;
    for(let t=0;t<part.length;t++){const i=part[t],x=i%w;for(const j of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w]){if(j<0||j>=n){edge++;continue}if(a.mask[j]){edge++;wall++}else if(!seen[j]){seen[j]=1;part.push(j)}}for(let q=0;q<3;q++)sum[q]+=a.bare[i*3+q]}
    if(part.length>n*.012||part.length<cw*ch*.25||wall<edge*.9)continue;
    if(a.under){let c=0;for(const i of part)if(a.under[i])c++;if(c>part.length/2)continue}
    const m=sum.map(v=>v/part.length),cells=new Map;for(const i of part){const c=Math.min(H-1,(((i/w)|0)+.5)/ch|0)*W+Math.min(W-1,((i%w)+.5)/cw|0);cells.set(c,(cells.get(c)||0)+1/(cw*ch))}
    let c=0,b=1e9;pal.forEach((v,i)=>{const d=gap(v,m);if(d<b){b=d;c=i}});if(b>.09){if(full())continue;c=pal.push(m)-1}
    let any=false,best=-1,top=0;for(const[k,v]of cells){if(!on[k]&&v>.3){grid[k]=c;any=true}if(v>top){top=v;best=k}}
    if(!any&&best>=0&&top>.25&&part.length>cw*ch*.6){on[best]=0;grid[best]=c}}}

/* ---------- lines on the stitch grid ---------- */
/* Turn the line mask into paths one stitch thick. Returns 1 for each stitch on a line */
function lineStitches(a,W,H){const{w,h}=a,n=w*h,m=new Uint8Array(n);for(let i=0;i<n;i++)m[i]=a.mask[i]&&!(a.gone&&a.gone[i])?1:0;
  // thin the strokes to their centre line (Zhang and Suen)
  const sk=m.slice();for(let x=0;x<w;x++)sk[x]=sk[(h-1)*w+x]=0;for(let y=0;y<h;y++)sk[y*w]=sk[y*w+w-1]=0;
  let live=[];for(let i=0;i<n;i++)if(sk[i])live.push(i);
  for(let go=true;go;){go=false;for(const odd of[0,1]){const cut=[];for(const i of live){if(!sk[i])continue;const A=sk[i-w],B=sk[i-w+1],C=sk[i+1],D=sk[i+w+1],E=sk[i+w],F=sk[i+w-1],G=sk[i-1],K=sk[i-w-1],s=A+B+C+D+E+F+G+K;if(s<2||s>6)continue;
      const t=(!A&&B)+(!B&&C)+(!C&&D)+(!D&&E)+(!E&&F)+(!F&&G)+(!G&&K)+(!K&&A);if(t!==1)continue;if(odd?(A&&C&&G)||(A&&E&&G):(A&&C&&E)||(C&&E&&G))continue;cut.push(i)}
    if(cut.length){go=true;for(const i of cut)sk[i]=0;live=live.filter(i=>sk[i])}}}
  // small separate marks (dots for eyes, freckles) keep their shape instead of shrinking to a line
  const dot=new Uint8Array(n),was=new Uint8Array(n),big=3.6*Math.max(w/W,h/H);
  for(let s0=0;s0<n;s0++)if(m[s0]&&!was[s0]){const part=[s0];was[s0]=1;let x0=w,x1=0,y0=h,y1=0;for(let t=0;t<part.length;t++){const i=part[t],x=i%w,y=(i/w)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);for(const j of[i-1,i+1,i-w,i+w])if(j>=0&&j<n&&Math.abs(j%w-x)<2&&m[j]&&!was[j]){was[j]=1;part.push(j)}}
    const bw=x1-x0+1,bh=y1-y0+1;if(part.length>bw*bh*.5&&((bw<=big&&bh<=big)||(Math.min(bw,bh)>big*.45&&Math.max(bw,bh)<3*Math.min(bw,bh))))for(const i of part)dot[i]=1}
  const cw=w/W,chh=h/H,size=(cw+chh)/2,cover=new Float32Array(W*H),ink=new Float32Array(W*H),cell=i=>Math.min(H-1,(((i/w)|0)+.5)/chh|0)*W+Math.min(W-1,((i%w)+.5)/cw|0);
  // blobs clearly thicker than a line, such as solid black eyes, keep their shape
  const rr=Math.max(1,Math.round(size*1.05)),fat=spread(spread(Float32Array.from(m),w,h,rr,false),w,h,rr,true),blob=new Float32Array(W*H);
  for(let i=0;i<n;i++){if(sk[i]&&!fat[i]&&!dot[i])cover[cell(i)]+=1/size;if((fat[i]||dot[i])&&m[i])blob[cell(i)]+=1/(cw*chh);if(m[i])ink[cell(i)]+=1/(cw*chh)}
  const on=new Uint8Array(W*H);for(let i=0;i<on.length;i++)if(cover[i]>0||blob[i]>.45)on[i]=1;
  for(let i=0;i<n;i++)if(dot[i]&&sk[i]){const c=cell(i);let x=c%W,y=(c/W)|0,has=false;for(let j=Math.max(0,y-1);j<=Math.min(H-1,y+1);j++)for(let k=Math.max(0,x-1);k<=Math.min(W-1,x+1);k++)if(on[j*W+k])has=true;if(!has)on[c]=1} // never lose a dot
  const at=(x,y)=>x>=0&&y>=0&&x<W&&y<H?on[y*W+x]:0,ring=i=>{const x=i%W,y=(i/W)|0;return[at(x,y-1),at(x+1,y-1),at(x+1,y),at(x+1,y+1),at(x,y+1),at(x-1,y+1),at(x-1,y),at(x-1,y-1)]};
  // a stitch can go if its neighbours stay joined without it (and it isn't the end of a line)
  const spare=i=>{const r=ring(i);let s=0;for(const v of r)s+=v;if(s<2)return false;let c=0;for(let k=0;k<8;k+=2){if(!r[k]&&(r[k+1]||r[(k+2)%8]))c++}return c===1};
  const order=[];for(let i=0;i<on.length;i++)if(on[i]&&blob[i]<=.45)order.push(i);order.sort((x,y)=>(cover[x]+ink[x]*.8)-(cover[y]+ink[y]*.8));
  for(let t=0;t<4;t++){let c=0;for(const i of order)if(on[i]&&spare(i)){on[i]=0;c++}if(!c)break}
  // bridge small gaps between two loose ends
  const ends=()=>{const e=[];for(let i=0;i<on.length;i++)if(on[i]){const r=ring(i);let s=0,run=0;for(let k=0;k<8;k++){s+=r[k];if(!r[k]&&r[(k+1)%8])run++}if(s&&run===1&&s<=2){let dx=0,dy=0;const D=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];r.forEach((v,k)=>{if(v){dx-=D[k][0];dy-=D[k][1]}});const l=Math.hypot(dx,dy)||1;e.push([i%W,(i/W)|0,dx/l,dy/l])}}return e};
  const e=ends(),far=Math.max(3,Math.min(5,W*.035)),used=new Set;
  for(let i=0;i<e.length;i++)for(let j=i+1;j<e.length;j++){if(used.has(i)||used.has(j))continue;const[ax,ay,ux,uy]=e[i],[bx,by,vx,vy]=e[j],dx=bx-ax,dy=by-ay,d=Math.hypot(dx,dy);if(d<1.5||d>far)continue;if((ux*dx+uy*dy)/d<.6||-(vx*dx+vy*dy)/d<.6)continue;
    used.add(i);used.add(j);for(let t=1,N=Math.max(Math.abs(dx),Math.abs(dy));t<N;t++)on[Math.round(ay+dy*t/N)*W+Math.round(ax+dx*t/N)]=1}
  return on}

/* Palette from flat photo pixels: many small groups first, then join the least different until few enough are left */
function palette(p,flat,mask,k,clean,fixed,lw,drawing){
  const pts=[],n=flat.length,step=Math.max(1,n/(drawing?24000:9000));for(let a=0;a<n;a+=step){const i=a|0;if(!mask||!mask[i])pts.push(i)}
  if(!pts.length)return[fixed];
  let seed=7;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  const at=i=>[p[i*3],p[i*3+1],p[i*3+2]],d2=(i,c)=>(p[i*3]-c[0])**2+2*((p[i*3+1]-c[1])**2+(p[i*3+2]-c[2])**2);
  let g=[at(pts[Math.floor(rnd()*pts.length)])];const best=new Float32Array(pts.length).fill(1e9),K=Math.max(28,Math.round(k*1.4));
  while(g.length<K){let s=0;const c=g[g.length-1];pts.forEach((i,t)=>{const d=d2(i,c)*flat[i];if(d<best[t])best[t]=d;s+=best[t]});if(s<1e-6)break;let r=rnd()*s,t=0;while(t<pts.length-1&&(r-=best[t])>0)t++;g.push(at(pts[t]))}
  let wt=[],num=[];
  for(let it=0;it<8;it++){const s=g.map(()=>[0,0,0,0,0]);
    for(const i of pts){let b=0,bd=1e9;for(let c=0;c<g.length;c++){const d=d2(i,g[c]);if(d<bd){bd=d;b=c}}const a=s[b],f=flat[i];a[0]+=p[i*3]*f;a[1]+=p[i*3+1]*f;a[2]+=p[i*3+2]*f;a[3]+=f;a[4]++}
    g=g.map((c,j)=>s[j][3]?[s[j][0]/s[j][3],s[j][1]/s[j][3],s[j][2]/s[j][3]]:c);wt=s.map(a=>a[3]);num=s.map(a=>a[4])}
  let c=g.map((v,i)=>({v,w:wt[i],n:num[i]})).filter(a=>a.w>pts.length*(drawing?.00015:.0004));
  // groups made mostly of edge pixels, with a colour between two bigger groups, are only blur
  c=c.filter(a=>a.w/a.n>.45||!c.some(x=>x.w>a.w&&c.some(y=>y.w>a.w&&between(a.v,x.v,y.v))));
  // shades of one colour count as closer than two different colours
  const D=(a,b)=>gap(view(a,0,lw),view(b,0,lw))*(Math.min(Math.hypot(a[1],a[2]),Math.hypot(b[1],b[2]))>.1?1:1.4); // pale and grey tones are easier to lose, so keep them further apart
  const T=pts.length,pow=drawing?.12:clean?.3:.4,min=drawing?.05:clean?.045+.6/k:.025+.15/k;
  if(fixed)c=c.filter(a=>D(a.v,fixed)>min);
  const room=fixed?k-1:k;
  for(;;){let bc=1e9,bi=0,bj=0,force=false;
    for(let i=0;i<c.length;i++)for(let j=i+1;j<c.length;j++){const d=D(c[i].v,c[j].v),cost=d*d*(Math.min(c[i].w,c[j].w)/T)**pow;if(d<min&&!force){force=true;bc=1e9}if((!force||d<min)&&cost<bc){bc=cost;bi=i;bj=j}}
    if(c.length<2||(!force&&c.length<=room))break;
    const a=c[bi],b=c[bj],w=a.w+b.w;a.v=a.v.map((v,q)=>(v*a.w+b.v[q]*b.w)/w);a.w=w;a.n+=b.n;c.splice(bj,1)}
  const out=c.map(a=>a.v);return fixed?[fixed,...out]:out.length?out:[at(pts[0])]}
/* Is c just a blur of a and b? A blur is never as vivid as the colours it came from */
function between(c,a,b){const C=v=>Math.hypot(v[1],v[2]);if(C(c)>.9*Math.max(C(a),C(b))&&C(c)>.05)return false;let ab=0,t=0;for(let q=0;q<3;q++){ab+=(b[q]-a[q])**2;t+=(c[q]-a[q])*(b[q]-a[q])}if(ab<.006)return false;t/=ab;if(t<.1||t>.9)return false;let off=0;for(let q=0;q<3;q++)off+=(c[q]-a[q]-t*(b[q]-a[q]))**2;return off<ab*.02}

function tidy(g,W,H,pal,clean,like,least){
  const n=W*H,dist=pal.map(a=>pal.map(b=>gap(a,b))),mix=pal.map(c=>pal.map(a=>pal.map(b=>between(c,a,b))));
  const near=i=>{const x=i%W;return[x?i-1:-1,x<W-1?i+1:-1,i>=W?i-W:-1,i<n-W?i+W:-1]};
  const fringe=()=>{const o=g.slice();let ch=0;
    for(let i=0;i<n;i++){const c=o[i],x=i%W,y=(i/W)|0;
      for(const[dx,dy]of[[1,0],[0,1],[1,1],[1,-1]]){const x0=x-dx,x1=x+dx,y0=y-dy,y1=y+dy;if(x0<0||x1>=W||Math.min(y0,y1)<0||Math.max(y0,y1)>=H)continue;
        const a=o[y0*W+x0],b=o[y1*W+x1];if(a!==c&&b!==c&&a!==b&&mix[c][a][b]){g[i]=dist[c][a]<=dist[c][b]?a:b;ch++;break}}}
    return ch};
  const islands=min=>{const seen=new Uint8Array(n);
    for(let s=0;s<n;s++){if(seen[s])continue;const c=g[s],q=[s],part=[];seen[s]=1;const edge=new Map;
      while(q.length){const i=q.pop();part.push(i);for(const j of near(i))if(j>=0){if(g[j]===c){if(!seen[j]){seen[j]=1;q.push(j)}}else edge.set(g[j],(edge.get(g[j])||0)+1)}}
      if(!edge.size)continue;let to=0,top=-1,sum=0;for(const[k,v]of edge){sum+=v;const t=v*(.02+like[c][k]*3);if(t>top){top=t;to=k}}
      // thin strips of an in-between colour
      const ks=[...edge.keys()],strip=part.length<W&&sum>part.length*1.5&&ks.some(a=>ks.some(b=>a!==b&&mix[c][a][b]));
      // in Clean, a patch only slightly different from its surroundings must be big to stay, and so must thin pale scraps on dark (leftovers of tiny print)
      const dark=pal[to][0]-pal[c][0],print=clean&&dark<-.25&&Math.hypot(pal[c][1],pal[c][2])<.07&&sum>part.length*1.2;
      const need=clean?min*(print?10:1+5*like[c][to]*edge.get(to)/sum):min;
      if(part.length>=need&&!strip)continue;
      if(!strip&&(clean?dark>(part.length>1?.28:.45):dark>.28||(dist[c][to]>.36&&part.length>1)))continue; // eyes and dark lettering
      if(strip){for(const i of part){let b=to,bs=-1;const v={};for(const j of near(i))if(j>=0&&g[j]!==c){v[g[j]]=(v[g[j]]||0)+.02+like[c][g[j]]*3;if(v[g[j]]>bs){bs=v[g[j]];b=g[j]}}g[i]=b}}
      else for(const i of part)g[i]=to}};
  for(let t=0;t<3&&fringe();t++);
  const min=least||(clean?clamp(Math.round(n/600),3,10):2);for(const m of new Set([2,Math.ceil(min/2),min]))islands(m);
  for(let t=0;t<2&&fringe();t++);islands(min);
  if(clean){ // a shade used for only a few stitches joins its closest relative
    const num=pal.map(()=>0);for(const v of g)num[v]++;
    for(let c=0;c<pal.length;c++)if(num[c]&&num[c]<n*(pal[c][0]<.4?.025:.015)){let to=-1,b=.25;for(let d=0;d<pal.length;d++)if(d!==c&&num[d]>num[c]){const l=Math.max(like[c][d],pal[c][0]<.4&&pal[d][0]<.45&&dist[c][d]<.22?.3:0);if(l>b){b=l;to=d}} // two very dark colours count as one
      if(to>=0){for(let i=0;i<n;i++)if(g[i]===c)g[i]=to;num[to]+=num[c];num[c]=0}}}}

/* Some shading: split each flat colour into 2 or 3 tones where the photo is really lighter or darker.
   lab = average photo colour of each stitch (NaN if none). Returns a new palette and rewrites g. */
function tones(g,W,H,pal,lab,room,skip){
  const n=W*H,groups=[],minPatch=Math.max(5,Math.round(n/260));
  for(let c=0;c<pal.length;c++){if(c===skip)continue;
    const cells=[];for(let i=0;i<n;i++)if(g[i]===c)cells.push(i);if(cells.length<minPatch*3)continue;
    // smooth lightness inside this colour only, so tones become broad shapes
    let L=new Float32Array(n).fill(NaN);for(const i of cells)L[i]=lab[i*3];
    for(let t=0;t<3;t++){const o=L.slice();for(const i of cells){const x=i%W,y=(i/W)|0;let v=0,w=0;for(let j=Math.max(0,y-1);j<=Math.min(H-1,y+1);j++)for(let k=Math.max(0,x-1);k<=Math.min(W-1,x+1);k++){const q=L[j*W+k];if(q===q){const a=j===y&&k===x?2:1;v+=q*a;w+=a}}if(w)o[i]=v/w}L=o}
    const have=cells.filter(i=>L[i]===L[i]);if(have.length<cells.length*.5)continue;
    const sorted=have.map(i=>L[i]).sort((a,b)=>a-b),at=q=>sorted[Math.min(sorted.length-1,Math.floor(q*sorted.length))];
    const split=k=>{let m=k===2?[at(.2),at(.8)]:[at(.1),at(.5),at(.9)];for(let t=0;t<20;t++){const s=m.map(()=>[0,0]);for(const v of sorted){let b=0;for(let q=1;q<k;q++)if(Math.abs(v-m[q])<Math.abs(v-m[b]))b=q;s[b][0]+=v;s[b][1]++}m=m.map((v,q)=>s[q][1]?s[q][0]/s[q][1]:v)}return m};
    const plan=k=>{const m=split(k);for(let q=1;q<k;q++)if(m[q]-m[q-1]<(k===2?.036:.042))return null;
      const t=new Int8Array(n).fill(-1);for(const i of cells){let b=0;const v=L[i]===L[i]?L[i]:m[k>>1];for(let q=1;q<k;q++)if(Math.abs(v-m[q])<Math.abs(v-m[b]))b=q;t[i]=b}
      const near=i=>{const x=i%W;return[x?i-1:-1,x<W-1?i+1:-1,i>=W?i-W:-1,i<n-W?i+W:-1]};
      for(let a=0;a<2;a++){const o=t.slice();for(const i of cells){const v=[0,0,0];let x=i%W,y=(i/W)|0;for(let j=Math.max(0,y-1);j<=Math.min(H-1,y+1);j++)for(let p=Math.max(0,x-1);p<=Math.min(W-1,x+1);p++){const q=o[j*W+p];if(q>=0)v[q]++}let b=t[i];for(let q=0;q<k;q++)if(v[q]>v[b])b=q;t[i]=b}}
      for(const size of[2,minPatch>>1,minPatch]){const seen=new Uint8Array(n);for(const s of cells){if(seen[s])continue;const c=t[s],q=[s],part=[],edge=[0,0,0];seen[s]=1;while(q.length){const i=q.pop();part.push(i);for(const j of near(i))if(j>=0&&t[j]>=0){if(t[j]===c){if(!seen[j]){seen[j]=1;q.push(j)}}else edge[t[j]]++}}
        const b=edge.indexOf(Math.max(...edge));if(part.length<size&&edge[b])for(const i of part)t[i]=b}}
      const num=[0,0,0],sum=[[0,0,0],[0,0,0],[0,0,0]],cn=[0,0,0];for(const i of cells){const q=t[i];num[q]++;if(lab[i*3]===lab[i*3]){cn[q]++;for(let z=0;z<3;z++)sum[q][z]+=lab[i*3+z]}}
      for(let q=0;q<k;q++)if(num[q]<Math.max(minPatch*1.5,cells.length*.04)||!cn[q])return null;
      const mean=sum.slice(0,k).map((v,q)=>v.map(z=>z/cn[q]));for(let q=1;q<k;q++)if(mean[q][0]-mean[q-1][0]<.034)return null;
      return{k,t,num,mean,gain:cells.length**.5*(mean[k-1][0]-mean[0][0])}};
    const two=plan(2),three=plan(3);if(two||three)groups.push({c,cells,two,three})}
  // spend the spare colours where they show most
  groups.sort((a,b)=>Math.max(b.two?.gain||0,b.three?.gain||0)-Math.max(a.two?.gain||0,a.three?.gain||0));
  const use=new Map;for(const q of groups){if(q.two&&room>0){use.set(q,q.two);room--}else if(q.three&&room>1){use.set(q,q.three);room-=2}}
  for(const q of groups)if(room>0&&q.three&&use.get(q)===q.two){use.set(q,q.three);room--}
  const out=pal.map(c=>c.slice()),base=pal.map((_,i)=>i);
  for(const[q,p]of use){const b=pal[q.c],C=Math.hypot(b[1],b[2]),big=p.num.indexOf(Math.max(...p.num));
    const ids=p.mean.slice(0,p.k).map((m,i)=>{ // a tone keeps its colour's strength, so shadows don't turn muddy
      const c=Math.hypot(m[1],m[2])||1,mix=C>.05?.6:0,A=m[1]*(1-mix)+b[1]*mix,B=m[2]*(1-mix)+b[2]*mix,now=Math.hypot(A,B)||1,want=C>.05?Math.max(c,C):now,v=[clamp(m[0],b[0]-.1,b[0]+.12),A*want/now,B*want/now];if(i===big){out[q.c]=v;return q.c}base.push(q.c);return out.push(v)-1});
    for(const i of q.cells)g[i]=ids[p.t[i]]}
  return out}

let memo={};
const WHITE=[1,0,0];
function convertPhoto(src,{wide,cols,mode='clean',outline=false,crop=[0,0,1,1],ops=[]}){
  const clean=mode!=='detailed',shaded=mode==='shaded',ratio=crop[3]*src.height/(crop[2]*src.width),a=analyse(src,crop,ops);
  // always an odd number of stitches each way, so there is one stitch in the exact middle
  const odd=v=>Math.max(1,Math.round((v-1)/2)*2+1);let W=odd(wide),H=odd(W*ratio);if(H>399){H=399;W=odd(H/ratio)}
  const on=outline?lineStitches(a,W,H):null,room=on?Math.max(2,cols-1):cols,base=shaded&&!on?Math.max(2,Math.min(room,Math.round(room*.67))):room;
  const f=clamp(Math.floor(Math.sqrt(150000/(W*H))),2,7),w=W*f,h=H*f,key=[W,H,clean,!!on,...crop].join();
  if(memo.src!==src||memo.key!==key){let p=on?resize(a.bare,a.w,a.h,w,h):sample(src,crop,w,h);const r=Math.max(1,Math.round(f*.3));p=kuwahara(p,w,h,r);if(clean&&!on)p=kuwahara(p,w,h,r);memo={src,key,p,flat:flatness(p,w,h)}}
  const{p,flat}=memo,lw=clean?.65:1;let mask=null;
  if(a.gone){const away=on?a.under:a.gone;mask=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)mask[y*w+x]=away[Math.min(a.h-1,((y+.5)*a.h/h)|0)*a.w+Math.min(a.w-1,((x+.5)*a.w/w)|0)]}
  let pal=palette(p,flat,mask,base,clean,mask&&WHITE,lw,!!on);const k=pal.length,seen=pal.map(c=>view(c,0,lw));
  // how alike two palette colours are, 0 to 1, so shades of one colour vote together
  const like=seen.map(a=>seen.map(b=>Math.exp(-((gap(a,b)/.13)**2))));
  // each pixel votes for its nearest colour; edge pixels count for little
  const label=new Uint8Array(w*h),vote=new Float32Array(W*H*k),tot=new Float32Array(W*H);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;let b=0;if(!(mask&&mask[i])){let bd=1e9;const o=view(p,i*3,lw);for(let c=0;c<k;c++){const q=seen[c],d=(o[0]-q[0])**2+(o[1]-q[1])**2+(o[2]-q[2])**2;if(d<bd){bd=d;b=c}}}
    label[i]=b;const v=.12+flat[i],s=((y/f)|0)*W+((x/f)|0);vote[s*k+b]+=v;tot[s]+=v}
  const grid=new Uint16Array(W*H);
  const score=new Float32Array(vote.length);
  for(let s=0;s<grid.length;s++){let b=0;for(let c=0;c<k;c++){let v=0;if(vote[s*k+c])for(let d=0;d<k;d++)v+=vote[s*k+d]*like[c][d];score[s*k+c]=v+vote[s*k+c]*.2;if(score[s*k+c]>score[s*k+b])b=c}grid[s]=b}
  // let a thin dark or strongly coloured detail win a stitch with a smaller share, if it is locally rare
  const first=grid.slice(),chroma=pal.map(c=>Math.hypot(c[1],c[2]));
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const s=y*W+x,a=first[s];let pick=-1,ps=.38;
    for(let c=0;c<k;c++){if(c===a||!vote[s*k+c]||like[c][a]>.2)continue;let share=0;for(let d=0;d<k;d++)share+=vote[s*k+d]*like[c][d];share/=tot[s];
      if(share>ps&&(pal[a][0]-pal[c][0]>.25||(chroma[c]>.1&&gap(pal[a],pal[c])>.3))){let near=0,all=0;for(let j=Math.max(0,y-2);j<=Math.min(H-1,y+2);j++)for(let i=Math.max(0,x-2);i<=Math.min(W-1,x+2);i++){all++;near+=like[c][first[j*W+i]]}if(near<all*.35){ps=share;pick=c}}}
    if(pick>=0)grid[s]=pick}
  tidy(grid,W,H,pal,clean,like,on?2:0);
  if(shaded){const lab=new Float32Array(W*H*3),wt=new Float32Array(W*H);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,s=((y/f)|0)*W+((x/f)|0);if(label[i]!==grid[s])continue;const v=flat[i]**2;wt[s]+=v;for(let q=0;q<3;q++)lab[s*3+q]+=p[i*3+q]*v}
    for(let s=0;s<wt.length;s++)for(let q=0;q<3;q++)lab[s*3+q]=wt[s]>f*f*.12?lab[s*3+q]/wt[s]:NaN;
    const live=new Set(grid);pal=tones(grid,W,H,pal,lab,room-live.size,mask?0:-1)}
  if(on)enclosed(a,W,H,on,grid,pal,()=>new Set(grid).size>=room);
  if(on&&on.some(Boolean)){let c=-1,b=.13;pal.forEach((v,i)=>{const d=gap(v,a.ink);if(d<b&&v[0]<.35){b=d;c=i}});if(c<0)c=pal.push(a.ink)-1;else pal[c]=a.ink;for(let i=0;i<grid.length;i++)if(on[i])grid[i]=c}
  const count=pal.map(()=>0);for(const v of grid)count[v]++;
  const out=[],map=[];for(const i of pal.map((_,i)=>i).filter(i=>count[i]).sort((a,b)=>count[b]-count[a])){const c=fromLab(pal[i]);let q=out.indexOf(c);if(q<0)q=out.push(c)-1;map[i]=q}
  return{W,H,grid:grid.map(v=>map[v]),pal:out}}
Object.assign(Colour,{clamp,hex,analyse,convertPhoto});
}
if(typeof module!=='undefined')module.exports=Colour;
