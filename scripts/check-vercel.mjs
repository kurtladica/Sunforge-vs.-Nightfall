import {strict as assert} from 'node:assert'
import {createHash,randomBytes} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {releases} from '../site/releases.js'
import {access} from './vercel-auth.mjs'
import {releaseLinks} from '../site/release-files.js'
import {loadPreview} from '../site/downloads.js'
import './vercel-build.mjs'

const origin='https://testing.example'
const start=async variant=>(await import('../api/archive.js?'+variant)).default
const send=(app,path,options={})=>app.fetch(new Request(new URL(path,origin),options))
const post=(app,path,password,site=origin,ip='192.0.2.1')=>send(app,path,{
  method:'POST',headers:{origin:site,'x-real-ip':ip},body:new URLSearchParams({password,next:'/units'})
})
delete process.env.ADMIN_PASSWORD
const locked=await start('locked')
assert.equal((await send(locked,'/')).status,503)
const password=process.env.ADMIN_PASSWORD=randomBytes(23).toString('base64')+'#'
const app=await start('instance1')
const other=await start('instance2')
const GET=(path,cookie='')=>send(app,path,{headers:{cookie}})
assert.match(await (await GET('/api/archive?resource=index.html')).text(),/Admin password/)
assert.equal(JSON.parse(readFileSync('vercel.json','utf8')).trailingSlash,false)
assert.match(await (await GET('/units')).text(),/name="next" value="\/units"/)
for(const path of ['/roster.json','/stash/3.6.json','/stash/3.9.1.json','/units/book.js','/api/archive?resource=app.js','/portraits/drownking.png']){
  assert.equal((await GET(path)).status,401)
}
assert.equal((await post(app,'/unlock',password,'https://elsewhere.example')).status,403)
for(let i=0;i<5;i++)assert.equal((await post(app,'/unlock','bad')).status,401)
assert.equal((await post(app,'/unlock',password)).status,429)
const ok=await post(app,'/api/archive?resource=unlock',password,origin,'192.0.2.2')
assert.equal(ok.status,303)
assert.equal(ok.headers.get('location'),'/units')
const field=ok.headers.get('set-cookie')
assert.match(field,/Secure; HttpOnly; SameSite=Strict; Max-Age=14400/)
const cookie=field.split(';')[0]
assert.equal((await send(other,'/session',{headers:{cookie}})).status,200)
assert.equal((await GET('/session',cookie+'1')).status,401)
assert.equal((await other.fetch(new Request('https://another.example/session',{headers:{cookie}}))).status,401)
const home=await (await GET('/',cookie)).text()
assert(home.includes('Download '+releases[0].label))
assert.equal(home.split('href="#download/'+releases[0].id+'"').length-1,2)
assert.equal(home.match(/href="\/units"/g)?.length,2)
for(const path of ['/units','/units/','/units/index.html','/api/archive?resource=units']){
  const page=await (await GET(path,cookie)).text()
  assert.match(page,/id="sprite"/)
  assert.match(page,/href="\/units" class="active"/)
}
for(const file of ['book.js','book.css']){
  const asset=await GET('/api/archive?resource=units%2F'+file,cookie)
  assert.equal(asset.status,200)
  assert.match(asset.headers.get('content-type'),file.endsWith('.js')?/javascript/:/css/)
}
for(const file of ['/.env','/worker/index.js','/archive/index.html','/dist/server/index.js','/dist/server/config.json','/server/config.json']){
  assert.equal((await GET(file,cookie)).status,404)
}
const {ARCHIVE_KEY}=JSON.parse(readFileSync('dist/server/config.json','utf8'))
const login=access(password,ARCHIVE_KEY)
const req=new Request(origin,{headers:{cookie}})
assert.equal(login.read(req,'__Host-sunforge',Math.floor(Date.now()/1000)+14401),null)
const output=readdirSync('dist/client',{recursive:true})
assert(output.every(f=>f==='sealed'||/^sealed\/[0-9a-f]{64}\.dat$/.test(f)))
globalThis.location={origin,href:origin+'/',replace:()=>assert.fail('Unexpected expiry')}
globalThis.fetch=async url=>{
  const path=new URL(url,origin).pathname
  if(path.startsWith('/sealed/')){
    assert(output.includes(path.slice(1)))
    return new Response(readFileSync('dist/client'+path))
  }
  const response=await GET('/api/archive?resource='+path.slice(1),cookie)
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  return response
}
assert(releaseLinks('3.6').mod.endsWith('/v3.6/Sunforge-Nightfall-v3.6.rwmod'))
assert(releaseLinks('3.9.1').zip.endsWith('/v3.9.1/Sunforge-Nightfall-v3.9.1.zip'))
assert.equal((await GET('/stash/3.6.json',cookie)).status,404)
const preview=await loadPreview(new AbortController().signal,()=>{})
assert.equal(createHash('sha256').update(preview.data).digest('hex'),preview.m.sha256)
const bye=await send(app,'/lock',{method:'POST',headers:{origin,cookie}})
assert.match(bye.headers.get('set-cookie'),/Max-Age=0/)
process.env.ADMIN_PASSWORD=randomBytes(24).toString('hex')
assert.equal((await send(await start('rotated'),'/session',{headers:{cookie}})).status,401)
console.log('Vercel handler verified. Protected routes, forms, independent instances, expiry, rotation, release links and preview passed.')
