// Only ciphertext lives under dist/client. The function gates every other path.
import {readFileSync} from 'node:fs'
import worker from '../../dist/server/index.js'
import {access} from '../../scripts/vercel-auth.mjs'

export const config = { path: '/*', preferStatic: true, excludedPath: '/sealed/*' }

const {ARCHIVE_KEY}=JSON.parse(readFileSync('dist/server/config.json','utf8'))
const AUTH=access(process.env.ADMIN_PASSWORD,ARCHIVE_KEY)
const owner='https://sunforge-nightfall.palawan-3494.chatgpt.site'
const pages=new Set(['/','/index.html','/units','/units/','/units/index.html'])

// An unconfigured Netlify deployment is a gateway to the owner-only Site.
// Never ask for a password until an independent Netlify password is set.
function gateway(path,head){
  const units=path.startsWith('/units')
  const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sunforge vs Nightfall · Private archive</title>
<link rel="icon" href="/art/sigil.svg"><link rel="stylesheet" href="/gate.css"></head>
<body><main><div class="seal"><img src="/art/sigil.svg" width="60" height="60" alt=""><span>Private archive</span></div>
<h1>Sunforge <span>vs</span> <strong>Nightfall</strong></h1>
<p>Continue with the owner’s ChatGPT account.</p>
<a class="open" href="${owner}${units?'/units':'/'}">Open ${units?'encyclopedia':'private archive'}</a></main></body></html>`
  return new Response(head?null:html,{headers:{
    'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
    'Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'self'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'",
    'X-Robots-Tag':'noindex, nofollow, noarchive','Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff'
  }})
}

export default async function archive(request,context){
  const path=new URL(request.url).pathname
  if(!AUTH){
    if(request.method==='GET'||request.method==='HEAD'){
      if(pages.has(path))return gateway(path,request.method==='HEAD')
      if(['/gate.css','/art/sigil.svg','/art/duel.webp','/fonts/crown.woff','/fonts/sans.woff','/fonts/strong.woff'].includes(path))
        return worker.fetch(request,{})
    }
    return new Response(null,{status:401,headers:{'Cache-Control':'private, no-store'}})
  }
  // Use the platform's client IP for throttling, never a visitor-supplied header.
  const headers=new Headers(request.headers)
  headers.set('x-real-ip',context?.ip||'unknown')
  return worker.fetch(new Request(request,{headers}),{AUTH,ARCHIVE_KEY})
}
