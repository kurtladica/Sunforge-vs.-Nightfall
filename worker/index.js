// The build appends FILES and SEALED. Only encrypted objects go to static hosting.
const encoder = new TextEncoder()
const text = value => encoder.encode(value)
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
const un64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0))
const digest = async value => b64(await crypto.subtle.digest('SHA-256', text(value)))
const cookieName = '__Host-sunforge'
const lifetime = 4 * 3600
const publicFiles = new Set(['/gate.css', '/gate.js', '/art/sigil.svg','/art/duel.webp',
  '/fonts/crown.woff', '/fonts/sans.woff', '/fonts/strong.woff'])
const pages = new Map([['/', '/index.html'],['/index.html','/index.html'],
  ['/units','/units/index.html'],['/units/','/units/index.html'],['/units/index.html','/units/index.html']])
const policy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' blob:",
  "font-src 'self'", "media-src blob:", "connect-src 'self'", "base-uri 'none'", "form-action 'self'",
  "frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com"
].join('; ')
const secureHeaders = {
  'Cache-Control':'private, no-store', 'Content-Security-Policy':policy,
  'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'same-origin',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'X-Robots-Tag':'noindex, nofollow, noarchive', 'Cross-Origin-Resource-Policy':'same-origin'
}
function reply(body, status=200, type='text/plain; charset=utf-8', headers={}) {
  return new Response(body,{status,headers:{...secureHeaders,'Content-Type':type,...headers}})
}
function redirect(location, headers={}) {
  return reply(null,303,'text/plain',{Location:location,...headers})
}
function cookie(value,age,standalone=false) {
  const mode=standalone?'SameSite=Strict':'SameSite=None; Partitioned'
  return {'Set-Cookie': cookieName+'='+value+'; Path=/; Secure; HttpOnly; '+mode+'; Max-Age='+age}
}
function file(path,head) {
  if(!Object.hasOwn(FILES,path)) return reply('File not found.',404)
  const [type,content,binary]=FILES[path]
  return reply(head ? null : binary ? un64(content) : content,200,type)
}
function signIn(path,error='',status=200,head=false) {
  const page=FILES['/gate.html'][1]
    .replace('RETURN_PAGE',path.startsWith('/units') ? '/units' : '/')
    .replace('ACCESS_MESSAGE',error)
  return reply(head ? null : page,status,'text/html; charset=utf-8',status===429?{'Retry-After':'300'}:{})
}
async function signKey(secret) {
  return crypto.subtle.importKey('raw', un64(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
}
async function passwordOK(password,env) {
  const [salt,check]=env.ADMIN_VERIFIER.split('.')
  const material=await crypto.subtle.importKey('raw',text(password),'PBKDF2',false,['deriveBits'])
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:un64(salt),iterations:100000,hash:'SHA-256'},material,256)
  return crypto.subtle.verify('HMAC',await signKey(env.ADMIN_PEPPER),un64(check),bits)
}
async function sessionHash(req,env,account) {
  const value=(req.headers.get('Cookie')||'').split(/;\s*/).find(p=>p.startsWith(cookieName+'='))?.slice(cookieName.length+1)
  if(!/^[a-f0-9]{64}$/.test(value||'')) return null
  return digest(value+':'+account+':'+env.ADMIN_VERIFIER)
}
async function unlock(req,env,account,now){
  const type=req.headers.get('Content-Type')?.split(';')[0].trim()
  if(type!=='application/x-www-form-urlencoded')return reply('Use the sign-in form.',415)
  if(Number(req.headers.get('Content-Length'))>2048)return reply('Request too large.',413)
  const reader=req.body?.getReader()
  let body=''
  while(reader){
    const {done,value}=await reader.read()
    if(done) break
    if(body.length+value.length>2048){await reader.cancel();return reply('Request too large.',413)}
    body+=new TextDecoder().decode(value)
  }
  const form=new URLSearchParams(body)
  const path=['/units','/units/'].includes(form.get('next'))?'/units':'/'
  const password=form.get('password')||''
  if(!password||password.length>256)return signIn(path,'Enter your admin password.',400)
  if(env.AUTH){
    const outcome=env.AUTH.login(req,password,now,lifetime)
    if(outcome.blocked)return signIn(path,'Too many attempts. Try again in five minutes.',429)
    if(!outcome.token)return signIn(path,'Incorrect password. Try again.',401)
    return redirect(path,cookie(outcome.token,lifetime,true))
  }
  // One atomic allowance per attempt, even when several requests arrive together.
  const allowed=await env.DB.prepare(
    'INSERT INTO archive_attempts (account,attempts,reset_at) VALUES (?1,1,?2) '+
    'ON CONFLICT(account) DO UPDATE SET attempts=CASE WHEN reset_at<=?3 THEN 1 ELSE attempts+1 END, '+
    'reset_at=CASE WHEN reset_at<=?3 THEN ?2 ELSE reset_at END '+
    'WHERE attempts<5 OR reset_at<=?3 RETURNING attempts'
  ).bind(account,now+300,now).first()
  if(!allowed)return signIn(path,'Too many attempts. Try again in five minutes.',429)
  if(!await passwordOK(password,env))return signIn(path,'Incorrect password. Try again.',401)
  const raw=crypto.getRandomValues(new Uint8Array(32))
  const token=Array.from(raw,n=>n.toString(16).padStart(2,'0')).join('')
  const hash=await digest(token+':'+account+':'+env.ADMIN_VERIFIER)
  await env.DB.batch([
    env.DB.prepare('DELETE FROM archive_attempts WHERE account=?1 OR reset_at<=?2').bind(account,now),
    env.DB.prepare('DELETE FROM archive_sessions WHERE expires<=?1').bind(now),
    env.DB.prepare('INSERT INTO archive_sessions(token_hash,expires) VALUES(?1,?2)').bind(hash,now+lifetime)
  ])
  return redirect(path,cookie(token,lifetime))
}
async function handle(req,env){
  const url=new URL(req.url)
  const path=url.pathname, head=req.method==='HEAD', get=head||req.method==='GET'
  if(get && publicFiles.has(path))return file(path,head)
  if(!env.ARCHIVE_KEY||(!env.AUTH&&(!env.DB||!env.ADMIN_VERIFIER||!env.ADMIN_PEPPER)))return reply('Archive temporarily locked.',503)
  const now=Math.floor(Date.now()/1000)
  const account=env.AUTH?null:await digest(req.headers.get('oai-authenticated-user-id')||'private-archive')
  if(!get){
    if(req.method!=='POST'||!['/lock','/unlock'].includes(path))return reply('Method not allowed.',405)
    const site=req.headers.get('Sec-Fetch-Site')
    if(req.headers.get('Origin')!==url.origin || (site && site!=='same-origin'))return reply('Use the archive sign-in page.',403)
    if(path==='/unlock')return unlock(req,env,account,now)
    if(env.AUTH)return redirect('/',cookie('',0,true))
    const hash=await sessionHash(req,env,account)
    if(hash)await env.DB.prepare('DELETE FROM archive_sessions WHERE token_hash=?1').bind(hash).run()
    return redirect('/',cookie('',0))
  }
  if(path==='/unlock'||path==='/lock')return redirect('/')
  let session
  if(env.AUTH){
    session=env.AUTH.read(req,cookieName,now)
  }else{
    const hash=await sessionHash(req,env,account)
    session=hash && await env.DB.prepare(
      'SELECT expires FROM archive_sessions WHERE token_hash=?1 AND expires>?2'
    ).bind(hash,now).first()
  }
  if(!session) return pages.has(path)?signIn(path,'',200,head):reply(head?null:'Sign in to open the archive.',401)
  if(path==='/session')return reply(head?null:JSON.stringify({remaining:session.expires-now}),200,'application/json')
  if(Object.hasOwn(SEALED,path)){
    // No master key is sent to the browser. A ticket unlocks only one encrypted block.
    const key=await crypto.subtle.sign('HMAC',await signKey(env.ARCHIVE_KEY),text(path))
    return reply(head?null:JSON.stringify({object:SEALED[path],key:b64(key)}),200,'application/json')
  }
  if(path==='/gate.html')return redirect('/')
  return file(pages.get(path)||path,head)
}
export default {
  async fetch(request,env){
    try {return await handle(request,env)}
    catch {return reply('The archive is temporarily unavailable.',503)}
  }
}
