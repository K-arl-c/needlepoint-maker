{
const $=id=>document.getElementById(id), KEY='needlepoint-v1';
const {clamp,analyse,convertPhoto}=Colour;
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const ctxOf=(c,w,h)=>{c.width=w;c.height=h;return c.getContext('2d')};

/* ---------- start picture: the lighthouse from the design ---------- */
const motif=$('motif'),LIGHT=['#d2433a','#2f6e9e','#5e9cc4','#bfddf0','#fbfaf5','#f6b93b','#6e9e55','#3c6437','#24344f'];
function lighthouse(x,y){const e=(a,b,r,s)=>((x-a)/r)**2+((y-b)/s)**2<1,h=Math.abs(x-13),X=x+9000;
  if(y>=10&&y<12&&h<=y-9)return 0;if(y>=12&&y<15&&h<=2)return h===2?8:5;if(y===15&&h<=4)return 8;
  if(y>15&&y<40&&h<=2.6+(y-16)*.08)return y>35&&h<1?8:(Math.floor((y-16)/5)%2?4:0);
  if(e(12,47,17,9))return(X*3+y*5)%7<2||y>45?7:6;
  if(y>=42)return(X+(y%6<3?0:4))%9<5&&y%3===0?2:(y%7===1&&X%11<3?4:1);
  if(e(31,11,5,5))return 5;if(e(28,23,6,2.2)||e(31,21,4,2.5)||e(4,7,5,1.8)||e(-14,12,7,2.3)||e(56,8,8,2.4)||e(74,18,6,2)||e(-32,20,6,2))return 4;return 3}
function drawMotif(){const w=motif.clientWidth,h=motif.clientHeight;if(!w||!h)return;const dpr=Math.min(devicePixelRatio||1,3),s=Math.round(clamp(Math.min(w/36,h/40),9,16)*dpr),W=Math.ceil(w*dpr/s),H=Math.ceil(h*dpr/s);
  const ox=-Math.floor((W-38)/2),oy=Math.max(4,Math.min(8,51-H)),grid=new Uint16Array(W*H);for(let i=0;i<grid.length;i++)grid[i]=lighthouse(i%W+ox,Math.floor(i/W)+oy);
  Chart.paint(ctxOf(motif,Math.round(w*dpr),Math.round(h*dpr)),{W,H,grid,pal:LIGHT},0,0,s,true,(ox%10+10)%10||10,oy)}
const roM=new ResizeObserver(()=>{if(!$('start').hidden)drawMotif()});roM.observe($('start'));

/* ---------- screens and photo ---------- */
let src=null,draft=null,D=null; // photo pixels, chart being set up, chart being edited
const WHOLE=[0,0,1,1],BLANK={inch:5,holes:18,cols:12,mode:'shaded',lines:false,ops:[],crop:WHOLE};
let crop=WHOLE,ops=[],linesSet=false, // linesSet: the person chose the outlines switch themselves
  used={...BLANK,src:null};
const show=s=>{for(const n of['start','crop','clear','setup','edit'])$(n).hidden=n!==s;if(s==='start')drawMotif();if(s==='edit')fit()};
function pixels(img,w,h){const k=Math.min(1,1600/Math.max(w,h)),c=canvas(Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))),g=c.getContext('2d',{willReadFrequently:true});
  g.imageSmoothingQuality='high';g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
  const d=g.getImageData(0,0,c.width,c.height);return{width:c.width,height:c.height,data:d.data,url:null,canvas:c}}
const load=url=>new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=no;i.src=url});
$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const u=URL.createObjectURL(f);
  try{const i=await load(u);if(!i.naturalWidth)throw 0;src=pixels(i,i.naturalWidth,i.naturalHeight);crop=WHOLE;ops=[];linesSet=false;openCrop()}catch{$('oops').showModal()}finally{URL.revokeObjectURL(u)}};
$('ok').onclick=()=>$('oops').close();
function openSetup(){show('setup');if(!linesSet)try{$('lines').checked=analyse(src,crop,ops).drawn}catch{}preview()}
const holes=()=>+document.querySelector('[name=holes]:checked').value;
const settings=()=>({inch:+$('inch').value,holes:holes(),wide:clamp(Math.round(($('inch').value*holes()-1)/2)*2+1,21,199),cols:+$('cols').value,mode:document.querySelector('[name=mode]:checked').value,lines:$('lines').checked,outline:$('lines').checked,ops,crop});
function setSettings(o){($('h'+o.holes)||$('h18')).checked=true;limits();$('inch').value=o.inch;$('cols').value=o.cols;$({clean:'modeC',detailed:'modeD'}[o.mode]||'modeS').checked=true;$('lines').checked=!!o.lines;linesSet=true;ops=o.ops||[];crop=o.crop||WHOLE}
/* the width slider covers about 20 to 200 stitches on the chosen canvas */
function limits(){const h=holes(),v=$('inch').value;$('inch').min=Math.ceil(20/h*4)/4;$('inch').max=Math.floor(200/h*4)/4;$('inch').value=v}
const num=v=>String(+v.toFixed(1)),inches=(W,H,h)=>`${num(W/h)} × ${num(H/h)} inches`,cms=(W,H,h)=>`${num(W/h*2.54)} × ${num(H/h*2.54)} cm`;
/* put a canvas in the middle of its box, as large as fits. Worked out here because a height in percent let tall charts spill out of the box */
function place(c,ratio){const b=c.parentElement,s=getComputedStyle(b),l=parseFloat(s.paddingLeft),t=parseFloat(s.paddingTop),w=b.clientWidth-l-parseFloat(s.paddingRight),h=b.clientHeight-t-parseFloat(s.paddingBottom),cw=Math.max(1,Math.min(w,h*ratio)),ch=cw/ratio;
  c.style.width=cw+'px';c.style.height=ch+'px';c.style.left=l+(w-cw)/2+'px';c.style.top=t+(h-ch)/2+'px'}
