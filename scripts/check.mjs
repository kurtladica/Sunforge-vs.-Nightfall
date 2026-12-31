import {readFileSync,readdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {createHash,randomBytes} from 'node:crypto'
import {compile} from './build.mjs'
import {pathToFileURL} from 'node:url'
import {openDatabase,secrets} from './local.mjs'
import {releaseLinks} from '../site/release-files.js'
import {loadPreview} from '../site/downloads.js'
import {privateFetch} from '../site/private.js'
import {releases,battleground} from '../site/releases.js'

export async function check(password,config,out){
  const env={...config,DB:openDatabase()}
  compile(env.ARCHIVE_KEY,out)
  const script=readFileSync(out+'/server/index.js','utf8')
  for(const secret of [password,...Object.values(config)])if(script.includes(secret))throw Error('Check secret handling')
  const worker=(await import('../'+out+'/server/index.js')).default
  const origin='https://archive.test'
  const send=(path,options={},settings=env)=>worker.fetch(new Request(new URL(path,origin),options),settings)
  const post=(path,body,cookie='',site=origin)=>send(path,{method:'POST',headers:{origin:site,cookie},body:new URLSearchParams(body)})
  const login=(pw,next)=>post('/unlock',{password:pw,next})
  const read=(path,cookie='')=>send(path,{headers:{cookie}})
  const home=await read('/')
  assert.match(await home.text(),/Admin password/)
  assert.match(await (await read('/units/')).text(),/Admin password/)
  assert.equal((await send('/',{},{})).status,503)
  const blockFiles=readdirSync('site/media').filter(n=>n.endsWith('.bin'))
  const sample='/media/'+blockFiles[0]
  for(const path of ['/roster.json','/session','/units/book.js','/app.js','/stash/3.6.json','/stash/3.9.1.json','/stash/4.3.json','/art/field.webp','/media/tidewing-preview.json','/portraits/crownfire.png',sample]){
    assert.equal((await read(path)).status,401)
    assert.equal((await send(path,{method:'HEAD'})).status,401)
  }
  assert.equal((await post('/unlock',{},'','https://unrelated.test')).status,403)
  assert.equal((await login('')).status,400)
  for(let k=0;k<5;k++)assert.equal((await login('unrelated')).status,401)
  assert.equal((await login(password)).status,429)
  env.DB.sql.exec('UPDATE archive_attempts SET reset_at=0')
  const ok=await login(password,'/units/')
  assert.equal(ok.status,303)
  assert.equal(ok.headers.get('location'),'/units')
  const field=ok.headers.get('set-cookie')
  for(const flag of ['HttpOnly','Secure','Partitioned','Max-Age=14400'])assert(field.includes(flag))
  const cookie=field.split(';')[0]
  const index=await (await read('/',cookie)).text()
  assert.match(index,/id="brand-title"/)
  assert.match(index,/media-src blob:/)
  const entries=[...index.matchAll(/data-faction="([^"]+)" data-kind="([^"]+)"/g)]
  const troops=entries.filter(([,side,kind])=>!['Bosses','Buildings','Forms'].includes(kind))
  for(const side of ['Sunforge','Nightfall'])assert.equal(troops.filter(row=>row[1]===side).length,56)
  for(const [kind,count] of [['Bosses',6],['Forms',4],['Buildings',26]]) {
    assert.equal(entries.filter(row=>row[2]===kind).length,count)
  }
  const previews=[...index.matchAll(/<img src="(\/art\/maps\/[^"]+\.webp)"/g)].map(row=>row[1])
  assert.equal(new Set(previews).size,6)
  for(const asset of [...previews,'/art/field.webp']) {
    assert.equal((await read(asset)).status,401)
    assert.equal((await read(asset,cookie)).headers.get('content-type'),'image/webp')
  }
  assert.match(await (await read('/units/',cookie)).text(),/id="sprite"/)
  assert.equal((await send('/session',{headers:{cookie,'oai-authenticated-user-id':'different'}})).status,401)
  assert.equal((await read('/session',cookie)).status,200)
  assert.equal((await read('/session',cookie+'x')).status,401)
  assert.equal((await read('/.env',cookie)).status,404)
  assert.equal((await read('/worker/index.js',cookie)).status,404)
  const sealed=readdirSync(out+'/client/sealed')
  assert.equal(blockFiles.length,sealed.length)
  assert.deepEqual(readdirSync(out+'/client'),['sealed'])
  assert(sealed.every(p=>/^[a-f0-9]{64}\.dat$/.test(p)))
  globalThis.location={origin,href:origin+'/',replace:()=>{throw Error('Unexpected session expiry')}}
  globalThis.fetch=async(url,opts={})=>{
    const path=new URL(url,origin).pathname
    if(path.startsWith('/sealed/')){
      assert(sealed.includes(path.slice(8)))
      return new Response(readFileSync(out+'/client'+path))
    }
    const r=await send(path,{...opts,headers:{cookie}})
    assert.equal(r.headers.get('cache-control'),'private, no-store')
    return r
  }
  for(const file of blockFiles){
    const response=await privateFetch('/media/'+file)
    assert(Buffer.from(await response.arrayBuffer()).equals(readFileSync('site/media/'+file)))
  }
  console.log('Sign-in, direct links, account binding, cooldown, cookies and encrypted blocks verified.')
  const catalog=[battleground,...releases]
  assert.equal(releases.length,25)
  const paths=new Set()
  const page=await (await read('/release-files.js',cookie)).text()
  assert.equal(page,readFileSync('site/release-files.js','utf8'))
  const homeScript=await (await read('/app.js',cookie)).text()
  assert.match(homeScript,/take.href=zip\?links.zip:links.mod/)
  assert.match(index,/GitHub Releases/)
  assert(index.includes('https://github.com/kurtladica/Sunforge-vs.-Nightfall/releases"'))
  assert((await (await read('/gate.js')).text()).includes('requested-release'))
  assert(homeScript.includes("sessionStorage.getItem('requested-release')"))
  assert(homeScript.includes("history.replaceState(null,'',requested)"))
  assert.throws(()=>releaseLinks('../'),/Unknown/)
  for(const release of catalog){
    const {mod,zip,page}=releaseLinks(release.id)
    const tag=release.id==='original'?'original':release.id==='eclipse-strait'?'v3.9.1':'v'+release.id
    const prefix='https://github.com/kurtladica/Sunforge-vs.-Nightfall/releases/'
    assert.equal(page,prefix+'tag/'+tag)
    assert(mod.startsWith(prefix+'download/'+tag+'/'))
    assert(mod.endsWith('.rwmod'))
    assert.equal(zip,mod.replace(/\.rwmod$/,'.zip'))
    paths.add(mod);paths.add(zip)
    assert.equal((await read('/stash/'+release.id+'.json',cookie)).status,404)
  }
  assert.equal(paths.size,52)
  assert(index.includes('/releases/download/v4.3/Shattered-Crowns-Maps.rwmod'))
  const movie=await loadPreview(new AbortController().signal,()=>{})
  assert.equal(createHash('sha256').update(movie.data).digest('hex'),movie.m.sha256)
  console.log('Verified Tidewing preview, field guide, six maps and all four 4.x releases.')
  const book=await (await privateFetch('/roster.json')).json()
  assert.equal(book.roster.length,95)
  for(const row of book.roster){
    const res=await read('/portraits/'+row.id+'.png',cookie)
    assert.equal(res.status,200)
  }
  const lock=await post('/lock',{},cookie)
  assert.equal(lock.status,303)
  assert.equal((await read(sample,cookie)).status,401)
  const loggedIn=await login(password,'https://unrelated.test/')
  assert.equal(loggedIn.headers.get('location'),'/')
  env.DB.sql.exec('UPDATE archive_sessions SET expires=0')
  assert.equal((await read('/session',loggedIn.headers.get('set-cookie').split(';')[0])).status,401)
  console.log('Checked all releases, Eclipse Strait, 95 entries, logout and expiry.')
  env.DB.sql.close()
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const password=randomBytes(14).toString('base64')+'#'
  await check(password,secrets(password),'.sites-runtime/test')
}
