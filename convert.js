/* Turns photo pixels into a chart. Pure functions, no page access.
   convertPhoto({width,height,data}, {wide,cols,mode:'clean' (Flat)|'shaded'|'detailed',plain,crop:[x,y,w,h] as 0-1}) -> {W,H,grid,pal,plain} */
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
function sample(src,[cx,cy,cw,ch],w,h){
  const sw=src.width,sh=src.height,X=cx*sw,Y=cy*sh,kx=cw*sw/w,ky=ch*sh/h,px=src.data,out=new Float32Array(w*h*3);
  for(let y=0;y<h;y++){const y0=Math.min(sh-1,Math.floor(Y+y*ky)),y1=clamp(Math.floor(Y+(y+1)*ky),y0+1,sh);
    for(let x=0;x<w;x++){const x0=Math.min(sw-1,Math.floor(X+x*kx)),x1=clamp(Math.floor(X+(x+1)*kx),x0+1,sw);let r=0,g=0,b=0;
      for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){const o=(j*sw+i)*4;r+=LIN[px[o]];g+=LIN[px[o+1]];b+=LIN[px[o+2]]}
      const c=(y1-y0)*(x1-x0),l=toLab(r/c,g/c,b/c),o=(y*w+x)*3;out[o]=l[0];out[o+1]=l[1];out[o+2]=l[2]}}
  return out}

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

/* Pixels joined to the photo's border by similar colour. Allows a soft grey shadow, so darkness counts for less than hue */
function border(p,w,h){
  const n=w*h,edge=[];for(let x=0;x<w;x++)edge.push(x,(h-1)*w+x);for(let y=1;y<h-1;y++)edge.push(y*w,y*w+w-1);
  const mid=[0,1,2].map(q=>edge.map(i=>p[i*3+q]).sort((a,b)=>a-b)[edge.length>>1]);
  const far=i=>Math.hypot((p[i*3]-mid[0])*.35,(p[i*3+1]-mid[1])*1.8,(p[i*3+2]-mid[2])*1.8);
  const step=(i,j)=>Math.hypot(p[i*3]-p[j*3],p[i*3+1]-p[j*3+1],p[i*3+2]-p[j*3+2]);
  const m=new Uint8Array(n),q=[];for(const i of edge)if(far(i)<.08&&!m[i]){m[i]=1;q.push(i)}
  while(q.length){const i=q.pop(),x=i%w;for(const j of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<n&&!m[j]&&step(i,j)<.04&&far(j)<.12){m[j]=1;q.push(j)}}
  const L=[];for(let i=0;i<n;i++)if(m[i])L.push(p[i*3]);if(L.length<n*.03)return null;
  const hi=L.sort((a,b)=>a-b)[Math.floor(L.length*.9)],s=[0,0,0];let c=0; // the unshadowed part
  for(let i=0;i<n;i++)if(m[i]&&p[i*3]>=hi-.004){c++;for(let t=0;t<3;t++)s[t]+=p[i*3+t]}
  const col=s.map(v=>v/c);return{mask:m,colour:col[0]>.955&&Math.hypot(col[1],col[2])<.012?[1,0,0]:col}} // near-white becomes white

/* Palette from flat photo pixels: many small groups first, then join the least different until few enough are left */
function palette(p,flat,mask,k,clean,fixed,lw){
  const pts=[],n=flat.length,step=Math.max(1,n/9000);for(let a=0;a<n;a+=step){const i=a|0;if(!mask||!mask[i])pts.push(i)}
  if(!pts.length)return[fixed];
  let seed=7;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  const at=i=>[p[i*3],p[i*3+1],p[i*3+2]],d2=(i,c)=>(p[i*3]-c[0])**2+2*((p[i*3+1]-c[1])**2+(p[i*3+2]-c[2])**2);
  let g=[at(pts[Math.floor(rnd()*pts.length)])];const best=new Float32Array(pts.length).fill(1e9),K=Math.max(28,Math.round(k*1.4));
  while(g.length<K){let s=0;const c=g[g.length-1];pts.forEach((i,t)=>{const d=d2(i,c)*flat[i];if(d<best[t])best[t]=d;s+=best[t]});if(s<1e-6)break;let r=rnd()*s,t=0;while(t<pts.length-1&&(r-=best[t])>0)t++;g.push(at(pts[t]))}
  let wt=[],num=[];
  for(let it=0;it<8;it++){const s=g.map(()=>[0,0,0,0,0]);
    for(const i of pts){let b=0,bd=1e9;for(let c=0;c<g.length;c++){const d=d2(i,g[c]);if(d<bd){bd=d;b=c}}const a=s[b],f=flat[i];a[0]+=p[i*3]*f;a[1]+=p[i*3+1]*f;a[2]+=p[i*3+2]*f;a[3]+=f;a[4]++}
    g=g.map((c,j)=>s[j][3]?[s[j][0]/s[j][3],s[j][1]/s[j][3],s[j][2]/s[j][3]]:c);wt=s.map(a=>a[3]);num=s.map(a=>a[4])}
  let c=g.map((v,i)=>({v,w:wt[i],n:num[i]})).filter(a=>a.w>pts.length*.0004);
  // groups made mostly of edge pixels, with a colour between two bigger groups, are only blur
  c=c.filter(a=>a.w/a.n>.45||!c.some(x=>x.w>a.w&&c.some(y=>y.w>a.w&&between(a.v,x.v,y.v))));
  // shades of one colour count as closer than two different colours
  const D=(a,b)=>gap(view(a,0,lw),view(b,0,lw))*(Math.min(Math.hypot(a[1],a[2]),Math.hypot(b[1],b[2]))>.1?1:1.4); // pale and grey tones are easier to lose, so keep them further apart
  const T=pts.length,pow=clean?.3:.4,min=clean?.045+.6/k:.025+.15/k;
  if(fixed)c=c.filter(a=>D(a.v,fixed)>min);
  const room=fixed?k-1:k;
  for(;;){let bc=1e9,bi=0,bj=0,force=false;
    for(let i=0;i<c.length;i++)for(let j=i+1;j<c.length;j++){const d=D(c[i].v,c[j].v),cost=d*d*(Math.min(c[i].w,c[j].w)/T)**pow;if(d<min&&!force){force=true;bc=1e9}if((!force||d<min)&&cost<bc){bc=cost;bi=i;bj=j}}
    if(c.length<2||(!force&&c.length<=room))break;
    const a=c[bi],b=c[bj],w=a.w+b.w;a.v=a.v.map((v,q)=>(v*a.w+b.v[q]*b.w)/w);a.w=w;a.n+=b.n;c.splice(bj,1)}
  const out=c.map(a=>a.v);return fixed?[fixed,...out]:out.length?out:[at(pts[0])]}