const roP=new ResizeObserver(()=>{for(const[s,c]of[['setup','prev'],['clear','clearCv']])if(!$(s).hidden)place($(c),$(c).width/$(c).height)});for(const c of['prev','clearCv'])roP.observe($(c).parentElement);
/* settings tabs: one at a time */
function tab(p){for(const b of $('tabs').children)b.setAttribute('aria-pressed',b.dataset.p===p);for(const q of $('panels').children)q.classList.toggle('open',q.dataset.panel===p)}
$('tabs').onclick=e=>{const p=e.target.dataset.p;if(p)tab(p)};tab('size');

/* ---------- remove the background ---------- */
const HELP={clear:'Tap the sky, the ground or anything else to remove it.',keep:'Tap the character. Everything not joined to it goes.'};
const cropTo=(g,w,h)=>{g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(src.canvas,crop[0]*src.width,crop[1]*src.height,crop[2]*src.width,crop[3]*src.height,0,0,w,h)};
function drawClear(note){const a=analyse(src,crop,ops),c=$('clearCv'),g=ctxOf(c,a.w,a.h);cropTo(g,a.w,a.h);
  if(a.gone){const im=g.getImageData(0,0,a.w,a.h);for(let i=0;i<a.gone.length;i++)if(a.gone[i]){const v=((i%a.w>>3)+((i/a.w|0)>>3))&1?[255,255,255]:[226,232,250];im.data.set(v,i*4)}g.putImageData(im,0,0)}
  place(c,a.w/a.h);$('bgUndo').disabled=!ops.length;$('bgHelp').textContent=note||HELP[document.querySelector('[name=bg]:checked').value]}
const cleared=()=>{const g=analyse(src,crop,ops).gone;return g?g.reduce((s,v)=>s+(v?1:0),0):0};
function clearOp(o){const n=cleared();ops=[...ops,o];
  if(cleared()===n){ops=ops.slice(0,-1);drawClear(o.k==='edges'?'The edges are too mixed to clear in one go. Tap the parts instead.':o.k==='keep'?'Clear the area around it first, then tap it.':'Nothing to clear there. Try the middle of the area.')}else drawClear()}
$('clearCv').onclick=e=>{const r=$('clearCv').getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;clearOp({k:document.querySelector('[name=bg]:checked').value,x:crop[0]+x*crop[2],y:crop[1]+y*crop[3]})};
for(const n of['bgClear','bgKeep'])$(n).onchange=()=>drawClear();
$('bgEdges').onclick=()=>clearOp({k:'edges'});$('bgUndo').onclick=()=>{ops=ops.slice(0,-1);drawClear()};$('bgDone').onclick=openSetup;$('bgOpen').onclick=()=>{show('clear');drawClear()};

/* crop: a box over the photo, kept as fractions [x,y,w,h] */
let grab=null;
function openCrop(){show('crop');const c=$('photoCv'),h=$('crop').querySelector('.pic'),s=getComputedStyle(h),aw=h.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight),ah=h.clientHeight-parseFloat(s.paddingTop)-parseFloat(s.paddingBottom),k=Math.min(aw/src.width,ah/src.height);
  c.width=src.width;c.height=src.height;c.getContext('2d').drawImage(src.canvas,0,0);c.style.width=src.width*k+'px';c.style.height=src.height*k+'px';drawBox()}
function drawBox(){const b=$('box').style;[b.left,b.top,b.width,b.height]=crop.map(v=>v*100+'%')}
$('box').addEventListener('pointerdown',e=>{if(grab)return;e.preventDefault();$('box').setPointerCapture(e.pointerId);grab={id:e.pointerId,c:e.target.dataset.c||'',x:e.clientX,y:e.clientY,from:crop}});
$('box').addEventListener('pointermove',e=>{if(!grab||e.pointerId!==grab.id)return;const r=$('photoCv').getBoundingClientRect(),dx=(e.clientX-grab.x)/r.width,dy=(e.clientY-grab.y)/r.height,min=.08;let[x,y,w,h]=grab.from;const x1=x+w,y1=y+h,c=grab.c;
  if(!c){x=clamp(x+dx,0,1-w);y=clamp(y+dy,0,1-h)}
  else{let a=x,b=y,p=x1,q=y1;if(c[1]==='w')a=clamp(x+dx,0,x1-min);else p=clamp(x1+dx,x+min,1);if(c[0]==='n')b=clamp(y+dy,0,y1-min);else q=clamp(y1+dy,y+min,1);x=a;y=b;w=p-a;h=q-b}
  crop=[x,y,w,h];drawBox()});
