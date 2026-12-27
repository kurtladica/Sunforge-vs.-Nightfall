import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const mac = (key, string) => createHmac('sha256',key).update(string).digest()

// No account headers or persistent DB are assumed on Vercel. All instances of
// the same build can verify the same signed session without an external service.
export function access(password, master) {
  if (!password || password.length>256) return null
  const root = Buffer.from(master, 'base64')
  const expected = mac(root, 'login\0'+password)
  const signingKey = mac(root, 'sessions\0'+password)
  const attempts = new Map()
  const sign = (req, payload) => mac(signingKey, new URL(req.url).origin+'\0'+payload)
  return {
    login(req,candidate,now,lifetime) {
      const address = req.headers.get('x-real-ip') || 'local'
      for (const [key, entry] of attempts) if (entry.until<=now) attempts.delete(key)
      const entry = attempts.get(address)||{count:0,until:now+300}
      if (entry.count>=5 || (attempts.size>=4096 && !attempts.has(address))) return {blocked:true}
      if (!timingSafeEqual(mac(root,'login\0'+candidate),expected)) {
        entry.count++
        attempts.set(address,entry)
        return {}
      }
      attempts.delete(address)
      const payload = (now+lifetime)+'.'+randomBytes(16).toString('hex')
      return {token:payload+'.'+sign(req,payload).toString('hex')}
    },
    read(req,cookieName,now) {
      const token=(req.headers.get('cookie')||'').split(/;\s*/)
        .find(p=>p.startsWith(cookieName+'='))?.slice(cookieName.length+1)
      if (!/^\d{10}\.[0-9a-f]{32}\.[0-9a-f]{64}$/.test(token||'')) return null
      const [end,nonce,sig]=token.split('.')
      if (Number(end)<=now || !timingSafeEqual(sign(req,end+'.'+nonce),Buffer.from(sig,'hex'))) return null
      return {expires:Number(end)}
    }
  }
}
