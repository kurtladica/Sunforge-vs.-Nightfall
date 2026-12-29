import {privateFetch} from './private.js';
// Each release is a byte map. Reused sprites and music have a single immutable copy.
export async function assemble(version,size,signal,report,get=privateFetch) {
  const preview=version==='tidewing-preview';
  if(!preview&&!/^(original|eclipse-strait|\d+\.\d+(?:\.\d+)?)$/.test(version)) throw new Error('Unknown version');
  const read=async (url,len)=>{
    for(let i=0;i<3;i++){
      signal.throwIfAborted();
      try {
        const request=new AbortController();
        const stop=()=>request.abort();
        signal.addEventListener('abort',stop,{once:true});
        const timeout=setTimeout(stop,60000);
        try{
          const res=await get('stash/'+url,{signal:request.signal,cache:i?'reload':'default',credentials:'same-origin'});
          if(!res.ok)throw new Error('Download failed');
          if(!len)return await res.json();
          const bytes=new Uint8Array(await res.arrayBuffer());
          if(bytes.length!==len)throw new Error('Incomplete data');
          return bytes;
        }finally{clearTimeout(timeout);signal.removeEventListener('abort',stop)}
      }catch(e){
        if(signal.aborted || i===2)throw e;
        await new Promise(r=>setTimeout(r,(i+1)*750));
      }
    }
  };
  const m=await read((preview?'media/':'')+version+'.json');
  const expected=preview?'Tidewing-Preview.mp4':version==='eclipse-strait'?'Eclipse-Strait.rwmod':version==='original'?'Sunforge-Legion.rwmod':null;
  if(m.bytes!==size||(expected ? m.filename!==expected : !/^Sunforge-[\w.-]+\.rwmod$/.test(m.filename)))throw new Error('Unexpected file');
  const data=new Uint8Array(m.bytes);
  let pos=0,copied=0;
  const lane=async()=>{
    while(pos<m.parts.length) {
      const [file,length,placements]=m.parts[pos++];
      if(!/^[0-9a-f]{24}\.bin$/.test(file))throw new Error('Unexpected data');
      const part=await read(file,length);
      signal.throwIfAborted();
      for(const [from,n,offset] of placements){
        data.set(part.subarray(from,from+n),offset);
        copied+=n;
      }
      report(Math.min(.985,copied/m.bytes));
    }
  };
  await Promise.all([lane(),lane(),lane()]);
  signal.throwIfAborted();
  if(copied!==m.bytes)throw new Error('Missing files');
  if(globalThis.crypto?.subtle){
    const hash=await crypto.subtle.digest('SHA-256',data);
    const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    if(hex!==m.sha256)throw new Error('Checksum mismatch');
  }
  signal.throwIfAborted();
  report(1);
  return {m,data};
}
export function packaged({m,data},asZip){
  const decode=s=>Uint8Array.from(atob(s),v=>v.charCodeAt(0));
  const body=asZip?[decode(m.zip[0]),data,decode(m.zip[1])]:[data];
  const name=asZip?m.filename.replace(/\.rwmod$/,'.zip'):m.filename;
  return {blob:new Blob(body,{type:asZip?'application/zip':'application/octet-stream'}),name};
}