for(const t of['pointerup','pointercancel'])$('box').addEventListener(t,e=>{if(grab&&e.pointerId===grab.id)grab=null});
$('whole').onclick=()=>{crop=WHOLE;openSetup()};$('cropped').onclick=openSetup;$('recrop').onclick=()=>openCrop();
const roC=new ResizeObserver(()=>{if(!$('crop').hidden&&src)openCrop()});roC.observe($('crop'));
let pt;
function labels(){const v=+$('inch').value;$('inchO').value=`${v} inch${v===1?'':'es'}`;$('colsO').value=$('cols').value;$('bgNote').textContent=ops.length?`Done, with ${ops.length} tap${ops.length===1?'':'s'}.`:"Tap away the parts you don't want.";$('bgOpen').textContent=ops.length?'Change':'Remove'}
function drawPreview(){const s=clamp(Math.floor(1200/Math.max(draft.W,draft.H)),4,24),c=$('prev');Chart.paint(ctxOf(c,draft.W*s+4,draft.H*s+4),draft,2,2,s,false);place(c,c.width/c.height)}
function preview(){labels();
  try{const o=settings();draft=convertPhoto(src,o);draft.holes=o.holes;drawPreview();$('prev').hidden=false;
    $('got').textContent=`Finished size: ${inches(draft.W,draft.H,o.holes)} (${cms(draft.W,draft.H,o.holes)})`;$('got2').textContent=`${draft.W} × ${draft.H} stitches, ${draft.pal.length} colours`}
  catch(err){console.error(err);draft=null;$('prev').hidden=true;$('got').textContent="This photo couldn't be turned into a chart.";$('got2').textContent='Try a smaller crop, or a different photo.'}
  $('make').disabled=!draft;$('holdTip').hidden=!draft}
/* press and hold the preview to see the photo */
let peek=false;
$('prev').addEventListener('pointerdown',e=>{if(!draft||e.button)return;e.preventDefault();try{$('prev').setPointerCapture(e.pointerId)}catch{}peek=true;const c=$('prev'),g=c.getContext('2d');cropTo(g,c.width,c.height)});
for(const t of['pointerup','pointercancel'])$('prev').addEventListener(t,()=>{if(peek){peek=false;if(draft)drawPreview()}});
for(const t of['contextmenu','touchstart'])$('prev').addEventListener(t,e=>e.preventDefault(),{passive:false});
const later=()=>{labels();clearTimeout(pt);pt=setTimeout(()=>{pt=0;preview()},90)};
for(const n of['inch','cols'])$(n).oninput=later;
for(const h of[10,13,14,18])$('h'+h).onchange=()=>{limits();later()};
for(const[m,n]of[['modeC',8],['modeS',12],['modeD',16]])$(m).onchange=()=>{$('cols').value=n;later()};
$('lines').onchange=()=>{linesSet=true;later()};
$('back').onclick=()=>{if(D){setSettings(used);src=used.src||src;show('edit')}else show('start')};
$('setup').querySelector('form').onsubmit=e=>{e.preventDefault();if(pt){clearTimeout(pt);pt=0;preview()}if(!draft)return;
  if(D&&(D.old||past.length))$('ask').showModal();else make()};
$('no').onclick=()=>$('ask').close();
$('yes').onclick=()=>{$('ask').close();make()};
$('photo').onclick=()=>{if(src)openSetup();else $('file').click()};
function make(){used={...settings(),src};begin(draft);show('edit');keep()}

/* ---------- editor state ---------- */
let past=[],next=[],cnt=[],kept=new Set,sel=0,tool='paint',prevTool='paint',brush=3,from=-1,to=-1,slot='from';
let symbols=true,centre=true; // show symbols in the stitches, and the centre marks
const cache=canvas(1,1);let cg; // the chart at one pixel a stitch
const shown=i=>cnt[i]>0||kept.has(i)||i===sel;
function begin(d){D=d;D.holes=D.holes||18;past=[];next=[];kept=new Set(d.kept||[]);sel=d.sel||0;from=to=-1;slot='from';
  cnt=D.pal.map(()=>0);for(const v of D.grid)cnt[v]++;
  const ok=(a,t)=>Array.isArray(a)&&a.length===D.pal.length&&a.every(t);
  if(!ok(D.sym,v=>Number.isInteger(v)&&v>=0)){let n=0;const spare=D.pal.map((_,i)=>i);D.sym=[];for(const i of spare)if(shown(i))D.sym[i]=n++;for(const i of spare)if(D.sym[i]==null)D.sym[i]=n++}
  if(!ok(D.names,v=>typeof v==='string'))D.names=Chart.names(D.pal);
  cg=ctxOf(cache,D.W,D.H);const im=cg.createImageData(D.W,D.H),c=D.pal.map(h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)));D.grid.forEach((v,i)=>{im.data.set(c[v],i*4);im.data[i*4+3]=255});cg.putImageData(im,0,0);
  keySig='';view.s=0;setTool('paint')}
