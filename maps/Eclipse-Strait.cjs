#!/usr/bin/env node
/*
  ECLIPSE STRAIT  |  1v1 skirmish for Sunforge vs Nightfall 3.9.1
  Run with Node.js 18+  |  node Eclipse-Strait.cjs [output_directory]
  Uses the Node standard library only. Terrain, props and textures are computed
  from geometric primitives. No map template, downloaded art or editor needed.
  Coordinates in the layout section are tile centres, with north at the top.
*/
'use strict';
const fs = require('node:fs'), path=require('node:path'), zlib=require('node:zlib');
const assert=require('node:assert/strict');
const out=path.resolve(process.argv[2] || 'Eclipse-Strait');
fs.mkdirSync(out,{recursive:true});
const write=(f,data)=>fs.writeFileSync(path.join(out,f),data);
const W=177, H=113, MID=88, T=20, PX=W*T, PY=H*T, SEED=391092;
const {sin,cos,abs,sqrt,round,floor,max,min,PI,atan2,hypot,imul}=Math,TAU=PI*2;
const clamp=(x,a=0,b=1)=>max(a,min(b,x)), lerp=(a,b,t)=>a+t*(b-a);
const ix=(x,y)=>x+y*W, pt=x=>x*T+10, mirror=x=>W-1-x;
const N=W*H, range=(n,f)=>Array.from({length:n},(_,i)=>f(i)), repeat=(n,f)=>{for(let i=0;i<n;i++)f(i)};
let randstate=SEED;
function random(){randstate=(randstate+0x6D2B79F5)>>>0;let x=randstate;x=imul(x^(x>>>15),x|1);x^=x+imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;}
const rnd=(a,b)=>a+(b-a)*random(), ri=(a,b)=>floor(rnd(a,b+1)), pick=a=>a[ri(0,a.length-1)];
function hash(x,y,k=0){
 let v=imul(x,0x397b93d3)^imul(y,0x15731aa9)^imul(k+SEED,0x7feb352d);
 v=imul(v^(v>>>16),0x7feb352d);v=imul(v^(v>>>15),0x846ca68b);
 return ((v^(v>>>16))>>>0)/4294967296;
}
function noise(x,y,k=0){
 const i=floor(x),j=floor(y);let a=x-i,b=y-j;a=a*a*(3-2*a);b=b*b*(3-2*b);
 return lerp(lerp(hash(i,j,k),hash(i+1,j,k),a),lerp(hash(i,j+1,k),hash(i+1,j+1,k),a),b);
}
function mix(c,b,t){
 t=clamp(t);return (round(lerp(c>>16,b>>16,t))<<16)|(round(lerp((c>>8)&255,(b>>8)&255,t))<<8)|round(lerp(c&255,b&255,t));
}
const dark=(c,a)=>mix(c,0x0b1022,a), light=(c,a)=>mix(c,0xfff6ce,a);
const screen=new Uint32Array(PX*PY);
function dot(x,y,c,opacity=1){x=round(x);y=round(y);if(x<0||y<0||x>=PX||y>=PY)return;
 const i=x+y*PX;screen[i]=opacity===1?c:mix(screen[i],c,opacity);}
function rect(x,y,w,h,c,o=1){x=round(x);y=round(y);w=round(w);h=round(h);
 for(let j=max(y,0);j<min(y+h,PY);j++){
  const l=j*PX+max(x,0),r=j*PX+min(x+w,PX);
  if(o===1)screen.fill(c,l,r);else for(let k=l;k<r;k++) screen[k]=mix(screen[k],c,o);
 }}
function line(x,y,u,v,c,w=1,o=1){
 let n=max(1,Math.ceil(max(abs(x-u),abs(y-v)))),off=floor(w/2);
 for(let i=0;i<=n;i++){let a=lerp(x,u,i/n),b=lerp(y,v,i/n);
  if(w===1)dot(a,b,c,o);else rect(a-off,b-off,w,w,c,o);}
}
function ellipse(x,y,r,h,c,o=1){
 if(r<=0||h<=0)return;
 for(let j=Math.ceil(y-h);j<=floor(y+h);j++){
  let span=r*sqrt(max(0,1-((j-y)/h)**2));
  rect(Math.ceil(x-span),j,floor(x+span)-Math.ceil(x-span)+1,1,c,o);
 }}
function poly(points,c,o=1){
 const ys=points.map(p=>p[1]),lo=min(...ys),hi=max(...ys);
 for(let y=Math.ceil(lo);y<hi;y++){
  const crosses=[];
  for(let i=0;i<points.length;i++){
    const [x0,y0]=points[i],[x1,y1]=points[(i+1)%points.length];
    if((y0<=y)!=(y1<=y))crosses.push(x0+(y-y0)*(x1-x0)/(y1-y0));
  }
  crosses.sort((a,b)=>a-b);
  for(let i=0;i<crosses.length;i+=2)rect(Math.ceil(crosses[i]),y,floor(crosses[i+1])-Math.ceil(crosses[i])+1,1,c,o);
 }}
function ring(x,y,r,h,c,width=1,t0=0,t1=TAU,o=1){
 let n=Math.ceil((t1-t0)*max(r,h)*1.4);
 for(let i=0;i<=n;i++){
  let t=lerp(t0,t1,i/n);
  if(width>1)rect(x+cos(t)*r-floor(width/2),y+sin(t)*h-floor(width/2),width,width,c,o);
  else dot(x+cos(t)*r,y+sin(t)*h,c,o);
 }}
function glow(x,y,rad,ht,c,a){
 for(let i=6;i>0;i--)ellipse(x,y,i*rad/6,i*ht/6,c,a*(7-i)/12);
}
function gem(x,y,w,h,c){poly([[x,y-h],[x+w,y],[x,y+h],[x-w,y]],c)}
// Tile grid and simulation tags. Rendering never determines a cell's movement type.
const WATER=0, LAND=1, CRAG=2, BRIDGE=3;
const kind=new Uint8Array(N), land=new Uint8Array(N),stands=new Uint8Array(N);
const start=[[27,55],[149,55]],ports=[[24,73],[152,73]];
const homeOre=[[20,50],[34,49],[34,61],[29,26],[55,25],[32,89],[55,86],[55,51]];
const ore=[...homeOre,...homeOre.map(([x,y])=>[mirror(x),y]),[88,24],[88,47],[88,65],[88,88]];
const spans=[ // centre y, half-width, start and end, stone or wood
 [27,3,63,83,'wood'],[56,4,58,76,'stone'],[85,3,63,83,'wood']
];
const outline=[[9,53],[11,47],[16,41],[13,37],[10,30],[14,23],[20,20],
 [22,15],[30,10],[38,13],[47,9],[54,11],[57,16],[64,18],[69,24],[68,31],
 [63,35],[56,36],[52,40],[55,45],[61,47],[64,52],[64,60],[59,65],[53,67],
 [51,71],[55,75],[63,76],[69,81],[68,89],[62,94],[54,95],[48,102],[41,102],
 [36,100],[29,104],[20,101],[16,95],[19,88],[28,85],[33,80],[33,74],[29,71],
 [17,71],[12,68],[9,61]];