/* Is c just a blur of a and b? A blur is never as vivid as the colours it came from */
function between(c,a,b){const C=v=>Math.hypot(v[1],v[2]);if(C(c)>.9*Math.max(C(a),C(b))&&C(c)>.05)return false;let ab=0,t=0;for(let q=0;q<3;q++){ab+=(b[q]-a[q])**2;t+=(c[q]-a[q])*(b[q]-a[q])}if(ab<.006)return false;t/=ab;if(t<.1||t>.9)return false;let off=0;for(let q=0;q<3;q++)off+=(c[q]-a[q]-t*(b[q]-a[q]))**2;return off<ab*.02}

function tidy(g,W,H,pal,clean,like){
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
  const min=clean?clamp(Math.round(n/600),3,10):2;for(const m of new Set([2,Math.ceil(min/2),min]))islands(m);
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
function convertPhoto(src,{wide,cols,mode='clean',plain=false,crop=[0,0,1,1]}){
  const clean=mode!=='detailed',shaded=mode==='shaded',base=shaded?Math.max(2,Math.min(cols,Math.round(cols*.67))):cols,ratio=crop[3]*src.height/(crop[2]*src.width);
  let W=wide,H=Math.max(1,Math.round(W*ratio));if(H>400){H=400;W=Math.max(1,Math.round(H/ratio))}
  const f=clamp(Math.floor(Math.sqrt(150000/(W*H))),2,7),w=W*f,h=H*f,key=[W,H,clean,...crop].join();
  if(memo.src!==src||memo.key!==key){let p=sample(src,crop,w,h);const r=Math.max(1,Math.round(f*.3));p=kuwahara(p,w,h,r);if(clean)p=kuwahara(p,w,h,r);memo={src,key,p,flat:flatness(p,w,h)}}
  const{p,flat}=memo,bg=plain?border(p,w,h):null,mask=bg&&bg.mask,lw=clean?.65:1;let pal=palette(p,flat,mask,base,clean,bg&&bg.colour,lw);const k=pal.length,seen=pal.map(c=>view(c,0,lw));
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
  tidy(grid,W,H,pal,clean,like);
  if(shaded){const lab=new Float32Array(W*H*3),wt=new Float32Array(W*H);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,s=((y/f)|0)*W+((x/f)|0);if(label[i]!==grid[s])continue;const v=flat[i]**2;wt[s]+=v;for(let q=0;q<3;q++)lab[s*3+q]+=p[i*3+q]*v}
    for(let s=0;s<wt.length;s++)for(let q=0;q<3;q++)lab[s*3+q]=wt[s]>f*f*.12?lab[s*3+q]/wt[s]:NaN;
    const live=new Set(grid);pal=tones(grid,W,H,pal,lab,cols-live.size,bg?0:-1)}
  const count=pal.map(()=>0);for(const v of grid)count[v]++;
  const out=[],map=[];for(const i of pal.map((_,i)=>i).filter(i=>count[i]).sort((a,b)=>count[b]-count[a])){const c=fromLab(pal[i]);let q=out.indexOf(c);if(q<0)q=out.push(c)-1;map[i]=q}
  return{W,H,grid:grid.map(v=>map[v]),pal:out,plain:!!bg}}
Object.assign(Colour,{clamp,hex,convertPhoto});
}
if(typeof module!=='undefined')module.exports=Colour;
