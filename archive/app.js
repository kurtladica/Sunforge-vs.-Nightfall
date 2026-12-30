import {releases,battleground} from './releases.js';
import {assemble,packaged} from './downloads.js';
const $=id=>document.getElementById(id);
const $$=selector=>Array.from(document.querySelectorAll(selector));
const icon=id=>'<svg class="i" aria-hidden="true"><use href="#'+id+'"/></svg>';
const mb=bytes=>(bytes/1000000).toFixed(1)+' MB';
const dialog=$('panel'), panel=$('panelbody'), query=$('query'), series=$('series');
let expanded=false, activeRequest, currentFile, currentPack, focusFrom=null;
function illustration(index){
  if(releases[index]?.id==='4.3')return '<div class="art tidewing" aria-hidden="true"></div>';
  // The two sprite sheets cover the original 18 releases, newest first.
  const i=index-(releases.length-18);
  if(i<0)return '<div aria-hidden="true" class="art hunt"></div>';
  return '<div aria-hidden="true" class="art '+(i<9?'':'second')+' scene'+i+'"></div>';
}
function drawArchive(){
  const words=query.value.toLowerCase().trim().split(/\s+/);
  const filtered=releases.filter(r=>r.id.startsWith(series.value)&&words.every(word=>(r.label+' '+r.title+' '+r.summary+' '+r.detail+(r.index===0?' latest':'')).toLowerCase().includes(word)));
  const showAll=expanded||!!query.value.trim()||series.value;
  const rows=showAll?filtered:filtered.slice(0,5);
  $('results').innerHTML=rows.map(r=>
    '<a class="release'+(r.index===0?' latest':'')+'" href="#download/'+r.id+'" aria-label="'+r.label+' '+r.title+' — details and download">'+
      '<div class="thumb">'+illustration(r.index)+'</div>'+
      '<div class="releaseText"><div class="tags"><span class="ver">'+r.label+'</span><h3>'+r.title+'</h3>'+(r.index===0?'<span class="tag">Latest</span>':'')+'</div><p>'+r.summary+'</p></div>'+
      '<div class="actions"><span class="bytes">'+mb(r.bytes)+'</span><span class="btn listbtn">'+icon('download')+'Download</span></div></a>').join('');
  document.querySelector('.count').textContent=filtered.length+' release'+(filtered.length===1?'':'s');
  $('empty').hidden=!!filtered.length;
  $('more').hidden=filtered.length<=5||!!series.value||!!query.value.trim();
  $('more').classList.toggle('expanded',expanded);
  $('more').firstElementChild.textContent=expanded?'Show fewer':'Show all '+filtered.length+' releases';
}
query.addEventListener('input',drawArchive);
series.addEventListener('change',drawArchive);
function clearFilters(){query.value='';series.value='';drawArchive()}
$('reset').onclick=()=>{clearFilters();query.focus()};
$('more').onclick=()=>{
  expanded=!expanded;drawArchive();
  if(!expanded)$('versions').scrollIntoView();
  else document.querySelectorAll('.release')[5]?.focus({preventScroll:true});
};
const platformCopy={
  android:'<h3>Import in the game</h3><p>Open Rusted Warfare, tap <strong>Mods</strong>, then <strong>Import mod file</strong>. Pick the .rwmod in your Downloads folder.</p>',
  pc:'<h3>Copy to the game folder</h3><p>Browse the local files for Rusted Warfare in Steam. Place your .rwmod in the <strong>mods/units</strong> folder inside the game directory.</p>'
};
$$('[data-for]').forEach(el=>el.onclick=()=>{
  $$('[data-for]').forEach(item=>item.setAttribute('aria-pressed',item===el));
  $('platform').innerHTML=platformCopy[el.dataset.for];
});
function menu(open){
  $('menubtn').setAttribute('aria-expanded',open);
  $('menubtn').setAttribute('aria-label',open?'Close navigation':'Open navigation');
  $('menubtn').innerHTML=icon(open?'close':'menu');
  $('nav').classList.toggle('open',open);
}
$('menubtn').onclick=()=>menu(!$('nav').classList.contains('open'));
document.addEventListener('click',ev=>{if(!ev.target.closest('#menubtn'))menu(false)});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&$('nav').classList.contains('open')){menu(false);$('menubtn').focus()}});
function mark(){
  const top=$('topbar').getBoundingClientRect().height+90;
  const end=window.innerHeight+scrollY>=document.documentElement.scrollHeight-5;
  const current=$('install').getBoundingClientRect().top<top||end?'install':$('maps').getBoundingClientRect().top<top?'':$('roster').getBoundingClientRect().top<top?'roster':$('versions').getBoundingClientRect().top<top?'versions':'home';
  $$('#nav a').forEach(el=>{
    const match=el.hash==='#'+current;
    el.classList.toggle('active',match);
    if(match)el.setAttribute('aria-current','location');else el.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll',mark,{passive:true});
function discardFile(){
  if(currentFile){const last=currentFile;currentFile=null;setTimeout(()=>URL.revokeObjectURL(last),30000)}
}
let previewRequest=null, previewUrl=null;
function clearPreview(){
  previewRequest?.abort();previewRequest=null;
  const movie=$('tide-film');
  if(movie){movie.pause();movie.removeAttribute('src');movie.load()}
  if(previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl=null;
}
function addPreview(){
  const cover=panel.querySelector('.cover');
  const movie=document.createElement('video');
  movie.id='tide-film';movie.controls=true;movie.playsInline=true;
  movie.setAttribute('aria-label','Tidewing animation comparison with v4.2, with battle sound effects');
  movie.hidden=true;cover.after(movie);
  const play=document.createElement('button');
  play.className='tide-play';play.type='button';
  play.textContent='▶  Watch preview  ·  0:30';
  play.title='Load the 10.8 MB comparison video';
  cover.append(play);
  play.onclick=async()=>{
    if(previewRequest)return;
    const req=new AbortController();previewRequest=req;play.disabled=true;
    play.textContent='Loading preview…';
    try{
      const {data}=await assemble('tidewing-preview',10792776,req.signal,v=>{
        if(!req.signal.aborted)play.textContent='Loading preview  '+Math.floor(v*100)+'%';
      });
      if(req.signal.aborted)return;
      previewUrl=URL.createObjectURL(new Blob([data],{type:'video/mp4'}));
      movie.src=previewUrl;movie.hidden=false;cover.hidden=true;
      movie.focus({preventScroll:true});dialog.scrollTop=0;
      movie.play().catch(()=>{ /* Native controls remain available. */ });
    }catch(err){
      if(!req.signal.aborted){play.textContent='Retry preview';play.disabled=false}
    }finally{if(previewRequest===req)previewRequest=null}
  };
}
function cancel(){
  clearPreview();
  if(activeRequest)activeRequest.abort();
  activeRequest=null;discardFile();currentPack=null;
}
function dismiss(){
  cancel();
  if(dialog.open)dialog.close();
  panel.innerHTML='';
  if(focusFrom?.isConnected)focusFrom.focus({preventScroll:true});
  focusFrom=null;
}
function close(){
  if(history.state?.panel){history.back()}
  else {history.replaceState(null,'',location.pathname+location.search+'#versions');dismiss();$('versions').scrollIntoView()}
}
$('exit').onclick=close;
dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
dialog.addEventListener('click',ev=>{
  if(ev.target!==dialog)return;
  const b=dialog.getBoundingClientRect();
  if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)close();
});
function credits(){
  panel.innerHTML='<div class="modalText creditlinks"><h2 id="panel-title">Credits</h2>'+
    '<p>Sunforge vs Nightfall is an independent fantasy mod for <a href="https://play.google.com/store/apps/details?id=com.corrodinggames.rts" target="_blank" rel="noopener">Rusted Warfare</a> by Corroding Games. You need the base game to play.</p>'+
    '<h3>Music</h3><p>“When Iron Meets Shadow” and “Where Empires Fall” join the battles from Siege onward.</p>'+
    '<h3>Sound effects</h3><ul>'+
    '<li>Outta This World Audio · <a target="_blank" rel="noopener" href="https://moneywithjjcom.itch.io/free-medieval-weapons-sounds">Weapons</a>, <a target="_blank" rel="noopener" href="https://moneywithjjcom.itch.io/free-gore-sounds">Gore</a>, and <a target="_blank" rel="noopener" href="https://moneywithjjcom.itch.io/free-explosion-sounds">Destruction</a></li>'+
    '<li>Catastic · <a target="_blank" rel="noopener" href="https://catastic.itch.io/zombie-sound-pack-free-version">Zombie Sound Pack</a></li>'+
    '<li>Walrus Sound Queen · <a target="_blank" rel="noopener" href="https://walrussoundqueen.itch.io/dark-magic-sounds-lite">Dark Magic Sounds LITE</a></li></ul>'+
    '<p>See the credits in each release for its sources. Please get audio assets from the creators.</p>'+
    '<h3>Website artwork</h3><p>The illustrations are original AI-generated cover art. In battle, the mod uses 2.5D stick figures.</p></div>';
}
function download(r){
  const map=r===battleground;
  const artwork=map?'<img src="/art/eclipse-strait.png" class="map-cover" alt="Twin islands with three bridge routes and two southern bays">':'<div class="cover">'+illustration(r.index)+'</div>';
  const versionText=map?'Custom map · 1v1':r.id==='original'?'Original release':r.label+(r.index===0?' · Latest release':'');
  panel.innerHTML=artwork+'<div class="modalText">'+
    '<p class="kicker">'+versionText+'</p><h2 id="panel-title">'+r.title+'</h2>'+
    '<p class="spec">'+mb(r.bytes)+' <b>·</b> Rusted Warfare 1.15+ <b>·</b> Android &amp; PC</p><p>'+r.detail+'</p>'+
    '<div role="group" class="formats" aria-label="File format"><button class="option" data-type="mod" aria-pressed="true">'+icon('file')+'.rwmod</button>'+
    '<button class="option" data-type="zip" aria-pressed="false">'+icon('zip')+'.zip</button></div>'+
    '<p class="help" id="helpline"></p><button class="btn primary gold" id="take"></button><progress id="progress" hidden max="100" aria-label="Download progress"></progress>'+
    '<div id="status" role="status" aria-live="polite" class="fetchStatus" hidden></div><a id="saveagain" class="btn primary gold" hidden>Save file again</a>'+
    '<div class="under"><a href="#install">View install guide</a></div></div>';
  if(r.id==='4.3')addPreview();
  let asZip=false;
  const opts=$$('.option'), take=$('take'), save=$('saveagain'),status=$('status'),progress=$('progress');
  function choose(zip){
    asZip=zip;take.hidden=false;
    discardFile();save.hidden=true;save.removeAttribute('href');status.hidden=true;progress.hidden=true;
    opts.forEach(btn=>{btn.disabled=false;btn.setAttribute('aria-pressed',(btn.dataset.type==='zip')===zip)});
    $('helpline').textContent=zip?'Extract the ZIP once to get the .rwmod file.':'Import this file directly. No extraction required.';
    take.innerHTML=icon('download')+'Download '+(zip?'ZIP':map?'map':r.id==='original'?'Sunforge Legion':r.label);
  }
  choose(false);
  opts.forEach(btn=>btn.onclick=()=>choose(btn.dataset.type==='zip'));
  take.onclick=async()=>{
    if(activeRequest){
      activeRequest.abort();activeRequest=null;choose(asZip);return;
    }
    if(!navigator.onLine&&!currentPack){
      status.hidden=false;status.textContent='You’re offline. Reconnect and try again.';return;
    }
    const controller=new AbortController();activeRequest=controller;
    opts.forEach(el=>el.disabled=true);
    take.innerHTML=icon('close')+'Cancel download';
    status.hidden=false;status.textContent='Preparing your download…';
    progress.hidden=false;progress.value=0;save.hidden=true;
    try{
      const pack=currentPack||await assemble(r.id,r.bytes,controller.signal,fraction=>{
        if(activeRequest!==controller)return;
        const pct=Math.floor(100*fraction);
        progress.value=pct;
        status.textContent=pct>=98?'Checking the file…':'Downloading '+r.label+' · '+pct+'%';
      });
      if(activeRequest!==controller)return;
      currentPack=pack;
      const {blob,name}=packaged(pack,asZip);
      choose(asZip);currentFile=URL.createObjectURL(blob);
      take.hidden=true;save.download=name;save.href=currentFile;save.innerHTML=icon('download')+'Save '+(asZip?'ZIP':'.rwmod')+' again';save.hidden=false;save.click();
      status.hidden=false;status.textContent='File ready. Check your Downloads folder. If the download didn’t start, tap Save again.';
      save.focus({preventScroll:true});
    }catch(err){
      if(activeRequest!==controller)return;
      controller.abort();choose(asZip);take.innerHTML=icon('download')+'Try again';
      status.hidden=false;
      status.textContent='The file couldn’t be verified. Check your connection and try again. If you’re signed out, refresh this page.';
    }finally{if(activeRequest===controller)activeRequest=null}
  };
}
function route(){
  const hash=location.hash;
  const r=[battleground,...releases].find(item=>hash==='#download/'+item.id);
  if(r||hash==='#credits'){
    cancel();
    if(r)download(r);else credits();
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    document.title=(r?r.title+' · '+r.label:'Credits')+' | Sunforge vs Nightfall';
  }else{
    dismiss();document.title='Sunforge vs Nightfall · Rusted Warfare Mod';
  }
  mark();
}
document.addEventListener('click',ev=>{
  const a=ev.target.closest('a[href^="#"]');
  if(!a||ev.ctrlKey||ev.metaKey||ev.altKey||ev.shiftKey||ev.defaultPrevented)return;
  if(a.hash.startsWith('#download/')||a.hash==='#credits'){
    ev.preventDefault();focusFrom=a;
    history.pushState({panel:true},'',a.hash);route();
  }else if(dialog.open){
    ev.preventDefault();dismiss();history.replaceState(null,'',a.hash);
    document.querySelector(a.hash)?.scrollIntoView();
    document.title='Sunforge vs Nightfall · Rusted Warfare Mod';
  }else if(a.hash==='#versions'){
    expanded=a.closest('.pitch')!==null;clearFilters();
  }
});
window.addEventListener('popstate',route);
try {
  const [requested,at]=JSON.parse(sessionStorage.getItem('requested-release')||'[]');
  sessionStorage.removeItem('requested-release');
  if(!location.hash && Date.now()-at<10*60*1000 && [battleground,...releases].some(r=>requested==='#download/'+r.id)){
    history.replaceState(null,'',requested);
  }
} catch {}
drawArchive();route();

// Keep the current field guide independent of the v3.6 animation viewer.
const rosterCards = $$('#roster-cards li').map(node => ({
  node, text: Array.from(node.querySelectorAll("small,h3,p,b"), el => el.textContent).join(" ").toLowerCase(), ...node.dataset
}));
const unitQuery = $('roster-query'), army = $('army-filter'), kind = $('kind-filter');
const moreUnits = $('expand-roster');
let showRoster = false;
function filterRoster() {
  const words = unitQuery.value.toLowerCase().trim().split(/\s+/);
  let count = 0;
  for (const card of rosterCards) {
    const recruits = !['Buildings','Forms','Bosses'].includes(card.kind);
    const match = (!army.value || card.faction === army.value)
      && (!kind.value || (kind.value === 'recruits' ? recruits : card.kind === kind.value))
      && words.every(word => card.text.includes(word));
    if (match) count++;
    card.node.hidden = !match || (!showRoster && count > 12);
  }
  $('found').textContent = count ? ('Showing ' + (showRoster ? count : Math.min(count,12)) + ' of ' + count + (count === 1 ? ' entry' : ' entries')) : 'No matches. Try a different unit or clear the filters.';
  moreUnits.hidden = count <= 12;
  moreUnits.textContent = showRoster ? 'Show fewer' : 'Show all ' + count + ' entries';
  moreUnits.setAttribute('aria-expanded', String(showRoster));
}
function refreshRoster() {showRoster=false; filterRoster()}
unitQuery.addEventListener('input',refreshRoster);
army.addEventListener('change',refreshRoster);
kind.addEventListener('change',refreshRoster);
$('clear-roster').onclick=()=>{unitQuery.value=army.value=kind.value='';refreshRoster();unitQuery.focus()};
moreUnits.onclick=()=>{
  showRoster=!showRoster;
  filterRoster();
  if(!showRoster)$('roster').scrollIntoView();
  else $$('#roster-cards li:not([hidden])')[12]?.scrollIntoView({block:'nearest'});
};
filterRoster();