const freeSymbol=()=>{const all=new Set(D.sym),vis=new Set(D.sym.filter((_,i)=>shown(i)));for(let n=0;n<Chart.SYMBOLS.length;n++)if(!all.has(n))return n;for(let n=0;n<Chart.SYMBOLS.length;n++)if(!vis.has(n))return n;return D.sym.length};
const colour=h=>{let i=D.pal.indexOf(h);if(i<0){const n=freeSymbol();i=D.pal.push(h)-1;cnt[i]=0;D.sym[i]=n;D.names[i]=Chart.nameNew(h,D.names.slice(0,i))}return i};
function put(i,c){cnt[D.grid[i]]--;cnt[c]++;D.grid[i]=c;cg.fillStyle=D.pal[c];cg.fillRect(i%D.W,Math.floor(i/D.W),1,1)}
function commit(idx,old,c){if(!idx.length)return;past.push({idx:Uint32Array.from(idx),old:Uint16Array.from(old),c});if(past.length>100){past.shift();D.old=true}next=[];changed()}
function changed(){ui();keep()}
function undo(){finish();const e=past.pop();if(!e)return;e.idx.forEach((i,n)=>put(i,e.old[n]));next.push(e);dirty();changed()}
function redo(){finish();const e=next.pop();if(!e)return;e.idx.forEach(i=>put(i,e.c));past.push(e);dirty();changed()}
/* the outline tool starts in black, added to the key if the chart has none */
function black(){let b=-1,t=70;D.pal.forEach((h,i)=>{const m=Math.max(...[1,3,5].map(q=>parseInt(h.slice(q,q+2),16)));if(shown(i)&&m<t){t=m;b=i}});if(b<0){b=colour('#1a1a1a');kept.add(b)}return b}
$('undo').onclick=undo;$('redo').onclick=redo;
addEventListener('keydown',e=>{if($('edit').hidden||document.querySelector('dialog[open]')||!(e.ctrlKey||e.metaKey))return;const k=e.key.toLowerCase();if(k==='z'){e.preventDefault();e.shiftKey?redo():undo()}else if(k==='y'){e.preventDefault();redo()}});

function fill(x,y){const a=D.grid[y*D.W+x],W=D.W,H=D.H;if(a===sel)return;const q=[y*W+x],idx=[];put(q[0],sel);
  while(q.length){const i=q.pop(),cx=i%W;idx.push(i);
    const go=j=>{if(D.grid[j]===a){put(j,sel);q.push(j)}};
    if(cx>0)go(i-1);if(cx<W-1)go(i+1);if(i>=W)go(i-W);if(i<W*(H-1))go(i+W)}
  dirty();commit(idx,idx.map(()=>a),sel)}
$('swap').onclick=()=>{if(from<0||to<0||from===to)return;const idx=[];D.grid.forEach((v,i)=>{if(v===from)idx.push(i)});idx.forEach(i=>put(i,to));
  const a=from;kept.delete(a);sel=to;from=to=-1;slot='from';dirty();commit(idx,idx.map(()=>a),sel)};

/* ---------- drawing the view ---------- */
const cv=$('cv'),ct=cv.getContext('2d'),view={x:0,y:0,s:0};let dpr=1,VW=0,VH=0,box=null,raf=0;
const fitS=()=>Math.min((VW-24)/D.W,(VH-24)/D.H); // leaves room round the edge for the centre arrows
function fit(){dpr=Math.min(devicePixelRatio||1,3);const w=$('stage').clientWidth,h=$('stage').clientHeight;if(!w||!h||!D)return;
  const was=view.s&&VW?view.s/fitS():0,cx=was?(VW/2-view.x)/view.s:0,cy=was?(VH/2-view.y)/view.s:0;
  VW=w;VH=h;const pw=Math.round(w*dpr),ph=Math.round(h*dpr);if(cv.width!==pw||cv.height!==ph){cv.width=pw;cv.height=ph}
  view.s=fitS()*Math.max(1,was);view.x=VW/2-cx*view.s;view.y=VH/2-cy*view.s;bound();dirty()}
function bound(){const lo=fitS();view.s=clamp(view.s,lo,Math.max(lo,48));const w=D.W*view.s,h=D.H*view.s,m=40;
  view.x=w<=VW?(VW-w)/2:clamp(view.x,VW-w-m,m);view.y=h<=VH?(VH-h)/2:clamp(view.y,VH-h-m,m)}
