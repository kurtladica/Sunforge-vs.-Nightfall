import { readFileSync, mkdirSync, rmSync, readdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { createHash, createHmac, createCipheriv, randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { extname } from 'node:path'
import { once } from 'node:events'
import { createInterface } from 'node:readline'

const formats={
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.json':'application/json',
  '.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml','.woff':'font/woff',
  '.png':'image/png','.webp':'image/webp'
}
export function compile(secret, out='dist', {vercel=false, binding='ARCHIVE_KEY'}={}){
  if(!/^ARCHIVE_KEY(?:_[AB])?$/.test(binding))throw Error('Unexpected key binding')
  const master=Buffer.from(secret,'base64')
  if(master.length!==32)throw Error('ARCHIVE_KEY must be 32 random bytes in base64.')
  if(!['dist','.sites-runtime/preview','.sites-runtime/test'].includes(out))throw Error('Invalid output path.')
  const files={}, sealed={}
  rmSync(out,{recursive:true,force:true})
  for(const d of ['server','.openai','client/sealed'])mkdirSync(out+'/'+d,{recursive:true})
  if(!vercel)copyFileSync('.openai/hosting.json',out+'/.openai/hosting.json')
  const add=(src,name)=>{
    const bytes=readFileSync(src)
    if(/^\/stash\/[0-9a-f]{24}\.bin$/.test(name)){
      const nonce=randomBytes(12)
      const subkey=createHmac('sha256',master).update(name).digest()
      const aes=createCipheriv('aes-256-gcm',subkey,nonce)
      aes.setAAD(Buffer.from(name))
      const block=Buffer.concat([nonce,aes.update(bytes),aes.final(),aes.getAuthTag()])
      const object='/sealed/'+createHash('sha256').update(block).digest('hex')+'.dat'
      writeFileSync(out+'/client'+object,block)
      sealed[name]=object
      return
    }
    const ext=extname(name)
    if(!formats[ext])throw Error('Unexpected source file '+name)
    const binary=['.png','.webp','.woff'].includes(ext)
    files[name]=[formats[ext],bytes.toString(binary?'base64':'utf8'),binary]
  }
  for(const entry of readdirSync('archive',{recursive:true,withFileTypes:true})){
    if(entry.isDirectory())continue
    if(vercel && /^[0-9a-f]{24}\.bin\.gz$/.test(entry.name))continue
    if(!entry.isFile())throw Error('Irregular input')
    const src=entry.parentPath+'/'+entry.name
    const name=src.slice('archive'.length)
    if(name!=='/_headers')add(src,name)
  }
  for(const suffix of ['html','js','css'])add('worker/gate.'+suffix,'/gate.'+suffix)
  if(!files['/index.html']||!files['/units/index.html']||!Object.keys(sealed).length)throw Error('Incomplete archive')
  const worker=readFileSync('worker/index.js','utf8').replaceAll('env.ARCHIVE_KEY','env.'+binding)+'\nconst FILES='+JSON.stringify(files)+'\nconst SEALED='+JSON.stringify(sealed)+'\n'
  if(worker.includes(secret))throw Error('Build contains a secret')
  writeFileSync(out+'/server/index.js',worker)
  console.log('Built protected archive with',Object.keys(sealed).length,'encrypted blocks.')
}
export async function hiddenInput(){
  const lines=createInterface({input:process.stdin,terminal:false})
  console.log('Waiting for private input')
  const [line]=await once(lines,'line')
  lines.close()
  process.stdin.pause()
  return line
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const binding=process.argv[2]||'ARCHIVE_KEY'
  const key=process.env[binding]||await hiddenInput()
  compile(key,'dist',{binding})
}