function inside(x,y,points){
 let result=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
   const a=points[i],b=points[j];
   if((a[1]>y)!=(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])result=!result;
 }
 return result;
}
function groundAt(x,y){
 let nx=x+(noise(x*.29,y*.23,2)-.5)*2.58+(noise(x*.79,y*.72,3)-.5)*1.21;
 let ny=y+(noise(x*.22,y*.31,5)-.5)*2.65+(noise(x*.66,y*.71,9)-.5)*1.4;
 if(x>=17&&x<=30&&y>=67&&y<=82)return y<=71;
 if(x>=18&&x<=28&&y>=80&&y<=83)return false;
 let dx=MID-x,dy=y-56,theta=atan2(dy,dx);
 const isle=dx*dx/1.06+dy*dy < (15.75+1.13*cos(6*theta)+.98*(noise(x/3,y/3)-.5))**2;
 const flanks=[27,85].some(c=>((nx-88)/9.25)**2+((ny-c+(c===27?1.35:-1.35))/7.54)**2<1);
 return inside(nx,ny,outline)||isle||flanks;
}
function mirrored(fn){
 for(let y=0;y<H;y++)for(let x=0;x<=MID;x++){
   fn(x,y,x);if(x!==MID)fn(x,y,mirror(x));
 }
}
mirrored((x,y,at)=>{
  let i=ix(at,y);
  if(groundAt(x,y))land[i]=kind[i]=LAND;
  for(const [cy,r,left,right] of spans)if(x>=left&&x<=right&&abs(y-cy)<=r&&!land[i])kind[i]=BRIDGE;
});
const cliffs=[ // x y radius-x radius-y style (1 trees, 2 granite, 3 crystal spires)
 [16,29,3.8,5,2],[22,23,3,3.3,1],[32,16.5,5.4,2.7,1],
 [45,20,4.2,6,2],[52,15,2.5,2,3],[58.8,20,3,2.2,1],[58.7,32.5,3.2,2.7,2],
 [26,38,5.5,3.65,1],[19,41,2.2,2.6,3],[35,34,3.4,3,2],[38,40,2.6,3.3,1],
 [49.1,47,2.7,2.55,3],[13.7,57,2.65,5.7,2],[18.4,65,2.5,2,1],
 [52.3,62,4.4,2.35,1],[38,72,2.5,4,2],[41,78,3,2,3],
 [60,80,3.4,1.9,1],[43.8,91,3.7,4.5,1],[32,98,4.7,2.5,2],
 [23,94,3.1,3.2,1],[49,96,2.6,2.7,3],[58,92,2.7,1.75,2],
 [78.8,48.8,2.3,2.15,2],[80,64.4,2.35,2.6,1],
 [85,43.8,1.4,1.36,3],[84.6,68.1,1.42,1.75,3],
 [82.4,22.4,1.73,1.63,1],[82.3,89.5,1.66,1.62,2]];
