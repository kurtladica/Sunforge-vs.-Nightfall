import {privateFetch} from './private.js';
// The private preview still streams from this site. Mod files are GitHub attachments.
export async function loadPreview(signal,report,get=privateFetch) {
  const read=async (url,len)=>{
    for(let i=0;i<3;i++){
      signal.throwIfAborted();
      try {
        const request=new AbortController();
        const stop=()=>request.abort();
        signal.addEventListener('abort',stop,{once:true});
        const timeout=setTimeout(stop,60000);
        try{
          const res=await get('media/'+url,{signal:request.signal,cache:i?'reload':'default',credentials:'same-origin'});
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
  const m=await read('tidewing-preview.json');
  if(m.bytes!==10792776 || m.filename!=='Tidewing-Preview.mp4') throw new Error('Unexpected preview');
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
