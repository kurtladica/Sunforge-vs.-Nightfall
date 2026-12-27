import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {compile} from './build.mjs'
import {openDatabase,secrets} from './local.mjs'

const managed=process.env.SITES_MANAGED_LINUX_CONTAINER==='1'
const env={DB:openDatabase(),...secrets(process.env.PREVIEW_PASSWORD||crypto.randomUUID())}
const directory='.sites-runtime/preview'
compile(env.ARCHIVE_KEY,directory)
const worker=(await import('../'+directory+'/server/index.js')).default
const port=Number(process.env.PORT||process.argv[process.argv.indexOf('--port')+1])||5173
createServer(async(req,res)=>{
  try{
    const proto=req.headers['x-forwarded-proto']?.split(',')[0]||'http'
    const origin=proto+'://'+req.headers.host
    const url=new URL(req.url,origin)
    if(/^\/sealed\/[a-f0-9]{64}\.dat$/.test(url.pathname)){
      const file=await readFile(directory+'/client'+url.pathname)
      res.writeHead(200,{'Content-Type':'application/octet-stream'});res.end(file);return
    }
    const options={method:req.method,headers:req.headers}
    if(req.method==='POST'){options.body=req;options.duplex='half'}
    const response=await worker.fetch(new Request(url,options),env)
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))
  }catch{res.writeHead(404);res.end()}
}).listen(port,managed?'0.0.0.0':'127.0.0.1',()=>console.log('Preview listening on port '+port))