const paths=[
 [[15,55],[28,55],[40,56],[60,56],[88,56]],
 [[39,56],[43,51],[44,39],[50,31],[56,28],[66,27],[88,27]],
 [[39,56],[43,62],[45,71],[49,79],[55,84],[64,85],[88,85]],
 [[26,55],[26,47],[32,42],[30,33],[29,26],[36,25],[43,31],[50,31]],
 [[27,57],[25,65],[24,71]],[[45,71],[36,67],[29,68],[25,68]],
 [[47,76],[39,84],[32,89],[27,94]],
 [[88,45],[88,67]]
];
const routeW=[2.15,1.62,1.66,.97,1.15,.91,1.04,1.55];
function distLine(x,y,a,b){
 let u=b[0]-a[0],v=b[1]-a[1],k=clamp(((x-a[0])*u+(y-a[1])*v)/(u*u+v*v));
 return hypot(x-a[0]-k*u,y-a[1]-k*v);
}
const roadField=new Float32Array(N).fill(99);
mirrored((x,y,at)=>{
 const i=ix(at,y);
 let best=99;
 for(let k=0;k<paths.length;k++)for(let j=1;j<paths[k].length;j++)
    best=min(best,distLine(x,y,paths[k][j-1],paths[k][j])-routeW[k]);
 roadField[i]=best;
 if(kind[i]!==LAND||best<1.16||hypot(x-27,y-55)<9.5||ore.some(([u,v])=>max(abs(x-u),abs(y-v))<=3))return;
 for(const [a,b,w,h,t] of cliffs){
  const q=((x-a)/w)**2+((y-b)/h)**2;
  if(q<1.03+(noise(x*.8,y*.8,4)-.5)*.64){kind[i]=CRAG;stands[i]=t;}
 }
});
const coast=new Float32Array(N);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 let i=ix(x,y),k=land[i],d=11*11;
 for(let j=max(y-11,0);j<=min(H-1,y+11);j++)
 for(let a=max(0,x-11);a<=min(W-1,x+11);a++){
   const g=(a-x)**2+(y-j)**2;
   if(g<d&&land[ix(a,j)]!==k)d=g;
 }
 coast[i]=(k?1:-1)*(sqrt(d)-.5);
}
function interp(data,x,y){
 x=clamp(x,0,W-1.00001);y=clamp(y,0,H-1.00001);
 const i=floor(x),j=floor(y),p=ix(i,j),a=x-i,b=y-j;
 return lerp(lerp(data[p],data[p+1],a),lerp(data[p+W],data[p+W+1],a),b);
}
// Validate clearance with a moving 3x3 or 5x5 square, counting the circles
// occupied by a completed mine as impassable. No diagonal corner cutting.
function walk(test,from,to,r=1,blocked=()=>false){
 const free=new Uint8Array(N), dist=new Int32Array(N).fill(-1),q=[];
 for(let x=r;x<W-r;x++)for(let y=r;y<H-r;y++){
   let ok=true;
   for(let a=-r;a<=r&&ok;a++)for(let b=-r;b<=r&&ok;b++)
     ok=test(kind[ix(x+a,y+b)])&&!blocked(x+a,y+b);
   free[ix(x,y)]=ok?1:0;
 }
 const source=ix(...from),dst=ix(...to);if(!free[source])return -1;
 q.push(source);dist[source]=0;
 for(let head=0;head<q.length;head++){
   let i=q[head];if(i===dst)return dist[i];
   for(let j of [i-1,i+1,i-W,i+W]){
     if(free[j]&&dist[j]<0){dist[j]=dist[i]+1;q.push(j);}
   }
 }
 return -1;
}
function requireZone(cx,cy,r,k){
 for(let x=cx-r;x<=cx+r;x++)for(let y=cy-r;y<=cy+r;y++)assert.equal(kind[ix(x,y)],k,'clearance at '+cx+','+cy+' failed '+x+','+y);
}
function audit(){
 const solid=k=>k===LAND||k===BRIDGE, water=k=>k===WATER||k===BRIDGE;
 const pits=(x,y)=>ore.some(([a,b])=>max(abs(a-x),abs(b-y))<=1);
 assert.equal(new Set(ore.map(p=>ix(...p))).size,20);
 mirrored((x,y,at)=>assert.equal(kind[ix(at,y)],kind[ix(x,y)]));
 start.forEach(([x,y])=>{requireZone(x,y,4,LAND);requireZone(x,y+5,2,LAND)});
 ore.forEach(([x,y])=>{requireZone(x,y,2,LAND);assert(walk(solid,start[0],[x,y])>0)});
 for(const [x,y] of ports){
   requireZone(x,y,1,WATER);requireZone(x,y+5,3,WATER);
   assert.equal(kind[ix(x,y-2)],LAND);
   assert(walk(solid,start[0],[x,y-2],0,pits)>0);
 }
 const routeLengths=spans.map(([cy])=>walk(solid,...start,1,(x,y)=>pits(x,y)||(abs(x-MID)<=1&&abs(y-cy)>6)));
 const launches=ports.map(([x,y])=>[x,y+5]);
 const sea=[walk(water,...ports,1),walk(k=>k===WATER,...ports,1),walk(water,[88,7],[88,105],1),
   walk(k=>k===WATER,...launches,2)];
 console.log('Land distances with mines occupied:',routeLengths,'Ship routes including open perimeter:',sea);
 assert([...routeLengths,...sea].every(n=>n>0));
}
audit();
// Paint the whole island before cutting 20 px terrain tiles. Coastlines are
// interpolated from their navigation grid and locked to the same tile centres.
const grass=[
 [0x48603e,0x586e40,0x657b46,0x73894a,0x80934b,0x8f9e54,0xa1aa5e],
 [0x2a4456,0x324e5d,0x395963,0x406568,0x47716f,0x507e75,0x5a907e],
 [0x414d4a,0x495953,0x52645a,0x5a7160,0x647b62,0x718562,0x7e936d]
];
const road=[
 [0x87683c,0x997548,0xaf8c53,0xba985b,0xc1a264,0xcba86a,0xd0b579],
 [0x535068,0x605a70,0x6f6681,0x7c748e,0x887e99,0x8e89a7,0x9d93ac],
 [0x5a5c5b,0x696b63,0x787a6e,0x858773,0x93927b,0x9f9986,0xafa98e]
];
const strand=[
 [0x82613f,0xaa8254,0xd4a766,0xf1ce8c,0xffe6ab],
 [0x49405b,0x645e78,0x96849a,0xb7acb1,0xe4dbcf],
 [0x574e48,0x817565,0xc0ac89,0xddc699,0xf6ddb2]
];
const seaColors=[0x0b2443,0x0d2b4d,0x103254,0x103959,0x114361,0x144f6c,0x145e79,0x176f87,0x1e8292,0x27959b,0x42afaa,0x67c6b2];
const habitat=x=>abs(x-MID)<17.8?2:x<MID?0:1;
function terrain(){
 for(let y=0;y<PY;y++)for(let x=0;x<PX;x++){
   const tx=(x-10)/T,ty=(y-10)/T, n=interp(coast,tx,ty);
   const sand=hash(x>>1,y>>1,11)-.5;
   const colorZone=habitat(tx+.31*sin(ty*.79));
   let c;
   if(n< -4.25){
     // Broad depth contours with fine wind ripples.
     const swell=noise(x/165,y/195,17)*1.9+noise(x/75,y/55,29)*.65;
     let tint=clamp(floor(.16+(n+10.5)*.62+swell+(noise(x/34,y/9,80)-.5)*.45),0,6);
     c=seaColors[tint];
   }else{
     const broken=(noise(x/16,y/16,2)-.5)*.38+(noise(x/6,y/7,7)-.5)*.22+sand*.124;
     let d=n+broken;
     if(d<.02){
       let w=noise(x/37,y/15,77)*.73+noise(x/18,y/5.2,67)*.27;
       let index=clamp(floor(11.5+d*1.42+(w-.5)*2.7+sand*.66),3,11);
       c=seaColors[index];
       if(d>-.155)c=w>.28?0xd2f6d9:0x8cdbcb;
       else if(d>-.48)c=0x65c9bd;
       if(abs(d+.67-.2*w)<.056&&w>.39)c=0x80ddcc;
       if(abs(d+1.16-.21*w)<.055&&w>.57)c=0x5dbdb6;
       if(abs(d+1.98)<.06&&w>.71)c=0x4bb4b5;
     }else{
       const A=grass[colorZone],R=road[colorZone],S=strand[colorZone];
       let rnd1=noise(x/73,y/77,13),rnd2=noise(x/31,y/28,39),rnd3=noise(x/9,y/10,24);
       let m=.56*rnd1+.26*rnd2+.18*rnd3+.089*sand,shine=clamp(floor(m*8.75-1),0,6);
       const edge=1.1+.8*rnd1+.32*rnd2;
       const tr=interp(roadField,tx,ty)+broken*1.6+(rnd2-.5)*.67;
       c=A[shine];
       if(tr<.3){
         let v=R[clamp(round(shine*.65+1.45+sand*1.15),0,6)];
         if(tr<-.71&&rnd3>.39)v=light(v,.05);
         if(tr>.03)c=mix(c,v,.31);else if(tr>-.29)c=mix(c,v,.63);else c=v;
       }
       if(d<edge){
         let v=d/edge;
         if(v<.15)c=S[4];else if(v<.76)c=S[clamp(floor(2.73+1.14*sand+.54*rnd3),2,3)];
         else if(v<.91)c=S[2];else c=S[1];
       }else if(d-edge<.11)c=dark(c,.2);
       else if(d-edge<.24)c=light(c,.11);
       if(hash(x,y,21)<.033)c=sand>0?light(c,.12):dark(c,.11);
     }
   }
   screen[x+y*PX]=c;
 }
}
terrain();
function place(x,y){return ix(clamp(floor(x/T),0,W-1),clamp(floor(y/T),0,H-1))}
const shade=0x091634;
function pebble(x,y,w,h,c){
 ellipse(x+1,y+1,w+1,h+1,shade,.4);ellipse(x,y,w,h,c);line(x-w*.45,y-h*.65,x+w*.32,y-h*.65,light(c,.45));
}
// Horizontal glints, whitecaps, shoals and kelp.
repeat(6900,()=>{
 const x=ri(1,PX-2),y=ri(1,PY-2),k=place(x,y);
 if(coast[k]>=-.86)return;
 let l=ri(4,23),a=rnd(.14,.44),wave=coast[k]<-4?0x569dc8:0x9feadd;
 if(random()<.25){rect(x,y,l,1,wave,a);rect(x+l*.66,y-2,l*.57,1,wave,a*.83);rect(x-4,y+3,l*.28,1,wave,a*.65);}
 else rect(x,y,l*.45,1,wave,a*.58);
});
repeat(340,()=>{
 const x=ri(14,PX-15),y=ri(14,PY-15),d=coast[place(x,y)];
 if(d>=-1.5||d< -5.8)return;
 repeat(ri(5,15),()=>{
  let u=ri(x-15,x+15),v=ri(y-9,y+10);
  ellipse(u,v,ri(3,8),ri(2,6),pick([0x05465a,0x186381,0x0b314c]),.28);
  line(u-3,v,u-1,v-7,0x49a69b,2,.3);
 });
});
repeat(116,()=>{
 const x=ri(60,PX-60),y=ri(30,PY-30);
 if(coast[place(x,y)]>-4)return;
 let f=pick([1,-1]);
 repeat(ri(3,7),()=>{
   let u=ri(x-28,x+28),v=ri(y-16,y+16);
   ellipse(u,v,5,2,0x061935,.42);
   poly([[u-3*f,v],[u-8*f,v-3],[u-8*f,v+3]],0x071734,.47);
   line(u-2,v-1,u+2,v-1,0x4c92bc,1,.43);
 });
});
for(let y=2;y<PY-2;y+=3)for(let x=2;x<PX-2;x+=3){
 const k=place(x,y);if(!land[k])continue;
 const u=x+ri(-1,1),v=y+ri(-1,1),d=coast[k],tr=roadField[k],z=habitat(x/T);
 const c=screen[u+v*PX],r=random();
 if(d<1.4){
   if(r<.014)pebble(x,y,ri(1,4),ri(1,2),strand[z][1]);
   else if(r<.1)rect(u,v,ri(1,3),1,dark(c,.24));
 }else if(tr<.14){
   if(r<.042){
     let w=ri(2,6),h=ri(1,3);
     rect(u,v+1,w,h,dark(c,.19));rect(u,v,w,h,light(c,.09));
   }
 }else if(r<.121){
   let t=dark(c,.24);
   line(u-2,v-2,u,v+1,t);line(u,v,u+1,v-ri(2,4),t);line(u+1,v+1,u+3,v-1,t);
   if(r<.055)rect(u+2,v-2,2,1,light(c,.3));
   if(r<.007){
     const f=pick(z===1?[0xb396de,0x78e8cf,0x96c1ff]:[0xffc333,0xfff0aa,0xff8a39]);
     repeat(ri(2,6),()=>{let p=u+ri(-6,6),q=v+ri(-5,4);rect(p,q,2,3,dark(f,.5));rect(p,q,2,2,f)});
   }
 }
}
// Worn, broken pavers along the busiest roads.
for(let y=1;y<PY;y+=8)for(let x=(y%16)*.75;x<PX;x+=15){
 const u=x+ri(-2,2),v=y+ri(-1,1),d=interp(roadField,(u-10)/20,(v-10)/20);
 if(d>-.12||coast[place(u,v)]<1.0||random()>.29-d*.21)continue;
 const w=ri(8,14),h=ri(4,7),c=mix(screen[place(u,v)%W*20+10+(floor(v/T)*20+10)*PX],0xaea38d,.26);
 const points=[[u-w/2+2,v-h/2],[u+w/2-2,v-h/2],[u+w/2,v-h/2+1],[u+w/2-1,v+h/2],[u-w/2,v+h/2],[u-w/2,v-h/2+2]];
 poly(points.map(([a,b])=>[a,b+1]),dark(c,.27));poly(points,c);
 line(u-w/2+2,v-h/2,u+w/2-2,v-h/2,light(c,.18));
}
const stoneColors=[[0x312933,0x53404a,0x745651,0x906e5a,0xad8663,0xd4a46e,0xf6cc87],[0x141932,0x2a284c,0x43385e,0x594d7b,0x73669b,0x9388ba,0xb6b0d3],[0x172738,0x334052,0x515862,0x6b7378,0x8b938f,0xbabca4,0xeae2bf]];
const radiant=[[0xfc7122,0xffb32e,0xffdc70,0xfff0b9],[0x17afb0,0x3dedd6,0x96ffdf,0xecfff9],[0x32c29a,0x74f8a0,0xc6fb77,0xf2ffd2]];
function crag(x,y,r,h,z){
 const p=stoneColors[z],w=rnd(.45,.77)*r,top=y-h,bx=x+rnd(-.31,.27)*r;
 ellipse(x+2,y,r*1.24,r*.56,shade,.44);
 let s=[[x-r,y-r*.42],[bx-w,top+h*.2],[bx-r*.22,top],[bx+w*.86,top+h*.13],[x+r,y-r*.52],[x+r*.65,y+r*.26],[x-r*.13,y+r*.4],[x-r*.84,y+r*.16]];
 poly(s,p[0]);
 const q=[bx-r*.26,top+h*.288],u=[bx+r*.4,top+h*.35],e=[x-r*.4,y+r*.28];
 poly([s[0],s[1],q,e,s[7]],p[3]);poly([s[4],s[3],u,s[5]],p[1]);
 poly([s[6],q,u,s[5]],p[2]);poly([s[6],q,e],p[4]);
 poly([s[1],s[2],s[3],u,q],p[5]);
 poly([s[1],s[2],[bx+w*.51,top+h*.116],q],p[6]);
 poly([s[0],[x-r*.42,y-r*.05],[bx-w*.4,top+h*.36],s[7]],p[2]);
 line(...s[1],...q,p[6],2);
 line(...u,...s[3],p[4],2);
 if(h>19){
   poly([[bx,top+h*.29],[x+.11*r,y-r*.16],[x+.17*r,y+.33*r],[x+r*.27,y-r*.27]],p[1]);
   repeat(ri(2,5),()=>{let a=ri(-r*.59,r*.52);rect(x+a,y+ri(-3,2),ri(3,8),ri(1,3),p[1])});
 }
}
function crystal(x,y,h,r,z){
 let s=stoneColors[z],p=radiant[z],off=rnd(-.61,.61)*r;
 let a=[x+off,y-h],b=[x+r,y-.63*h],d=[x-r,y-.64*h],m=[x+r*.24+off*.49,y-.72*h],l=[x-r*.74,y],v=[x+r*.76,y-h*.09],c=[x+r*.13,y+.18*r];
 ellipse(x,y,r+3,r*.64,s[0],.85);poly([a,b,v,c,l,d],s[1]);
 poly([a,b,m],p[1]);poly([m,b,v,c],p[0]);poly([a,m,d],p[3]);poly([d,m,c,l],p[1]);
 poly([d,m,[x-r*.533,y-.25*h]],p[2]);
 line(...m,...c,p[2],2);line(...a,...d,p[3]);line(...a,...b,p[2]);
 rect(x+off-1,y-h-4,2,9,p[3]);rect(x+off-4,y-h-1,8,2,p[3]);
}
const leaf=[
 [[0x212937,0x4c2930,0x80342d,0xae4627,0xd46927,0xef982e,0xffc44b],
 [0x2b2730,0x562c29,0x934125,0xbe5e1e,0xe69722,0xf3bd38,0xffdc70],
 [0x162930,0x243922,0x364d22,0x46672d,0x719339,0x93ac41,0xc7ca61]],
 [[0x121628,0x211d40,0x392359,0x51337c,0x7446a5,0x9c6aca,0xc891f1],
 [0x09182a,0x0e2339,0x15394d,0x195661,0x157579,0x229992,0x60cbaf],
 [0x101b31,0x192b45,0x25415f,0x2c5782,0x3c78a5,0x61a5ba,0x9bc3dc]],
 [[0x142633,0x1e3a38,0x245343,0x376b51,0x468866,0x65a675,0x9cc673]]
];
function leafClump(x,y,r,p,k){
 ellipse(x,y+r*.22,r,r*.67,p[k]);
 ellipse(x-1,y-r*.07,r*.88,r*.58,p[k+1]);
 repeat(10,()=>{let a=rnd(0,TAU),w=r*rnd(.15,.39);ellipse(x+cos(a)*r*.76,y+sin(a)*r*.42,w,w*.73,p[k+(sin(a)<0?2:0)])});
 ellipse(x-r*.16,y-r*.28,r*.68,r*.38,p[k+2]);
 repeat(ri(6,13),()=>{let a=rnd(0,TAU),u=x+rnd(.12,.72)*r*cos(a),v=y+r*.38*sin(a)-r*.15;
 rect(u,v,ri(2,4),ri(1,3),p[clamp(k+(v<y-.2*r?3:1),0,6)])});
}
function tree(x,y,r,z){
 let p=pick(leaf[z]),h=r*rnd(1.2,1.82);
 ellipse(x+3,y+1,r*.97,r*.44,shade,.44);
 rect(x-4,y-h,9,h+1,p[0]);rect(x-2,y-h,3,h,0x7d5940);
 for(let i of [-1,1])line(x,y-2,x+i*6,y+1,p[0],3);
 if(z===1&&random()<.62){
   for(let j=0;j<4;j++){
     let u=r*(1.-j*.134),v=y-j*r*.51-r*.4;
     poly([[x-u,v],[x-u*.22,v+.2*u],[x,v+.35*u],[x+u*.4,v+.14*u],[x+u,v],[x,v-u*1.52]],p[0]);
     poly([[x-u,v-3],[x-u*.3,v-1],[x+u*.1,v-3],[x+u*.3,v],[x+u,v-3],[x,v-u*1.65]],p[2+j%2]);
     poly([[x-.89*u,v-3],[x,v-u*1.65],[x-.1*u,v-.4*u],[x-.47*u,v-.27*u]],p[4]);
     line(x-u*.63,v-u*.45,x-u*.17,v-1.24*u,p[5],2);
     for(let k=0;k<6;k++)rect(x+rnd(-.57,.47)*u,v-rnd(.2,.57)*u,ri(2,4),2,p[ri(3,5)]);
   }
 }else{
   let ty=y-h*.87;
   ellipse(x,ty,r*1.12,r*.76,p[0]);
   for(let t=0;t<7;t++){let a=t*TAU/7;leafClump(x+r*.61*cos(a),ty+.5*r*sin(a),r*rnd(.39,.62),p,sin(a)<0?2:1);}
   leafClump(x-.22*r,ty-r*.3,r*.77,p,3);
 }
}
const extras=[];
function feature(x,y,f){extras.push({x,y,f})}
for(let i=0;i<N;i++){
 const x=i%W,y=floor(i/W),u=pt(x),v=pt(y),z=habitat(x),k=stands[i];
 if(!k)continue;
 ellipse(u,v,22,18,shade,.32);
 ellipse(u-2,v-3,18,15,k===1?leaf[z][0][0]:stoneColors[z][1],.84);
 let a=u+ri(-7,7),b=v+ri(-7,7);
 if(k===1)feature(a,b,()=>tree(a,b,ri(14,23),z));
 else if(k===2){
   let ht=ri(19,50);feature(a,b,()=>crag(a,b,ri(14,26),ht,z));
   if(random()<.16)feature(a+5,b+6,()=>tree(a+5,b+6,ri(8,13),z));
 }else{
   feature(a,b,()=>crag(a,b,ri(13,21),ri(15,29),z));
   if(random()<.65)feature(a+3,b+4,()=>crystal(a+3,b+4,ri(23,53),ri(5,12),z));
 }
 repeat(4,()=>{let xx=a+ri(-19,19),yy=b+ri(-13,14);
   feature(xx,yy,()=>{if(random()>.45)crag(xx,yy,ri(4,9),ri(5,12),z);
     else leafClump(xx,yy,ri(3,8),pick(leaf[z]),2);});});
}
extras.sort((a,b)=>a.y-b.y).forEach(v=>v.f());
// Lossless RGB/RGBA PNG encoder for the atlas and the in-game minimap.
const table=range(256,i=>{let s=i;repeat(8,()=>s=(s>>>1)^((s&1)?0xedb88320:0));return s>>>0;});
function crc32(bytes){let c=0xffffffff;for(const v of bytes)c=(c>>>8)^table[(c^v)&255];return (c^0xffffffff)>>>0;}
function be(n){let b=Buffer.alloc(4);b.writeUInt32BE(n);return b;}
function chunk(tag,bytes){const d=Buffer.concat([Buffer.from(tag),bytes]);return Buffer.concat([be(bytes.length),d,be(crc32(d))]);}
function png(w,h,read,alpha=false){
 const d=alpha?4:3,r=w*d+1,raw=Buffer.alloc(r*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   let c=read(x,y),i=y*r+x*d+1;
   raw[i]=(c>>>16)&255;raw[i+1]=(c>>>8)&255;raw[i+2]=c&255;
   if(alpha)raw[i+3]=c===0?0:255;
 }
 let header=Buffer.concat([be(w),be(h),Buffer.from([8,alpha?6:2,0,0,0])]);
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
   chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
function image(scale){
 const size=scale*scale;
 return png(PX/scale,PY/scale,(x,y)=>{
   let r=0,g=0,b=0;
   for(let j=0;j<scale;j++)for(let i=0;i<scale;i++){
    let c=screen[(y*scale+j)*PX+x*scale+i];r+=c>>16;g+=(c>>8)&255;b+=c&255;
   }
   return (round(r/size)<<16)|(round(g/size)<<8)|round(b/size);
 });
}
// Stonework and brass. The bridge decks are also labelled water-bridge in TMX.
const iron=0x192439,brass=0xa57439,sun=0xffca61,ivory=0xffefba,ice=0x9afffb;
function flag(x,y,z,flip){
 let s=flip?-1:1;
 const fabric=z===0?0xb53b27:0x7942ba,trim=z===0?sun:ice;
 ellipse(x+4,y,12,5,shade,.42);rect(x-5,y-9,11,11,iron);rect(x-3,y-10,7,9,brass);
 line(x,y-11,x,y-69,iron,5);line(x-1,y-11,x-1,y-69,sun,1);
 let f=[[x,y-64],[x+s*21,y-60],[x+s*37,y-64],[x+s*31,y-50],[x+s*37,y-38],[x+s*18,y-34],[x,y-39]];
 poly(f.map(([u,v])=>[u+1,v+2]),iron);poly(f,trim);
 poly([[x+s*2,y-62],[x+s*20,y-58],[x+s*34,y-61],[x+s*28,y-50],[x+s*34,y-40],[x+s*18,y-36],[x+s*2,y-41]],fabric);
 poly([[x+s*21,y-58],[x+s*34,y-61],[x+s*28,y-50],[x+s*34,y-40],[x+s*19,y-36]],dark(fabric,.34));
 gem(x+s*13,y-49,5,8,trim);gem(x+s*13,y-49,2,4,fabric);
 gem(x,y-69,4,7,brass);gem(x-1,y-70,3,6,trim);
}
function pillar(x,y,z,big){
 let s=big?1.36:1;
 const [low,mid,bright,hot]=radiant[z];
 ellipse(x+4,y+4,16*s,7*s,shade,.49);
 for(const [dy,w,h,c]of [[0,28,8,iron],[-5,24,6,0x6d646b],[-9,20,20,0x293345],[-9,11,21,0x505a6c],[-11,6,17,0x39435b],[-10,22,3,brass],[-26,26,7,iron],[-30,26,3,brass],[-32,27,2,0xf8cb72]]){
   rect(x-w*s/2,y+(dy-h)*s,w*s,h*s,c);
 }
 ellipse(x,y-35*s,11*s,4*s,0x332539);
 gem(x,y-19*s,3*s,6*s,bright);
 glow(x,y-41*s,24*s,21*s,mid,.36);
 poly([[x-7*s,y-36*s],[x-12*s,y-47*s],[x-6*s,y-43*s],[x-3*s,y-56*s],[x,y-50*s],[x+6*s,y-62*s],[x+7*s,y-45*s],[x+11*s,y-48*s],[x+7*s,y-36*s],[x,y-33*s]],low);
 gem(x,y-42*s,7*s,12*s,mid);gem(x,y-39*s,4*s,8*s,hot);
 for(let i=0;i<5;i++)rect(x+ri(-11,11),y-ri(50,67)*s,2,2,bright);
}
function block(x,y,w,h,p){
 rect(x,y,w,h,iron);rect(x+1,y+1,w-2,h-2,p);rect(x+1,y+1,w-2,2,light(p,.31));rect(x+1,y+2,2,h-4,light(p,.12));
 rect(x+w-3,y+1,2,h-2,dark(p,.25));rect(x+2,y+h-3,w-3,2,dark(p,.31));
 if(random()<.5)rect(x+ri(2,w-6),y+ri(3,h-6),ri(2,4),2,dark(p,.15));
}
function bridge(left,right,y,h,z,wood){
 let a=left*T,b=(right+1)*T,w=b-a,ny=(y-h)*T,sy=(y+h+1)*T,cy=pt(y);
 for(let i=0;i<3;i++)rect(a+15,ny+3,w-30,sy-ny+14+i*8,shade,.2);
 const pal=wood?[0x81503c,0x905e42,0xa06b4b,0x95603f,0x9c6743]:[0x62687a,0x6a7581,0x77818a,0x73798a,0x65697d];
 const metal=z===0?0xf5b24b:0x44d1bf,edge=z===0?0x8e4527:0x27707f;
 // Drop shadow, arch faces and bridge feet along the water.
 rect(a,ny,w,sy-ny+13,iron);
 for(let xx=a;xx<b;xx+=24)rect(xx+1,sy,22,10,pick([0x303449,0x414259,0x525165]));
 for(let xx=a+36;xx<b-19;xx+=76){
    ellipse(xx+6,sy+16,21,7,0x0c2845,.55);
    block(xx-10,sy+1,20,20,0x494656);rect(xx-12,sy+13,24,5,iron);
    line(xx-13,sy+19,xx+12,sy+19,0x90dbce);
 }
 if(wood){
   rect(a,ny,w,sy-ny,0x392636);
   for(let i=0;i<w;i+=10){
     for(let j=0;j<3;j++){
       const xx=a+i,yy=ny+2+j*46;
       let col=pick(pal);
       rect(xx+1,yy,9,45,col);rect(xx+1,yy,2,43,light(col,.24));
       rect(xx+ri(3,7),yy+ri(2,16),1,ri(10,22),dark(col,.32));
       rect(xx+4,yy+3,2,2,0x492d32);rect(xx+4,yy+41,2,2,0x492d32);
     }
   }
   for(let xx=a+19;xx<b-3;xx+=80){
      rect(xx-2,ny+6,6,sy-ny-12,0x4c362f);rect(xx-2,ny+6,2,sy-ny-12,0xc48346);
   }
 }else{
   rect(a,ny,w,sy-ny,0x353b4c);
   for(let j=0;j<10;j++){
     let xx=a,yy=ny+j*18;
     while(xx<b){
       let width=min(b-xx,(xx===a&&j%2)?16:32);
       let col=pick(pal);
       rect(xx+1,yy+1,width-1,17,col);rect(xx+1,yy+1,width-1,2,light(col,.19));
       rect(xx+1,yy+3,1,14,light(col,.15));rect(xx+1,yy+16,width-1,2,dark(col,.24));
       repeat(ri(1,6),()=>rect(xx+ri(2,width-6),yy+ri(4,14),ri(1,6),ri(1,2),dark(col,.14)));
       xx+=width;
     }
   }
   for(let yy of [ny+30,sy-35]){
      rect(a,yy-3,w,12,iron);rect(a,yy,w,6,edge);rect(a,yy+2,w,1,metal);
      for(let xx=a+12;xx<b;xx+=22){gem(xx,yy+3,7,6,metal);gem(xx,yy+3,4,3,iron);}
   }
   for(let xx of [a+18,b-18]){
     line(xx,ny,xx,sy,iron,6);line(xx,ny,xx,sy,brass,2);
   }
   let u=(a+b)/2;
   gem(u,cy,54,46,iron);gem(u,cy,49,41,metal);gem(u,cy,44,36,edge);gem(u,cy,40,32,iron);
   gem(u,cy,17,22,metal);gem(u,cy,10,15,edge);gem(u,cy,4,9,ivory);
 }
 for(let yy of [ny,sy-6]){
   rect(a,yy-2,w,10,iron);rect(a,yy,w,4,brass);rect(a,yy-1,w,2,sun);
   for(let xx=a+20;xx<b-10;xx+=40){
     block(xx-6,yy-6,12,13,0x646174);rect(xx-3,yy-4,6,5,metal);
   }
   for(let xx of [a+8,b-8])pillar(xx,yy+8,z,!wood);
 }
}
for(let [y,r,l,k,style]of spans){
 bridge(l,k,y,r,0,style==='wood');bridge(mirror(k),mirror(l),y,r,1,style==='wood');
}
// Concentric masonry rings are laid as individual voussoirs.
function stoneRing(cx,cy,r1,r2,n,pal,squash=1,offset=0){
 for(let j=0;j<n;j++){
   let a=TAU*(j+offset)/n,b=a+TAU/n;
   let V=(d,t)=>[cx+cos(t)*d,cy+sin(t)*d*squash];
   let pts=[V(r1,a),V(r2,a),V(r2,b),V(r1,b)];
   const p=pick(pal);
   poly(pts,p);
   line(...pts[0],...pts[1],dark(p,.56),2);
   line(...pts[2],...pts[3],light(p,.21),1);
   line(...pts[1],...pts[2],light(p,.37));
   line(...pts[0],...pts[3],dark(p,.37));
 }
}
function sundial(x,y){
 const stone=[0x485565,0x525e70,0x687078,0x505569,0x5e6367];
 ellipse(x,y+6,135,129,0x182337,.52);
 ellipse(x,y,129,127,0x172335);
 stoneRing(x,y,109,127,36,stone);
 stoneRing(x,y,85,105,28,stone,.99,.5);
 for(let sign of [-1,1]){
    const gold=sign<0;
    const col=gold?0xe9ae52:0x6ddbcf;
    const a=gold?PI/2:PI*1.5;
    for(let rad of [78,83,107,125])ring(x,y,rad,rad,col,2,a,a+PI);
    for(let k=0;k<12;k++){
       const t=a+PI*(k+.5)/12,at=(r,u)=>[x+r*cos(t+u),y+r*sin(t+u)];
       poly([at(109,0),at(116,.052),at(123,0),at(116,-.052)],0x22253b);
       line(...at(114,0),...at(120,0),col,2);
       if(k%2===1){
         poly([at(80,0),at(90,-.07),at(102,0),at(90,.07)],0x192139);
         gem(...at(92,0),3,5,col);
       }
    }
 }
 for(let a=0;a<16;a++){
    let t=TAU*a/16,l=a%4===0?143:a%2===0?101:69;
    let u=(r,dt=0)=>[x+r*cos(t+dt),y+r*sin(t+dt)],A=cos(t)<-.01?0xf7c157:0x6ee7d5;
    poly([u(43,-.21),u(l+3),u(43,.21),u(38)],iron);
    poly([u(47,-.135),u(l),u(47,.135)],A);
    poly([u(47,0),u(l),u(47,.135)],dark(A,.47));
 }
 ellipse(x,y,60,60,iron);ellipse(x,y,54,54,0x142c44);
 for(let j=0;j<16;j++){
   let a=j*TAU/16;
   if(cos(a)>.12)continue;
   let u=(r,dt=0)=>[x+r*cos(a+dt)-5,y+r*sin(a+dt)];
   poly([u(28,-.16),u(j%2?44:49),u(28,.16)],0xffc044);
   poly([u(28,0),u(j%2?44:49),u(28,.16)],0xd97225);
 }
 ellipse(x-6,y,30,30,0xd16a29);ellipse(x-6,y,26,26,0xffc13d);ellipse(x-7,y-2,21,21,0xffe78b);
 ellipse(x+10,y-1,35,39,0x3c8eae);ellipse(x+10,y-3,34,36,0x7ef4ee);
 ellipse(x+21,y-10,32,33,0x142c44);
 gem(x+22,y-5,9,18,ice);gem(x+21,y-5,17,5,ice);gem(x+21,y-5,4,10,ivory);
 for(let [dx,dy] of [[23,13],[6,-13],[19,-27],[39,3]])gem(x+dx,y+dy,2,4,0xf3fffb);
 ring(x,y,54,54,0x7ef4eb,2,-PI/2,PI/2);ring(x,y,54,54,sun,2,PI/2,PI*1.5);
 for(let s of [-1,1])for(let v of [-1,1])pillar(x+107*s,y+103*v,s===-1?0:1,true);
}
sundial(pt(88),pt(56));
function basePad(x,y,z){
 let p=radiant[z];
 ellipse(x,y+6,108,92,0x091820,.38);
 ellipse(x,y,103,87,iron);
 const blocks=z?[0x4a596d,0x496170,0x69617e,0x626781]:[0x948578,0xa59070,0x938368,0x847058];
 stoneRing(x,y,76,102,32,blocks,.85,.5);stoneRing(x,y,57,74,23,blocks,.85,0);
 ellipse(x,y,56,47,0x414651);
 for(let r of [49,74,96])ring(x,y,r,r*.85,p[1],2);
 for(let j=0;j<16;j++){
   let a=TAU*j/16;
   const xx=x+86*cos(a),yy=y+73*sin(a);
   gem(xx,yy,5,7,iron);gem(xx,yy,3,5,p[2]);
 }
 for(let s of [-1,1])flag(x+96*s,y-35,z,s===-1);
}
for(let i=0;i<2;i++){
 let [x,y]=start[i];basePad(pt(x),pt(y),i);
 // Flanking dock markings frame an open launch site. The 3x3 berth stays clear.
 const [a,b]=ports[i],u=pt(a),v=pt(b)-30;
 for(let sign of [-1,1]){
   const X=u+sign*86;
   rect(X-14,v-17,28,75,iron,.7);
   for(let j=0;j<8;j++)block(X-14,v-20+j*9,28,9,pick([0x8d6545,0xa0785c,0xb98b5a]));
   for(let k of [-1,1])for(let l of [0,48]){
     ellipse(X+11*k,v+l,5,5,iron);ellipse(X+11*k,v+l-4,4,4,brass);
     ellipse(X+11*k,v+l-5,3,2,sun);
   }
   flag(X,v-12,i,sign>0);
 }
 for(let k of [27,85])flag(pt(i?110:66),pt(k)-76,i,!i);
}
// Ore rings are terrain art. Only the exact centre tile of each ring is
// given res_pool, on the Items layer. Everything else stays buildable.
function pool(cx,cy){
 ellipse(cx+1,cy+4,31,28,0x071629,.41);
 ellipse(cx,cy,29,26,0x17202b);
 stoneRing(cx,cy,20,28,12,[0x626557,0x757762,0x979273],.89,.5);
 ellipse(cx,cy,20,18,0x1e4136);ellipse(cx,cy,17,15,0x102821);
 for(let i=0;i<4;i++){
   let a=TAU*i/4,xx=cx+24*cos(a),yy=cy+21*sin(a);
   gem(xx,yy,6,7,0x1b2f2d);gem(xx,yy,4,5,0xbbff71);gem(xx,yy,2,3,ivory);
 }
 for(let s of [-1,1]){
   let x=cx+s*10;
   poly([[x-4,cy+6],[x-6,cy-4],[x+4*s,cy-12],[x+4,cy+5]],0x4fcd77);
   line(x,cy+6,x+4*s,cy-12,0xc6ff69,2);
 }
 glow(cx,cy,33,30,0x6dee51,.25);
}
for(let [x,y]of ore)pool(pt(x),pt(y));
function poolCore(x,y){
 ellipse(x,y,10,10,0x224d2c);gem(x,y,9,10,0x57da49);gem(x,y-1,6,9,0xcdff5a);
 poly([[x,y-10],[x+6,y-1],[x,y+7]],0x95e52e);gem(x-1,y-3,3,5,0xf8ffbf);
}
// Pixel motifs on the sea floor. These are submerged, decorative and passable.
function shoal(x,y,side){
 const fin=side<0?0x112b47:0x10263d;
 for(let a of [-1,1]){
   poly([[x-8*side,y],[x+6*side,y+23*a],[x+3*side,y+27*a],[x+26*side,y+17*a],[x+37*side,y]],fin,.78);
   poly([[x-25*side,y],[x-52*side,y+16*a],[x-45*side,y+4*a],[x-51*side,y]],fin,.7);
 }
 ellipse(x,y,39,9,fin,.73);ellipse(x+20*side,y,23,12,fin,.68);
 ring(x+20*side,y,28,15,0x307293,1,0,TAU,.45);
 for(let s of [-1,1])line(x-27*side,y+6*s,x+13*side,y+11*s,0x2b7290,1,.46);
}
for(let [a,b,s]of [[71,13,1],[103,71,-1],[86,103,1],[42,106,-1],[137,6,1],[80,37,-1]])shoal(pt(a),pt(b),s);
// The script packs identical pixels with the same game properties into one GID.
const defs=[{water:'true'}, {}, {'block-land':'true'}, {'water-bridge':'true'}, {res_pool:'true'}, {unit:'commandCenter',team:'0'}, {unit:'commandCenter',team:'1'}];
const chunks=[], lookup=new Map(), groundGids=new Uint32Array(N),itemGids=new Uint32Array(N),unitGids=new Uint32Array(N);
function cut(bx,by){
 let pix=new Uint32Array(400);
 for(let i=0;i<20;i++){
   let k=(by*20+i)*PX+bx*20;
   pix.set(screen.subarray(k,k+20),20*i);
 }
 return pix;
}
// Reuse low-contrast patches of grass and sea using a 4x4 colour signature.
// Unique coasts, obstacles, sigils, bridges and building sites stay lossless.
const dictionary=new Map();
function reuse(i,pix){
 const marine=kind[i]===WATER;
 if((marine&&coast[i]>-1.45)||(!marine&&(kind[i]!==LAND||coast[i]<2.65||roadField[i]<.65)))return pix;
 const x=i%W,y=floor(i/W);
 if(ore.concat(start,ports).some(([u,v])=>abs(x-u)<6&&abs(y-v)<6)||abs(x-MID)<10&&abs(y-56)<10)return pix;
 let means=[],sample=0,sqsum=0;
 for(let py=0;py<20;py+=5)for(let px=0;px<20;px+=5){
    let value=0;
    for(let j=0;j<5;j++)for(let n=0;n<5;n++){
       const c=pix[(py+j)*20+px+n];
       let lum=(3*(c>>16)+6*((c>>8)&255)+(c&255))*.1;
       value+=lum;sample+=lum;sqsum+=lum*lum;
    }
    means.push(value*.04);
 }
 const avg=sample/400,complexity=sqrt(max(0,sqsum/400-avg**2));
 const deep=marine&&coast[i]<-4.5;
 if(complexity>(marine?13:10))return pix;
 const code=(marine?'w':('g'+habitat(x)))+floor(avg/(deep?4:6));
 if(!dictionary.has(code))dictionary.set(code,[]);
 let best=deep?26:marine?29:42,result;
 for(let j of [-1,0,1]){
   let list=dictionary.get((marine?'w':('g'+habitat(x)))+(floor(avg/(deep?4:6))+j))||[];
   for(const [vec,v]of list){
     let dist=0;
     for(let k=0;k<16;k++)dist+=(means[k]-vec[k])**2;
     if(dist/16<best){best=dist/16;result=v;}
   }
 }
 let list=dictionary.get(code);
 if(!result||(list.length<(marine?5:12)&&hash(i,y,39)>.52)){
    list.push([means,pix]);return pix;
 }
 return result;
}
function put(type,data){
 let id=crc32(Buffer.from(data.buffer))*10+type,existing=lookup.get(id);
 if(existing!==undefined&&chunks[existing-1].pix.every((t,k)=>t===data[k]))return existing;
 let num=chunks.push({type,pix:data});
 lookup.set(id,num);return num;
}
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const i=ix(x,y);const data=reuse(i,cut(x,y));groundGids[i]=put(kind[i],data);
 for(let j=0;j<20;j++)screen.set(data.subarray(j*20,j*20+20),(y*20+j)*PX+x*20);
}
for(let [x,y]of ore){
  poolCore(pt(x),pt(y));
  itemGids[ix(x,y)]=put(4,cut(x,y));
}
for(let i=0;i<2;i++){
 let [x,y]=start[i];
 let marker=cut(x,y);
 for(let k=0;k<400;k++)if(abs(k%20-10)+abs(floor(k/20)-10)<8)marker[k]=i?ice:sun;
 unitGids[ix(x,y)]=put(5+i,marker);
}
assert(chunks.length<32767);
console.log('Atlas tile counts:',defs.map((_,t)=>chunks.filter(m=>m.type===t).length), 'total',chunks.length);
// Rusted Warfare reads the inline embedded_png property. PNG sidecars in
// the source package let other TMX editors display the same terrain.
const mapname='[p2]Eclipse_Strait',art={};
const L=['<?xml version="1.0" encoding="UTF-8"?>',
 '<map version="1.2" orientation="orthogonal" renderorder="right-down" width="'+W+'" height="'+H+'" tilewidth="20" tileheight="20" infinite="0" nextobjectid="2">'];