function dirty(x0=0,y0=0,x1=1e9,y1=1e9){box=box?[Math.min(box[0],x0),Math.min(box[1],y0),Math.max(box[2],x1),Math.max(box[3],y1)]:[x0,y0,x1,y1];if(!raf)raf=requestAnimationFrame(draw)}
let stamps=[],stampS=0;
const symbolsShow=()=>symbols&&view.s>=6; // too small to read below this
function draw(){raf=0;if(!D||!VW||!box)return;const[bx0,by0,bx1,by1]=box;box=null;
  const p=view.s*dpr,ox=view.x*dpr,oy=view.y*dpr,W=D.W,H=D.H,all=bx1>=1e9,X=i=>Math.round(ox+i*p),Y=i=>Math.round(oy+i*p);
  let vx0=clamp(Math.floor(-ox/p),0,W),vx1=clamp(Math.ceil((cv.width-ox)/p),0,W),vy0=clamp(Math.floor(-oy/p),0,H),vy1=clamp(Math.ceil((cv.height-oy)/p),0,H);
  const bold=Math.max(1,Math.round(clamp(view.s*.18,.7,2)*dpr));
  ct.save();
  if(all){ct.fillStyle='#fff';ct.fillRect(0,0,cv.width,cv.height)}
  else{vx0=Math.max(vx0,bx0-1);vy0=Math.max(vy0,by0-1);vx1=Math.min(vx1,bx1+2);vy1=Math.min(vy1,by1+2);if(vx1<=vx0||vy1<=vy0){ct.restore();return}
    ct.beginPath();ct.rect(X(vx0),Y(vy0),X(vx1)-X(vx0),Y(vy1)-Y(vy0));ct.clip()}
  if(p>=8){ // exact stitch edges
    const e=[];for(let x=vx0;x<=vx1;x++)e.push(X(x));
    for(let y=vy0;y<vy1;y++){const t=Y(y),h=Y(y+1)-t;for(let x=vx0;x<vx1;){const c=D.grid[y*W+x];let q=x+1;while(q<vx1&&D.grid[y*W+q]===c)q++;ct.fillStyle=D.pal[c];ct.fillRect(e[x-vx0],t,e[q-vx0]-e[x-vx0],h);x=q}}
  }else{ct.imageSmoothingEnabled=false;ct.drawImage(cache,ox,oy,W*p,H*p)}
  if(symbolsShow()){const s=Math.round(p);if(stampS!==s){stamps=[];stampS=s}
    for(let y=vy0;y<vy1;y++)for(let x=vx0;x<vx1;x++){const c=D.grid[y*W+x];let k=stamps[c];if(!k){k=stamps[c]=canvas(s,s);Chart.symbol(k.getContext('2d'),D.sym[c],D.pal[c],0,0,s)}ct.drawImage(k,X(x),Y(y))}}
  if(tool==='outline'&&used.src){const s=used.src,c=used.crop; // the photo, lined up under the pen
    ct.globalAlpha=1-fade/100;ct.imageSmoothingEnabled=true;ct.imageSmoothingQuality='high';ct.drawImage(s.canvas,c[0]*s.width,c[1]*s.height,c[2]*s.width,c[3]*s.height,ox,oy,W*p,H*p);ct.globalAlpha=1;
    ct.fillStyle=D.pal[sel];for(let y=vy0;y<vy1;y++)for(let x=vx0;x<vx1;x++)if(D.grid[y*W+x]===sel)ct.fillRect(X(x),Y(y),X(x+1)-X(x),Y(y+1)-Y(y))}
  // one stitch of overlap, so the lines at the edge of a small redraw match a full one
  Chart.lines(ct,Math.max(0,vx0-1),Math.max(0,vy0-1),Math.min(W,vx1+1),Math.min(H,vy1+1),X,Y,p>=7?Math.max(1,Math.round(dpr*.5)):0,bold,0,0,W,H,view.s>=6);
  if(centre){const[cx,cy]=Chart.centreStitch(ct,W,H,X,Y,Math.round(dpr*2.5),9*dpr),s=9*dpr,w=cv.width,h=cv.height;
    // arrows sit at the chart's edges, or at the edge of the view when the chart runs past it
    if(cx>=0&&cx<=w){Chart.arrow(ct,cx,clamp(Y(0)-dpr,s,h),0,1,s);Chart.arrow(ct,cx,clamp(Y(H)+dpr,0,h-s),0,-1,s)}
    if(cy>=0&&cy<=h){Chart.arrow(ct,clamp(X(0)-dpr,s,w),cy,1,0,s);Chart.arrow(ct,clamp(X(W)+dpr,0,w-s),cy,-1,0,s)}}
  ct.restore();if(stroke)counts()}
/* bring the centre stitch to the middle of the screen, close enough to count stitches */
function goCentre(){view.s=Math.max(view.s,Math.min(20,Math.max(fitS(),20)));view.x=VW/2-(Math.floor(D.W/2)+.5)*view.s;view.y=VH/2-(Math.floor(D.H/2)+.5)*view.s;bound();dirty()}
const roS=new ResizeObserver(()=>{if(!$('edit').hidden)fit()});roS.observe($('stage'));

