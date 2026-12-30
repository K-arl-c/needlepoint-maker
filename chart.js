/* How a chart is drawn: grid, symbols and colour names. Used by the editor, the previews and the saved picture. */
const Chart={};
{
const INK='#1b3699',DARK='#10245f';
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const lum=h=>{const[r,g,b]=rgb(h).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
/* white or dark blue, or plain black on the few middling colours where neither is clear enough */
const LD=lum(DARK),inkFor=h=>{const l=lum(h),w=1.05/(l+.05),d=(Math.max(l,LD)+.05)/(Math.min(l,LD)+.05);return Math.max(w,d)>=4.5?(w>d?'#ffffff':DARK):(l+.05)/.05>=4.5?'#000000':'#ffffff'};

/* Symbols on a 10 x 10 stitch: a path, plus 1 if it is filled in. The first nine are the design's own */
const SYMBOLS=[['M3 3l4 4M7 3l-4 4'],['M3 5h4'],['M5 3v4'],['M5 4.3v1.4'],['M5 3v4M3 5h4'],['M5 3l2 2-2 2-2-2z'],['M3 3l4 4'],['M3 7l2-4 2 4z'],['M3 3h4v4h-4z'],
['M7 3l-4 4'],['M7 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0z'],['M3 3h4v4h-4z',1],['M3 7l2-4 2 4z',1],['M7 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0z',1],['M3 3h4M5 3v4'],['M3 3l2 4 2-4z',1],['M3.4 3v4h3.6'],['M3 4h4M3 6h4'],['M4 3v4M6 3v4'],['M3 3v4M7 3v4M3 5h4'],
['M7 3l-4 2 4 2'],['M3 3l4 2-4 2'],['M3 3l2 4 2-4'],['M3 7l2-4 2 4'],['M3 7v-4l4 4v-4'],['M3 3h4l-4 4h4'],['M3 3v4h4v-4'],['M3 7v-4h4v4'],['M7 3h-4v4h4'],['M3 3h4v4h-4'],
['M3 7h4M5 7v-4'],['M3 3l2 2v2M7 3l-2 2'],['M3 3l2 4 2-4z'],['M5 2.7l2.300 2.300-2.300 2.300-2.300-2.300z',1],['M3 3l4 2-4 2z',1],['M7 3l-4 2 4 2z',1],['M3 5h4M3.500 3.300l3 3.400M6.500 3.300l-3 3.400'],['M2.800 2.800h4.400v4.400h-4.400zM5 4.700v.6'],['M2.800 2.800h4.400v4.400h-4.400zM2.800 2.800l4.400 4.400'],['M3 3v4h4zM7 3v0'],
['M7 3h-4v4h4M3 5h3'],['M7 3h-4v4M3 5h3'],['M3 3v4M7 3l-4 2 4 2'],['M3 3v4M3 5h4'],['M7 3v4M3 5h4'],['M3 3h4M3 7h4M5 3v4'],['M3 3v4l2-2 2 2v-4'],['M3 7v-4l2 2 2-2v4']];
let paths;
const symbolPath=n=>{paths=paths||SYMBOLS.map(s=>new Path2D(s[0]));return paths[n%paths.length]};
const isFilled=n=>!!SYMBOLS[n%SYMBOLS.length][1];
/* one symbol, drawn in a stitch s wide with its corner at x,y */
function symbol(g,n,col,x,y,s){g.save();g.translate(x+s/2,y+s/2);g.scale(s/10*1.18,s/10*1.18);g.translate(-5,-5);g.strokeStyle=g.fillStyle=inkFor(col);g.lineWidth=1.05;g.lineCap='butt';const p=symbolPath(n);if(isFilled(n))g.fill(p);g.stroke(p);g.restore()}
const swatch=(col,n)=>{const[d,f]=SYMBOLS[n%SYMBOLS.length],k=inkFor(col);return `<svg aria-hidden="true" width="28" height="28" viewBox="0 0 10 10"><rect x=".3" y=".3" width="9.400" height="9.400" fill="${col}" stroke="${INK}" stroke-width=".6"/><path transform="translate(5 5) scale(1.18) translate(-5 -5)" d="${d}" fill="${f?k:'none'}" stroke="${k}" stroke-width="1.050" stroke-linecap="butt" stroke-linejoin="miter"/></svg>`};

/* grid lines for columns x0..x1 and rows y0..y1; X and Y give pixel positions */
function lines(g,x0,y0,x1,y1,X,Y,fine,bold,offX=0,offY=0,W=1e9,H=1e9,halo=true){
  const run=(big,w,style)=>{g.fillStyle=style;const o=w>>1;
    for(let x=x0;x<=x1;x++){const b=(x+offX)%10===0||x===W;if(b===big)g.fillRect(X(x)-o,Y(y0)-(big?o:0),w,Y(y1)-Y(y0)+(big?w:0))}
    for(let y=y0;y<=y1;y++){const b=(y+offY)%10===0||y===H;if(b===big)g.fillRect(X(x0)-(big?o:0),Y(y)-o,X(x1)-X(x0)+(big?w:0),w)}};
  if(fine)run(false,fine,'rgba(110,130,205,.45)'); // shows on both pale and dark stitches
  if(bold>2&&halo)run(true,bold+2,'rgba(255,255,255,.4)');run(true,bold,INK)}

/* ---------- centre marks ---------- */
const RED='#d2433a';
/* The centre is one stitch. New charts have an odd count both ways, so it is the exact middle. Older charts can have an even count:
   then it is the stitch just right of, or below, the middle */
const mid=n=>Math.floor(n/2);
const centreText=(W,H)=>{const off=[W%2?'':'right of',H%2?'':'below'].filter(Boolean).join(' and ');return`Centre: stitch ${mid(W)+1} across, ${mid(H)+1} down${off?` (half a stitch ${off} the exact middle)`:''}`};
/* A red frame with white edges round the centre stitch. X and Y turn stitch positions into pixels, t is the frame's thickness and
   least its smallest inside size, so it can be found when zoomed out. Drawn over the stitches, never part of them */
function centreStitch(g,W,H,X,Y,t,least){const e=Math.max(1,Math.round(t*.4)),side=(P,n)=>{const a=P(mid(n)),b=P(mid(n)+1),more=Math.max(0,Math.ceil((least-(b-a))/2));return[a-more,b+more,(a+b)/2]};
  const[x0,x1,cx]=side(X,W),[y0,y1,cy]=side(Y,H),ring=(o,w,c)=>{g.fillStyle=c;const a=x0-o,b=y0-o,l=x1-x0+2*o,h=y1-y0+2*o;g.fillRect(a,b,l,w);g.fillRect(a,b+h-w,l,w);g.fillRect(a,b+w,w,h-2*w);g.fillRect(a+l-w,b+w,w,h-2*w)};
  ring(t+2*e,t+2*e,'#ffffff');ring(t+e,t,RED);return[cx,cy]}
/* a small arrow whose tip is at x,y. dx,dy is the way it points */
function arrow(g,x,y,dx,dy,s){g.beginPath();g.moveTo(x,y);g.lineTo(x-dx*s-dy*s*.7,y-dy*s-dx*s*.7);g.lineTo(x-dx*s+dy*s*.7,y-dy*s+dx*s*.7);g.closePath();g.fillStyle=RED;g.strokeStyle='#ffffff';g.lineWidth=Math.max(1,s*.16);g.lineJoin='miter';g.stroke();g.fill()}

/* a whole chart at a fixed stitch size */
function paint(g,d,x,y,s,symbols,offX=0,offY=0){const{W,H,grid,pal,sym}=d;
  for(let i=0;i<grid.length;i++){g.fillStyle=pal[grid[i]];g.fillRect(x+i%W*s,y+Math.floor(i/W)*s,s,s)}
  if(symbols){const t=pal.map((c,i)=>{const k=document.createElement('canvas');k.width=k.height=s;symbol(k.getContext('2d'),sym?sym[i]:i,c,0,0,s);return k});for(let i=0;i<grid.length;i++)g.drawImage(t[grid[i]],x+i%W*s,y+Math.floor(i/W)*s)}
  lines(g,0,0,W,H,i=>x+i*s,i=>y+i*s,s>=5?Math.max(1,Math.round(s*.06)):0,Math.max(1,Math.round(s*.18)),offX,offY,offX?1e9:W,offY?1e9:H)}

/* ---------- plain names ---------- */
function look(h){const[r,g,b]=rgb(h).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4),l=Math.cbrt(.4122*r+.5363*g+.0514*b),m=Math.cbrt(.2119*r+.6807*g+.1074*b),s=Math.cbrt(.0883*r+.2817*g+.63*b),
  A=1.978*l-2.4286*m+.4506*s,B=.0259*l+.7828*m-.8087*s;return{L:.2105*l+.7936*m-.0041*s,C:Math.hypot(A,B),h:(Math.atan2(B,A)*180/Math.PI+360)%360}}
function plain({L,C,h}){
  if(L<.2)return'Black';
  if(L>.86&&C>.012&&C<.055&&h>30&&h<115)return'Cream';
  if(C<.022)return L>.965?'White':L>.75?'Pale grey':L>.45?'Grey':'Charcoal';
  if(C<.055&&h>30&&h<115)return L>.86?'Cream':L>.7?'Beige':L>.45?'Taupe':'Brown';
  if(C<.04)return L>.75?'Pale grey':L>.45?'Grey':L>.3?'Charcoal':'Black';
  if(h<14||h>=345)return L>.68?'Pink':L>.5?'Raspberry':'Plum';
  if(h<38)return L>.7?(h>24?'Coral':'Pink'):L<.38?'Maroon':'Red';
  if(h<100&&(L<.52||(C<.125&&L<.68)))return h>88?'Olive':'Brown';
  if(h<78&&C<.1)return L>.7?'Peach':'Tan';
  if(h<50)return L<.62?'Rust':'Coral';
  if(h<76)return'Orange';
  if(h<112)return C<.1?'Sand':L<.7?'Mustard':'Yellow';
  if(h<128)return L<.6?'Olive':'Lime';
  if(h<165)return'Green';
  if(h<215)return L<.4?'Dark teal':'Teal';
  if(h<285)return L<.37?'Navy':L>.72?'Sky blue':'Blue';
  if(h<318)return L>.72?'Lilac':'Purple';
  return L>.7?'Pink':'Magenta'}
/* names for a whole palette: shades of one name become Dark, Light and so on */
function names(pal){const seen=pal.map(look),out=pal.map((_,i)=>plain(seen[i])),by=new Map;out.forEach((n,i)=>by.has(n)?by.get(n).push(i):by.set(n,[i]));
  const taken=new Set(by.keys());
  for(const[n,l]of by){if(l.length<2)continue;l.sort((a,b)=>seen[a].L-seen[b].L);const low=n.replace(/^(Dark|Pale) /,'').toLowerCase(),plainN=n;
    const words=/^(Dark|Pale) /.test(n)?null:l.length===2?(n==='White'||n==='Black'||seen[l[1]].L>.8?['Dark','']:['','Light']):l.length===3?['Dark','','Light']:l.length===4?['Dark','','Light','Pale']:l.length===5?['Deep','Dark','','Light','Pale']:null;
    l.forEach((i,k)=>{if(words&&!words[k])return;let v=words?`${words[k]} ${low}`:`${n} ${k+1}`;if(taken.has(v))v=`${plainN} ${k+1}`;while(taken.has(v))v+=' b';taken.add(v);out[i]=v})}
  return out}
/* a name for one more colour, without renaming the others */
function nameNew(col,have){const l=look(col),n=plain(l),used=new Set(have);if(!used.has(n))return n;for(let k=2;;k++)if(!used.has(`${n} ${k}`))return`${n} ${k}`}
Object.assign(Chart,{INK,SYMBOLS,inkFor,lum,symbol,swatch,lines,paint,centreStitch,centreText,arrow,names,nameNew});
}
