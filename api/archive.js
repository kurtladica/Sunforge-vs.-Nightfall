import { readFileSync } from 'node:fs'
import { access } from '../scripts/vercel-auth.mjs'
import worker from '../dist/server/index.js'

const {ARCHIVE_KEY}=JSON.parse(readFileSync('dist/server/config.json','utf8'))
const AUTH=access(process.env.ADMIN_PASSWORD, ARCHIVE_KEY)

export default {
  async fetch(request) {
    if (!AUTH) return new Response('Archive locked. Set ADMIN_PASSWORD in Vercel and redeploy.', {
      status:503,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'}
    })
    const url=new URL(request.url)
    // Some runtimes retain the incoming URL, others expose the rewrite destination.
    if (url.pathname==='/api/archive' || url.pathname==='/api/archive/') {
      const name=url.searchParams.get('resource')||'index.html'
      if (!/^[a-zA-Z0-9_.\/-]+$/.test(name) || name.includes('..')) return new Response(null,{status:404})
      url.pathname='/'+name
    }
    if(url.pathname==='/units') url.pathname='/units/'
    url.search=''
    const req=new Request(url, {
      method:request.method, headers:request.headers,
      ...(request.body?{body:request.body, duplex:'half'}:{})
    })
    return worker.fetch(req,{AUTH,ARCHIVE_KEY})
  }
}