/* ---------- fingers ---------- */
const pts=new Map;let stroke=null,tap=null,pinch=null,pan=null,penId=0;
const pos=e=>{const r=cv.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
const cell=p=>[Math.floor((p.x-view.x)/view.s),Math.floor((p.y-view.y)/view.s)];
const inside=([x,y])=>x>=0&&y>=0&&x<D.W&&y<D.H;
function stamp(x,y){const b=tool==='outline'?pen:brush,r=(b-1)/2,rr=(r+.35)**2;
  for(let j=Math.max(0,y-r);j<=Math.min(D.H-1,y+r);j++)for(let i=Math.max(0,x-r);i<=Math.min(D.W-1,x+r);i++){
    if(b>3&&(i-x)**2+(j-y)**2>rr)continue;const n=j*D.W+i;if(D.grid[n]===stroke.c)continue;if(!stroke.old.has(n))stroke.old.set(n,D.grid[n]);put(n,stroke.c)}
  dirty(x-r,y-r,x+r,y+r);if(tool==='outline'&&pen===1)neat(x,y)}
/* keep a drawn line one stitch thick: drop the corner stitch when the two either side of it touch diagonally */
function neat(x,y){const t=stroke.path=stroke.path||[],l=t[t.length-1];if(l&&l[0]===x&&l[1]===y)return;t.push([x,y]);if(t.length<3)return;const a=t[t.length-3],b=t[t.length-2];
  if(Math.abs(a[0]-x)===1&&Math.abs(a[1]-y)===1&&(b[0]===a[0]||b[1]===a[1])&&(b[0]===x||b[1]===y)){t.splice(t.length-2,1);const n=b[1]*D.W+b[0];if(inside(b)&&stroke.old.has(n)&&!t.some(q=>q[0]===b[0]&&q[1]===b[1])){put(n,stroke.old.get(n));stroke.old.delete(n);dirty(b[0],b[1],b[0],b[1])}}}
function lineTo([x1,y1]){let[x,y]=stroke.at;const dx=Math.abs(x1-x),dy=-Math.abs(y1-y),sx=x<x1?1:-1,sy=y<y1?1:-1;let er=dx+dy;
  while(x!==x1||y!==y1){const e2=2*er;if(e2>=dy){er+=dy;x+=sx}if(e2<=dx){er+=dx;y+=sy}stamp(x,y)}stroke.at=[x1,y1]}
function finish(){if(!stroke)return;const s=stroke;stroke=null;commit([...s.old.keys()],[...s.old.values()],s.c)}
function revert(){if(!stroke)return;for(const[i,o]of stroke.old)put(i,o);stroke=null;dirty()}
const two=()=>{const[a,b]=[...pts.values()];return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}};
cv.addEventListener('pointerdown',e=>{e.preventDefault();try{cv.setPointerCapture(e.pointerId)}catch{}
  if(e.pointerType==='mouse'&&e.button){if(e.button===1)pan=pos(e);return}
  // with a pencil down, ignore the hand resting on the screen
  if(e.pointerType==='pen'){if(!penId&&pts.size){revert();pts.clear();pinch=tap=null}penId=e.pointerId}else if(penId)return;
  pts.set(e.pointerId,pos(e));
  if(pts.size===1){const c=cell(pos(e));if(tool==='paint'||tool==='outline'){stroke={old:new Map,at:c,c:sel};stamp(...c)}else tap=pos(e)}
  else{revert();tap=null;pinch=pts.size===2?two():null}});
cv.addEventListener('pointermove',e=>{
  if(pan){const p=pos(e);view.x+=p.x-pan.x;view.y+=p.y-pan.y;pan=p;bound();dirty();return}
  if(!pts.has(e.pointerId))return;pts.set(e.pointerId,pos(e));
  if(pinch&&pts.size===2){const n=two(),lo=fitS(),s=clamp(view.s*n.d/pinch.d,lo,Math.max(lo,48)),k=s/view.s;view.x=n.x-(pinch.x-view.x)*k;view.y=n.y-(pinch.y-view.y)*k;view.s=s;bound();pinch=n;dirty()}
  else if(stroke){const l=e.getCoalescedEvents?.()||[];for(const q of l.length?l:[e])lineTo(cell(pos(q)))}
  else if(tap){const p=pos(e);if(Math.hypot(p.x-tap.x,p.y-tap.y)>14)tap=null}});
function up(e){if(e.pointerId===penId)penId=0;else if(e.pointerType==='touch'&&!pts.has(e.pointerId))return;
  if(e.type==='pointerup'&&pts.has(e.pointerId)){if(stroke){lineTo(cell(pos(e)));finish()}else if(tap){const c=cell(tap);if(inside(c))act(c)}}
  else if(stroke)finish();
  pan=null;tap=null;pts.delete(e.pointerId);pinch=pts.size===2?two():null}
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
for(const t of['touchstart','touchmove','gesturestart','gesturechange','contextmenu'])cv.addEventListener(t,e=>e.preventDefault(),{passive:false});
cv.addEventListener('wheel',e=>{e.preventDefault();const p=pos(e),lo=fitS(),s=clamp(view.s*Math.exp(-clamp(e.deltaY,-60,60)*.005),lo,Math.max(lo,48)),k=s/view.s;view.x=p.x-(p.x-view.x)*k;view.y=p.y-(p.y-view.y)*k;view.s=s;bound();dirty()},{passive:false});
function act([x,y]){const c=D.grid[y*D.W+x];if(tool==='fill')fill(x,y);else if(tool==='replace')choose(c);else if(tool==='pick'){sel=c;setTool(prevTool);reveal();keep()}}