const prop=(k,v)=>'<property name="'+k+'" value="'+v+'"/>';
// Keep team markers in their own tileset. Reserve any unused cells at
// the end of the last terrain sheet so the next firstgid cannot overlap.
const atlasCap=2500,terrainCount=chunks.length-start.length;
const startBase=Math.ceil(terrainCount/atlasCap)*atlasCap;
const firstStart=Math.ceil(terrainCount/50)*50;
start.forEach(([x,y])=>{unitGids[ix(x,y)]+=firstStart-terrainCount});
for(let base=0;base<=startBase;base+=atlasCap){
 const markers=base===startBase,offset=markers?terrainCount:base;
 const cols=markers?start.length:50,count=markers?start.length:min(atlasCap,terrainCount-base);
 const rows=Math.ceil(count/cols),gid=markers?firstStart+1:base+1;
 const file='Eclipse_'+(markers?'Starts':base/atlasCap+1);
 const tex=png(cols*T,rows*T,(x,y)=>{
   const k=floor(y/T)*cols+floor(x/T);
   return k<count?chunks[offset+k].pix[(y%T)*T+x%T]:0;
 },true);
 art[file+'.png']=tex;
 L.push(' <tileset firstgid="'+gid+'" name="'+file+'" tilewidth="20" tileheight="20" tilecount="'+(cols*rows)+'" columns="'+cols+'">',
 '  <properties>'+prop('embedded_png',tex.toString('base64'))+'</properties>',
 '  <image source="'+file+'.png" width="'+cols*T+'" height="'+rows*T+'"/>');
 for(let i=0;i<count;i++){
    let entries=Object.entries(defs[chunks[offset+i].type]);
    if(entries.length)L.push('  <tile id="'+i+'"><properties>'+entries.map(([k,v])=>prop(k,v)).join('')+'</properties></tile>');
 }
 L.push(' </tileset>');
}
function layer(name,gids){
 const b=Buffer.alloc(4*N);
 gids.forEach((v,i)=>b.writeUInt32LE(v,i*4));
 const zip=zlib.deflateSync(b,{level:9});assert(zlib.inflateSync(zip).equals(b));
 L.push(' <layer name="'+name+'" width="'+W+'" height="'+H+'">',
 '  <data encoding="base64" compression="zlib">'+zip.toString('base64')+'</data>',' </layer>');
}
layer('Ground',groundGids);layer('Items',itemGids);layer('Units',unitGids);
L.push(' <objectgroup name="Triggers" width="'+W+'" height="'+H+'">',
 '  <object id="1" name="map_info" x="0" y="0" width="20" height="20">',
 '   <properties>'+prop('type','skirmish')+prop('fog','los')+'</properties>',
 '  </object>',' </objectgroup>','</map>','');
