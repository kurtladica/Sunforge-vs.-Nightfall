import {privateFetch} from '../private.js';
const $=id=>document.getElementById(id),canvas=$('sprite'),ctx=canvas.getContext('2d'),cache=new Map();
const el=(tag,text,cls)=>{let node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node};
const fmt=v=>typeof v==='number'?v.toLocaleString('en-US'):v;
let roster=[],assets={},rows=[],side='',unit,profile,deep=false,mode='idle',angle=1;
let job,frames,parts=[],length=1,tick=0,last=0,raf,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
function menu(open){
 $('nav').classList.toggle('open',open);$('menubtn').setAttribute('aria-expanded',open);
 $('menubtn').setAttribute('aria-label',open?'Close navigation':'Open navigation');
 $('menubtn').querySelector('use').setAttribute('href',open?'#close':'#menu');
}
$('menubtn').onclick=()=>menu(!$('nav').classList.contains('open'));
document.addEventListener('click',e=>{if(!e.target.closest('#menubtn'))menu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
const faction=u=>u.faction==='Bosses'?'Boss':u.faction;
function mark(scroll=true){
 $('prev').disabled=$('next').disabled=rows.length<2;
 for(const row of $('list').children){
  if(row.dataset.id!==unit.id){row.removeAttribute('aria-current');continue}
  row.setAttribute('aria-current','true');
  if(scroll){
    let box=$('list'),y=row.offsetTop-box.scrollTop;
    if(y<0||y+row.offsetHeight>box.clientHeight)box.scrollTop=row.offsetTop-3;
  }
 }
}
function filter(choose=true){
 const type=$('field').value,words=$('find').value.toLowerCase().trim().split(/\s+/);
 rows=roster.filter(u=>{
   if(side&&side!==u.faction)return false;
   if(type&&type!==u.domain&&!(type==='Support'&&u.main.body.work)&&!(type==='Melee'&&u.melee)&&!(type==='Ranged'&&u.armed&&!u.melee))return false;
   const desc=[u.name,u.role,u.domain,u.faction,u.description,u.producer,...u.abilities.flat()].join(' ').toLowerCase();
   return words.every(w=>desc.includes(w));
 });
 $('matches').textContent=rows.length+(rows.length===1?' entry':' entries');
 $('none').hidden=!!rows.length;
 $('list').replaceChildren(...rows.map(u=>{
   const a=el('a',null,'unitRow');a.href='#'+u.id;a.dataset.id=u.id;
   const img=el('img');img.width=img.height=48;img.loading='lazy';img.alt='';img.src='../portraits/'+u.id+'.png';
   const label=el('span');label.append(el('b',u.name),el('small',faction(u)+' · '+(u.role==='Boss'?u.domain:u.role)));
   a.append(img,label);return a;
 }));
 $('list').scrollTop=0;
 if(choose&&rows.length&&!rows.includes(unit))select(rows[0]);
 else if(unit)mark();
}
function army(s){
 side=s;for(const b of $('army').children)b.setAttribute('aria-pressed',side===b.dataset.side);
 $('find').value='';$('field').value='';filter()
}
$('army').onclick=e=>{if(e.target.matches('button'))army(e.target.dataset.side)};
$('clear').onclick=()=>army('');$('find').oninput=()=>filter();$('field').onchange=()=>filter();
$('list').onclick=e=>{
 const a=e.target.closest('.unitRow');if(!a||e.ctrlKey||e.metaKey||e.shiftKey)return;
 e.preventDefault();select(rows.find(u=>u.id===a.dataset.id),true);
};
function browse(dir){if(rows.length)select(rows[(rows.indexOf(unit)+dir+rows.length)%rows.length],true)}
$('prev').onclick=()=>browse(-1);$('next').onclick=()=>browse(1);
function select(u,focus=false){
 if(!u)return;
 if(unit!==u){
  unit=u;mode='idle';angle=1;
  $('unitname').textContent=u.name;document.title=u.name+' · Sunforge vs Nightfall';
  $('detail').dataset.army=u.faction;$('faction').textContent=[faction(u),u.role==='Boss'?'Wild Hunt':u.role,u.domain].join(' / ');
  $('origin').replaceChildren(...(u.faction==='Bosses'?['Random spawn','4,000 credit bounty']:[u.producer,fmt(u.cost)+' credits',u.training+' training']).map(s=>el('span',s)));
  $('description').textContent=u.description;
  $('power').replaceChildren(...u.abilities.map(([title,content])=>{let c=el('div');c.append(el('h4',title),el('p',content));return c}));
  $('forms').hidden=!u.sub;form(false)
 }
 if(location.hash!=='#'+u.id)history.replaceState(null,'','#'+u.id);
 mark();
 if(focus&&matchMedia('(max-width:850px)').matches)$('detail').scrollIntoView({block:'start'})
}
function form(sub){
 deep=sub;profile=deep?unit.sub:unit.main;
 $('deep').setAttribute('aria-pressed',deep);$('land').setAttribute('aria-pressed',!deep);
 $('diorama').classList.toggle('water',deep||unit.domain==='Naval');
 $('targetline').replaceChildren(el('strong',unit.armed?'Targets':'Supports'),document.createTextNode(profile.targets));
 $('stats').replaceChildren(...profile.stats.map(([k,v])=>{const a=el('div');a.append(el('dt',k),el('dd',fmt(v)));return a}));
 let options=[['idle','Idle'],['moving',deep?'Swim':unit.move]];
 if(unit.armed)options.push(['attack','Attack']);
 if(profile.body.work)options.push(['work',unit.action]);
 options.push(['death','Death']);
 $('clips').replaceChildren(...options.map(([k,s])=>{let b=el('button',s);b.dataset.key=k;b.onclick=()=>start(k,true);return b}));
 start(mode,playing)
}
$('land').onclick=()=>form(false);$('deep').onclick=()=>form(true);
function start(key,run){
 mode=key;playing=run;tick=last=0;parts=[];
 for(const b of $('clips').children)b.setAttribute('aria-pressed',b.dataset.key===mode);
 $('turnL').disabled=$('turnR').disabled=mode==='death';
 function add(sheet,k){const [first,end,rate]=sheet[k];parts.push({sheet,first,rate,duration:(end-first+1)*rate})}
 if(mode==='attack'&&unit.raised){add(profile.body,'raise');add(unit.raised,'attack');add(unit.raised,'lower')}
 else if(mode!=='death')add(profile.body,mode);
 length=mode==='death'?Math.max(unit.fall.duration,unit.burst.delay+unit.burst.duration)+28:parts.reduce((a,p)=>a+p.duration,0);
 canvas.setAttribute('aria-label',unit.name+' · '+$('clips').querySelector('[aria-pressed=true]').textContent+' animation');
 controls();load()
}
// Authenticate the block once, then decode the selected frames.
async function read(key,signal,blocks){
 if(cache.has(key))return cache.get(key);
 const [file,offset,n,w,h]=assets[key];
 if(!/^[a-f0-9]{24}\.bin$/.test(file))throw Error();
 // The three boss fall strips share a single encrypted block.
 if(!blocks.has(file))blocks.set(file,privateFetch('../stash/'+file,{signal}).then(res=>{
   if(!res.ok)throw Error();
   return res.blob()
 }));
 const data=await blocks.get(file);
 const url=URL.createObjectURL(data.slice(offset,offset+n,'image/png'));
 try{
  let im=new Image();im.src=url;await im.decode();signal.throwIfAborted();
  if(im.naturalWidth!==w||im.naturalHeight!==h)throw Error();
  return im;
 }finally{URL.revokeObjectURL(url)}
}
async function load(){
 job?.abort();const req=job=new AbortController();
 frames=null;ctx.clearRect(0,0,canvas.width,canvas.height);$('loading').hidden=false;$('retry').hidden=true;
 const names=new Set(mode==='death'?[...(unit.fall.strips||[unit.fall.file]),unit.burst.file]:parts.map(x=>x.sheet.file));
 try{
  const blocks=new Map();
  const decoded=await Promise.all([...names].map(async key=>[key,await read(key,req.signal,blocks)]));
  if(req!==job)return;
  frames=new Map(decoded);
  for(const [name,img] of frames){cache.delete(name);cache.set(name,img)}
  while(cache.size>5)cache.delete(cache.keys().next().value);
  $('loading').hidden=true;last=0;draw();animate()
 }catch{if(req===job){$('retry').hidden=false;$('loading').hidden=true}}
}
$('retry').onclick=load;
new ResizeObserver(()=>{const size=canvas.getBoundingClientRect(),scale=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(size.width*scale);canvas.height=Math.round(size.height*scale);draw()}).observe(canvas);
const cell=document.createElement('canvas'),pixels=cell.getContext('2d',{willReadFrequently:true});
function draw(){
 if(!frames||!canvas.width)return;
 const W=canvas.width,H=canvas.height,[above,below,side]=unit.bounds;
 const zoom=Math.min(H*.69/above,H*.226/below,W*.465/side);
 const alt=Math.max(0,profile.altitude);
 ctx.clearRect(0,0,W,H);ctx.imageSmoothingEnabled=false;
 function stamp(s,i,d,y,scale,opacity=1){
   const cols=s.cols||s.n,sy=(Math.floor(i/cols)+d*(s.step||0))*s.h,sx=i%cols*s.w;
   const w=s.w*scale*zoom,h=s.h*scale*zoom;
   ctx.globalAlpha=Math.max(0,Math.min(1,opacity));
   cell.width=s.w;cell.height=s.h;pixels.drawImage(frames.get(s.file),sx,sy,s.w,s.h,0,0,s.w,s.h);
   // Apply a team color to the game's pure-green mask for display only.
   if(s.step){
    const patch=pixels.getImageData(0,0,s.w,s.h),a=patch.data;
    const rgb=unit.faction==='Nightfall'?[.72,.33,1]:unit.faction==='Sunforge'?[1,.67,.13]:[.96,.33,.2];
    for(let j=0;j<a.length;j+=4)if(a[j]===0&&a[j+2]===0&&a[j+1]){
      const k=a[j+1];a[j]=rgb[0]*k;a[j+1]=rgb[1]*k;a[j+2]=rgb[2]*k
    }
    pixels.putImageData(patch,0,0);
   }
   ctx.drawImage(cell,Math.round((W-w)/2),Math.round(H*.764+y*zoom-h/2),Math.round(w),Math.round(h));
   ctx.globalAlpha=1;
 }
 if(mode==='death'){
  const f=unit.fall,e=unit.burst,t=tick-e.delay;
  const strip=f.strips?Math.min(f.strips.length-1,Math.floor(tick/f.stepTicks)):0;
  const sheet=f.strips?{...f,file:f.strips[strip],n:f.cols}:f;
  const local=tick-strip*(f.stepTicks||0);
  stamp(sheet,Math.min(sheet.n-1,Math.floor(local*f.fps)),0,-Math.max(0,alt+f.alt),f.scale);
  if(t>=0&&t<e.duration)stamp(e,Math.min(e.n-1,Math.floor(t*e.fps)),0,-(alt+e.alt),e.scale+(e.end-e.scale)*t/e.duration,1-t/e.duration)
 }else{
  let cursor=tick;
  for(const p of parts){
   if(cursor<p.duration){const s=p.sheet;stamp(s,p.first+Math.floor(cursor/p.rate),angle,s.y-alt,s.scale);break}
   cursor-=p.duration
  }
 }
 $('time').value=Math.round(tick*1000/length)
}
function controls(){
 const name=playing?'Pause':'Play';$('play').title=name;$('play').setAttribute('aria-label',name);
 $('play').innerHTML=playing?'<svg class="i" viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="4"/></svg>':'<svg class="i" viewBox="0 0 24 24"><path d="M6 4v16l13-8Z" fill="currentColor"/></svg>'
}
function animate(){
 cancelAnimationFrame(raf);
 if(!playing||document.hidden||!frames)return;
 raf=requestAnimationFrame(t=>{
   const dt=last?Math.min(120,t-last):0;last=t;
   tick=(tick+dt*.06*Number($('speed').value))%length;draw();animate()
 })
}
$('time').oninput=e=>{playing=false;tick=Number(e.target.value)/1000*(length-.001);controls();draw();animate()};
$('play').onclick=()=>{playing=!playing;last=0;controls();animate()};
$('turnL').onclick=()=>{angle=(angle+7)%8;draw()};$('turnR').onclick=()=>{angle=(angle+1)%8;draw()};
document.addEventListener('visibilitychange',()=>{last=0;animate()});
function fromURL(){
 const u=roster.find(u=>location.hash==='#'+u.id);
 if(!u)return;if(!rows.includes(u))army('');select(u)
}
window.addEventListener('hashchange',fromURL);
async function init(){
 const res=await privateFetch('../roster.json');if(!res.ok)throw Error();
 ({roster,assets}=await res.json());filter(false);fromURL();
 if(!unit)select(roster.find(r=>r.id==='crownfire'))
}
init().catch(()=>{$('unitname').textContent='Roster unavailable';$('loading').hidden=true;$('retry').textContent='Reload guide';$('retry').hidden=false;$('retry').onclick=()=>location.reload()})
