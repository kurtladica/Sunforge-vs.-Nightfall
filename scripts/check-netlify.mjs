import {strict as assert} from 'node:assert'
import {randomBytes, createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {assemble,packaged} from '../archive/downloads.js'
import {battleground,releases} from '../archive/releases.js'
import './vercel-build.mjs'

const host='https://deploy.example'
const run=async (fn,path,options={})=>fn(new Request(host+path,options),{ip:'192.0.2.4'})
delete process.env.ADMIN_PASSWORD
const gateway=(await import('../netlify/functions/archive.mjs?gateway')).default
for (const path of ['/','/units','/units/','/units/index.html','/index.html']){
  const r=await run(gateway,path)
  assert.equal(r.status,200)
  assert.match(await r.text(),/Open (encyclopedia|private archive)/)
}
assert.equal((await run(gateway,'/gate.css')).status,200)
assert.equal((await run(gateway,'/stash/3.9.1.json')).status,401)
const password=process.env.ADMIN_PASSWORD=randomBytes(24).toString('hex')
const {default:fn,config}=await import('../netlify/functions/archive.mjs?enabled')
assert.equal(config.path,'/*')
assert(config.preferStatic)
for(const path of ['/','/index.html','/units','/units/','/units/index.html']){
  assert.match(await (await run(fn,path)).text(),/Admin password/)
}
for (const path of ['/app.js','/stash/eclipse-strait.json','/stash/3.8.json','/art/eclipse-strait.png','/roster.json']){
  assert.equal((await run(fn,path)).status,401)
}
const post=(origin,pass)=>run(fn,'/unlock',{method:'POST',headers:{origin},body:new URLSearchParams({password:pass,next:'/units'})})
assert.equal((await post('https://cross.example',password)).status,403)
assert.equal((await post(host,'wrong')).status,401)
const login=await post(host,password)
assert.equal(login.status,303)
assert.equal(login.headers.get('location'),'/units')
const cookie=login.headers.get('set-cookie').split(';')[0]
const get=path=>run(fn,path,{headers:{cookie}})
globalThis.location={origin:host,href:host+'/'}
globalThis.fetch=(url,opts={})=>{
  const p=new URL(url,host).pathname
  if(/^\/sealed\/[a-f0-9]{64}\.dat$/.test(p)) return new Response(readFileSync('dist/client'+p))
  return get(p)
}
const homepage=await (await get('/')).text()
assert(homepage.includes('Download '+releases[0].label))
assert(homepage.includes('#download/eclipse-strait'))
assert.match(await (await get('/units/')).text(),/id="sprite"/)
for(const p of ['/session','/units/book.js','/art/eclipse-strait.png','/app.css','/updates.js'])assert.equal((await get(p)).status,200,p)
for(const p of ['/config.json','/dist/server/config.json','/.env','/archive/index.html','/netlify.toml','/not-a-route'])assert.equal((await get(p)).status,404,p)
for (const r of [battleground,releases[0]]){
  const file=await assemble(r.id,r.bytes,new AbortController().signal,()=>{})
  assert.equal(createHash('sha256').update(file.data).digest('hex'),file.m.sha256)
  assert(packaged(file,true).name.endsWith('.zip'))
}
console.log('Netlify gateway, login, URLs, private files, latest release and map verified.')