const tmx=Buffer.from(L.join('\n'));
write(mapname+'.tmx',tmx);
console.log('Packed TMX',tmx.length,'bytes,',Object.keys(art).length,'embedded images.');
// The two tower emblems below are starting position markers for the
// preview only. In play each commandCenter is replaced by the mod's Conflux.
function keep(x,y,z){
 let metal=z?0x69ebd0:0xffbf44,bright=z?0xccfff9:0xfff0c6;
 let roof=z?0x633490:0xac3725,side=z?0x402966:0x7a2232;
 const wall=z?[0x212640,0x403957,0x655586,0x9378ae]:[0x302735,0x704f48,0xa8774a,0xd29959];
 function spire(x,y,w,h,thin){
   let top=y-h;
   rect(x-w-3,top,2*w+6,h+2,iron);rect(x-w,top,w,h,wall[2]);rect(x,top,w,h,wall[1]);
   for(let i=0;i<h;i+=12)rect(x-w,top+i,2*w,2,wall[0],.52);
   rect(x-w-2,y-9,2*w+4,5,wall[3]);rect(x-w,y-3,2*w,3,wall[1]);
   for(let j of [-.48,.48]){
     let at=x+w*j;
     rect(at-5,top+8,11,21,wall[0]);rect(at-2,top+11,5,14,metal);
   }
   let high=thin?w*2:w*1.5;
   poly([[x-w-10,top+6],[x,top-high-3],[x+w+10,top+6]],iron);
   poly([[x-w-7,top+2],[x,top-high],[x+w+7,top+2]],roof);
   poly([[x+1,top-high],[x+w+6,top+2],[x+1,top+2]],side);
   for(let j of [-1,1])line(x,top-high,x+j*(w+6),top+1,metal,3);
   rect(x-w-8,top,2*w+16,5,metal);rect(x-w-5,top+1,2*w+10,2,bright);
   gem(x,top-high,4,9,metal);
   if(!thin){
     rect(x-15,y-31,30,31,iron);ellipse(x,y-30,15,12,iron);rect(x-10,y-29,20,28,wall[1]);
     for(let j of [-1,1])rect(x+j*11-2,y-26,4,23,metal);
     gem(x,y-44,13,15,metal);gem(x,y-44,9,11,roof);gem(x,y-44,6,8,bright);
   }
 }
 glow(x,y,132,98,metal,.18);
 ellipse(x,y+39,73,17,shade,.54);
 spire(x-42,y+33,19,55,true);spire(x+42,y+33,19,55,true);spire(x,y+44,30,78,false);
}
start.forEach(([x,y],i)=>keep(pt(x),pt(y),i));
const preview=image(2),icon=image(5);
write('Eclipse-Strait.png',preview);write(mapname+'_map.png',icon);
// Ordinary, reproducible ZIP archives. Store PNGs intact and compress map XML.
function pack(files){
 const dir=[],local=[];let ofs=0;
 for(const [name,data]of Object.entries(files)){
   const n=Buffer.from(name),bytes=Buffer.from(data),crc=crc32(bytes),method=name.endsWith('.png')?0:8;
   const buffer=method===8?zlib.deflateRawSync(bytes,{level:9}):bytes;
   const b=Buffer.alloc(30);b.writeUInt32LE(0x04034b50,0);b.writeUInt16LE(20,4);b.writeUInt16LE(method,8);
   b.writeUInt16LE(((2026-1980)<<9)|(12<<5)|28,12);b.writeUInt32LE(crc,14);
   b.writeUInt32LE(buffer.length,18);b.writeUInt32LE(bytes.length,22);b.writeUInt16LE(n.length,26);
   const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);b.copy(c,6,4,30);
   c.writeUInt32LE(32,38);c.writeUInt32LE(ofs,42);dir.push(c,n);local.push(b,n,buffer);
   ofs+=b.length+n.length+buffer.length;
 }
 const dirs=Buffer.concat(dir), end=Buffer.alloc(22);
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(dir.length/2,8);end.writeUInt16LE(dir.length/2,10);
 end.writeUInt32LE(dirs.length,12);end.writeUInt32LE(ofs,16);
 return Buffer.concat([...local,dirs,end]);
}
const descriptor=[
 '[mod]',
 'title: Eclipse Strait | Sunforge vs Nightfall',
 'description: Two-player skirmish. Hold the stone crossing or flank via two timber spans. Build shipyards in the marked southern coves. Enable Sunforge vs Nightfall 3.9.1 for faction selection and the Wild Hunt.',
 'minVersion: 1.15',
 'thumbnail: strait.png',
 'tags: maps',''
].join('\n');
const pair={[mapname+'.tmx']:tmx,[mapname+'_map.png']:icon};
write('Eclipse-Strait.rwmod',pack({'mod-info.txt':descriptor,...pair,'strait.png':icon}));
const notes=`ECLIPSE STRAIT   /   TWO-PLAYER SKIRMISH
Sunforge vs Nightfall 3.9.1

PLAY
Enable the main Sunforge vs Nightfall mod. Choose one map install method.

1. Import Eclipse-Strait.rwmod as a separate map add-on and enable it.
2. Or extract the ZIP and import the TMX and matching _map.png together
   under Custom Maps. On desktop you can put the pair in mods/maps.

Use one installation method to avoid duplicate listings. For a first match
choose the regular starting setup and add one opponent. Tap Choose Faction.
Either player can take either faction. The amber and violet landscapes mark
positions only. The original mod handles the faction choice, AI and Wild Hunt.

FIELD NOTES
The stone causeway is the shortest route. Each timber crossing has a mine
on its middle island. Each home island has eight mine sites. The central
island has two, one above and one below the eclipse. Look for green ore rings.
At the two short piers south of each base, build a harbor in the open water
between them. Keep the water below the ramp clear. Both fleets can sail
around the islands even if combat blocks the strait.

BUILD
Run node Eclipse-Strait.cjs output in a terminal with Node.js 18 or later.
No packages, game files or network access are needed. Adjust the island
outline, deposits, spans and cliff fields in the first section. The script
checks symmetry, mine footprints, ground paths and fleet routes.
Terrain art lives inside the TMX. The optional Eclipse_*.png files help
desktop editors show the map. Regenerate from code to update embedded art.
The small castles on the preview mark starting positions. They are not
additional structures. All terrain and graphics were drawn in code.
`;
write('Eclipse-Strait.zip',pack({'README.txt':notes,...pair,'Eclipse-Strait.cjs':fs.readFileSync(__filename),...art}));