/* ---------- toolbar ---------- */
const SIZES=[1,3,7,13];
$('sizes').innerHTML=SIZES.map((s,i)=>`<button data-s="${s}" aria-label="Brush ${s} stitches wide"><i style="width:${[7,12,18,25][i]}px;height:${[7,12,18,25][i]}px"></i></button>`).join('');
$('sizes').onclick=e=>{const b=e.target.closest('button');if(b){brush=+b.dataset.s;ui()}};
let pen=1,fade=35;
$('pens').innerHTML=[1,3].map((s,i)=>`<button data-s="${s}" aria-label="Line ${s} stitch${s>1?'es':''} thick"><i style="width:${[7,14][i]}px;height:${[7,14][i]}px"></i></button>`).join('');
$('pens').onclick=e=>{const b=e.target.closest('button');if(b){pen=+b.dataset.s;ui()}};
$('fade').oninput=()=>{fade=+$('fade').value;dirty()};
function setTool(t){if(t==='pick'&&tool!=='pick')prevTool=tool==='replace'?'paint':tool;if(t==='outline'&&tool!=='outline'&&tool!=='pick')sel=black();if((t==='outline')!==(tool==='outline'))dirty();if(t==='replace'){from=to=-1;slot='from'}tool=t;ui()}
$('tools').onclick=e=>{const t=e.target.closest('[data-t]')?.dataset.t;if(t)setTool(t)};
function choose(i){if(tool==='replace'){if(slot==='from'){if(!cnt[i])return;from=i;if(to===i)to=-1;slot='to'}else if(i!==from)to=i}else{sel=i;if(tool==='pick')tool=prevTool;if(tool==='outline')dirty();keep()}ui()}
const reveal=()=>$('swatches').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
$('swatches').onclick=e=>{const b=e.target.closest('button');if(b)choose(+b.dataset.i)};
$('newcol').onchange=e=>{const i=colour(e.target.value);kept.add(i);if(tool==='replace')slot='to';choose(i);reveal();keep()};
$('cent').onclick=()=>{centre=!centre;dirty();ui();keep()};$('mid').onclick=goCentre;
$('symb').onclick=()=>{symbols=!symbols;dirty();ui();keep()};
$('from').onclick=()=>{slot='from';ui()};$('to').onclick=()=>{slot='to';ui()};
const say=n=>n.toLocaleString('en-GB');
const stitches=n=>`${say(n)} ${n===1?'stitch':'stitches'}`;
let keySig='',tilesEl=[];
/* the key is rebuilt only when its colours change, so it keeps its scroll place */
function key(on){const list=D.pal.map((_,i)=>i).filter(shown),sig=list.join()+'|'+D.sym.join();
  if(sig!==keySig){keySig=sig;const box=$('strip'),top=box.scrollTop;$('swatches').innerHTML=list.map(i=>`<button data-i="${i}">${Chart.swatch(D.pal[i],D.sym[i])}<span><b></b><span></span></span></button>`).join('');
    tilesEl=[...$('swatches').children];for(const b of tilesEl)b.title=b.querySelector('b').textContent=D.names[+b.dataset.i];box.scrollTop=top}
  for(const b of tilesEl)b.setAttribute('aria-pressed',+b.dataset.i===on);counts()}
