// Request a new per-block grant through the signed-in Worker before reading data.
// Only the ciphertext is cacheable. The decryption key is never put in storage.
export async function privateFetch(url,options={}) {
  const path=new URL(url,location.href)
  if(path.origin!==location.origin)throw Error('Unexpected source')
  const grant=await fetch(path,{...options,cache:'no-store',credentials:'same-origin'})
  if(grant.status===401)location.replace('/')
  if(!grant.ok || !path.pathname.endsWith('.bin'))return grant
  const {object,key}=await grant.json()
  if(!/^\/sealed\/[0-9a-f]{64}\.dat$/.test(object))throw Error('Invalid block')
  const ciphertext=await fetch(object,{credentials:'same-origin',signal:options.signal,cache:options.cache})
  if(!ciphertext.ok)throw Error('Block unavailable')
  const bytes=new Uint8Array(await ciphertext.arrayBuffer())
  const aes=await crypto.subtle.importKey('raw',Uint8Array.from(atob(key),x=>x.charCodeAt(0)),'AES-GCM',false,['decrypt'])
  const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),
    additionalData:new TextEncoder().encode(path.pathname)},aes,bytes.subarray(12))
  options.signal?.throwIfAborted()
  return new Response(data,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'no-store'}})
}
