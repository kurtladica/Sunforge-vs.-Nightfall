// Recheck the server when an older tab or history entry becomes visible.
let timer
async function refresh() {
  clearTimeout(timer)
  if (document.hidden) { document.documentElement.hidden=true; return }
  try {
    const status=await fetch('/session',{cache:'no-store',credentials:'same-origin'})
    if(!status.ok){location.replace('/');return}
    const {remaining}=await status.json()
    document.documentElement.hidden=false
    timer=setTimeout(()=>location.replace('/'),Math.max(1,remaining)*1000)
  } catch {
    document.documentElement.hidden=true
    timer=setTimeout(refresh,3000)
  }
}
window.addEventListener('pagehide',()=>{document.documentElement.hidden=true})
window.addEventListener('pageshow',refresh)
document.addEventListener('visibilitychange',refresh)
if('BroadcastChannel' in window){
  const locks=new BroadcastChannel('sunforge-lock')
  locks.onmessage=()=>{document.documentElement.hidden=true;setTimeout(refresh,500)}
  document.querySelector('.lock-form')?.addEventListener('submit',()=>locks.postMessage('lock'))
}