function counts(){for(const b of tilesEl){const t=b.lastChild.lastChild,v=say(cnt[+b.dataset.i]);if(t.textContent!==v)t.textContent=v}}
function ui(){
  document.querySelectorAll('#tools [data-t]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===tool));
  document.querySelectorAll('#ctx>[data-for]').forEach(d=>d.hidden=!d.dataset.for.split(' ').includes(tool));
  $('sizes').hidden=tool!=='paint';$('hint').hidden=tool==='paint';document.querySelectorAll('#sizes button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.s===brush));
  $('hint').textContent={fill:'Tap an area to fill',pick:'Tap a stitch'}[tool]||'';$('symb').setAttribute('aria-pressed',symbols);$('cent').setAttribute('aria-pressed',centre);
  for(const[n,v]of[['from',from],['to',to]]){const b=$(n),i=b.firstChild;b.setAttribute('aria-pressed',slot===n);i.className=v<0?'none':'';i.innerHTML=v<0?'':Chart.swatch(D.pal[v],D.sym[v]);b.setAttribute('aria-label',(n==='from'?'From ':'To ')+(v<0?'(choose a colour)':D.names[v]))}
  $('swap').disabled=from<0||to<0;$('swap').textContent=from<0?'Replace':`Replace ${say(cnt[from])}`;
  document.querySelectorAll('#pens button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.s===pen));$('fadeRow').hidden=!used.src;$('noPhoto').hidden=!!used.src;
  $('info').textContent=`${inches(D.W,D.H,D.holes)} on ${D.holes}-hole\n${D.W} × ${D.H} stitches`;
  $('undo').disabled=!past.length;$('redo').disabled=!next.length;
  key(tool==='replace'?(slot==='from'?from:to):sel)}

/* ---------- saving on this device ---------- */
let st=0;
const pack=a=>{const b=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)};
const unpack=s=>{const t=atob(s),b=new Uint8Array(t.length);for(let i=0;i<t.length;i++)b[i]=t.charCodeAt(i);return new Uint16Array(b.buffer)};
function keep(){clearTimeout(st);st=setTimeout(store,500)}
function store(){clearTimeout(st);st=0;if(!D)return;
  const o={W:D.W,H:D.H,pal:D.pal,sym:D.sym,names:D.names,symbols,centre,grid:pack(D.grid),kept:[...kept],sel,old:!!(D.old||past.length),holes:D.holes,inch:used.inch,cols:used.cols,mode:used.mode,lines:used.lines,ops:used.ops,crop:used.crop};
  const s=used.src;if(s&&!s.url)try{s.url=s.canvas.toDataURL('image/jpeg',.85)}catch{}
  try{localStorage.setItem(KEY,JSON.stringify({...o,photo:s?.url}))}catch{try{localStorage.setItem(KEY,JSON.stringify(o))}catch{}}}
addEventListener('pagehide',()=>{if(st)store()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&st)store()});
function restore(){try{const o=JSON.parse(localStorage.getItem(KEY));if(!o)return false;const grid=unpack(o.grid);
    if(grid.length!==o.W*o.H||!o.pal.every(h=>/^#[0-9a-f]{6}$/.test(h))||grid.some(v=>v>=o.pal.length))return false;
    used={src:null};for(const k in BLANK)used[k]=o[k]??BLANK[k];
    if(o.holes==null){used.inch=o.W/18;used.ops=o.plain?[{k:'edges'}]:[]}setSettings(used); // charts from before sizes were in inches

    symbols=o.symbols!==false;centre=o.centre!==false;begin({W:o.W,H:o.H,pal:o.pal,sym:o.sym,names:o.names,holes:o.holes,grid,kept:o.kept,sel:o.sel<o.pal.length?o.sel:0,old:o.old});show('edit');
    if(o.photo)load(o.photo).then(i=>{const s=pixels(i,i.naturalWidth,i.naturalHeight);s.url=o.photo;used.src=s;src=src||s;ui();if(tool==='outline')dirty()}).catch(()=>{});
    return true}catch{return false}}

/* ---------- PNG ---------- */
let blob=null,shotURL='';
async function chartPNG(){await Promise.all([500,700].map(w=>document.fonts.load(w+' 20px "Barlow Semi Condensed"'))).catch(()=>{});
  const{W,H}=D,s=clamp(Math.floor(Math.sqrt(11e6/(W*H))),8,28),m=50,cw=Math.max(W*s+m*2,760),x0=Math.floor((cw-W*s)/2),F=(w,p)=>`${w} ${p}px "Barlow Semi Condensed",sans-serif`,top=108;
  const list=D.pal.map((_,i)=>i).filter(i=>cnt[i]).sort((a,b)=>cnt[b]-cnt[a]),cols=Math.max(3,Math.floor((cw-m*2)/260)),kw=Math.floor((cw-m*2)/cols),ky=top+H*s+88,rh=60;
  const c=canvas(1,1),g=ctxOf(c,cw,ky+Math.ceil(list.length/cols)*rh+m);g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  g.fillStyle=Chart.INK;g.textBaseline='middle';g.font=F(700,34);g.fillText("Kimbell's Needlepoint Maker",x0<m?m:x0,36);
  g.font=F(500,17);g.textAlign='right';const rx=x0+W*s<700?cw-m:x0+W*s;g.fillText(`${inches(W,H,D.holes)} (${cms(W,H,D.holes)}) on ${D.holes}-hole canvas`,rx,27);g.fillText(`${W} × ${H} stitches, ${list.length} colours`,rx,50);
  Chart.paint(g,D,x0,top,s,true);
  {const[cx,cy]=Chart.centreStitch(g,W,H,i=>x0+i*s,i=>top+i*s,5,18);Chart.arrow(g,cx,top-3,0,1,13);Chart.arrow(g,cx,top+H*s+3,0,-1,13);Chart.arrow(g,x0-3,cy,1,0,13);Chart.arrow(g,x0+W*s+3,cy,-1,0,13)}
  g.fillStyle=Chart.INK;const ev=s*10<36?20:10;g.textAlign='center';for(let x=ev;x<=W;x+=ev)g.fillText(x,x0+x*s,top-27);
  g.textAlign='right';for(let y=ev;y<=H;y+=ev)g.fillText(y,x0-19,top+y*s);g.textAlign='left';
  g.font=F(700,20);g.fillText(Chart.centreText(W,H),Math.max(x0,m),top+H*s+46);
  list.forEach((i,n)=>{const x=m+n%cols*kw,y=ky+Math.floor(n/cols)*rh;g.fillStyle=D.pal[i];g.fillRect(x,y,44,44);Chart.symbol(g,D.sym[i],D.pal[i],x,y,44);g.strokeStyle=Chart.INK;g.lineWidth=2;g.strokeRect(x+1,y+1,42,42);
    g.fillStyle=Chart.INK;g.font=F(700,20);g.fillText(D.names[i],x+54,y+12,kw-60);g.font=F(500,18);g.fillText(stitches(cnt[i]),x+54,y+33,kw-60)});
  return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(),'image/png'))}
$('save').onclick=async()=>{finish();$('msg').textContent='Making the picture…';$('dl').disabled=true;$('shot').hidden=true;$('out').showModal();
  try{blob=await chartPNG();URL.revokeObjectURL(shotURL);$('shot').src=shotURL=URL.createObjectURL(blob);$('shot').hidden=false;$('dl').disabled=false;$('msg').textContent='You can also press and hold the picture to save it.'}
  catch{$('msg').textContent='The picture was too big for this phone. Try fewer stitches.'}};
$('dl').onclick=async()=>{
  const f=new File([blob],'needlepoint-chart.png',{type:'image/png'});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]})){
    try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}} // closed the share sheet
  const a=document.createElement('a');a.href=shotURL;a.download=f.name;document.body.append(a);a.click();a.remove();$('msg').textContent='Check your downloads.'};
$('shut').onclick=()=>$('out').close();

if(!restore())show('start');
}
