"""Append verified game releases to the private download archive. No network access."""
import argparse, base64, hashlib, io, json, re, struct, zipfile
from pathlib import Path
from collections import defaultdict
from html import escape

root = Path(__file__).resolve().parents[1] / 'archive'
stash = root / 'stash'
HASH = lambda b: hashlib.sha256(b).hexdigest()
def check(ok, reason):
    if not ok:
        raise ValueError(reason)

def metadata(path):
    raw = path.read_bytes()
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        check(sum(i.file_size for i in z.infolist()) < 800_000_000, 'unpacked size limit')
        check(z.testzip() is None and len(z.namelist()) == len(set(z.namelist())), 'bad archive')
        for i in z.infolist():
            name = i.filename.replace('\\','/')
            check(not name.startswith('/') and '..' not in name.split('/') and ':' not in name, 'unsafe member')
            if name.lower().endswith('.ini'):
                check(not re.search(rb'(?im)^\s*areaExpandTime\s*[:=]\s*[.0-9]+s\b', z.read(i)), 'invalid areaExpandTime')
        text = z.read('mod-info.txt').decode('utf-8-sig')
        title = re.search(r'(?im)^title\s*:\s*(.+)$',text)[1].strip()
        if path.name=='Eclipse-Strait.rwmod':
            check(title.startswith('Eclipse Strait') and any(n.endswith('.tmx') for n in z.namelist()),'map metadata')
            return 'eclipse-strait',raw,'Eclipse Strait',''
        match = re.fullmatch(r'Sunforge vs Nightfall\s*-\s*v?(\d+\.\d+(?:\.\d+)?)\s*\|\s*(.+)',title)
        check(match and path.name==f'Sunforge-Nightfall-v{match[1]}.rwmod', 'version and file must match')
        check(match[1]!='3.9', 'superseded by the 3.9.1 loading fix')
        desc = re.search(r'(?im)^description\s*:\s*(.+)$',text)[1].strip()
        return match[1],raw,match[2].strip(),desc

def entries(raw):
    # Reuse compressed payloads, including those that straddle several old blocks.
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        for e in sorted(z.infolist(),key=lambda i:i.header_offset):
            if e.compress_size<128: continue
            h=e.header_offset
            x=h+30+sum(struct.unpack_from('<HH',raw,h+26))
            y=x+e.compress_size
            yield x,y,HASH(raw[x:y])

def index_previous(index, filename):
    m=json.loads(filename.read_text())
    raw=bytearray(m['bytes'])
    ranges=[]
    for name,n,ops in m['parts']:
        block=(stash/name).read_bytes()
        check(len(block)==n and HASH(block)[:24]==name[:-4],name)
        for start,size,dest in ops:
            raw[dest:dest+size]=block[start:start+size]
            ranges.append((dest,dest+size,name,start))
    check(HASH(raw)==m['sha256'],filename.name)
    ranges.sort()
    k=0
    for x,y,digest in entries(raw):
        if digest in index: continue
        while ranges[k][1]<=x: k+=1
        a=k
        parts=[]
        while a<len(ranges) and ranges[a][0]<y:
            left,right,name,start=ranges[a]
            at=max(x,left)
            parts.append((name,start+at-left,min(y,right)-at,at-x))
            a+=1
        check(sum(t[2] for t in parts)==y-x,'gap')
        index[digest]=parts

def store(raw,filename,version,index):
    ops=defaultdict(list)
    new=bytearray()
    pieces=[]
    def flush():
        if not new:return
        key=HASH(new)[:24]+'.bin'
        path=stash/key
        if path.exists():check(path.read_bytes()==new,'block collision')
        else:path.write_bytes(new)
        ops[key].extend(pieces)
        new.clear()
        pieces.clear()
    def append(x,y):
        # Keep individual blocks small enough for mobile and the repository API.
        limit=700_000
        while x<y:
            take=min(y-x,limit-len(new))
            pieces.append((len(new),take,x))
            new.extend(raw[x:x+take])
            x+=take
            if len(new)==limit:flush()
    pos=0
    for x,y,digest in entries(raw):
        if digest not in index:continue
        append(pos,x)
        for name,start,size,relative in index[digest]:
            ops[name].append((start,size,relative+x))
        pos=y
    append(pos,len(raw))
    flush()
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w') as z:
        z.writestr(zipfile.ZipInfo(filename,(2026,1,1,0,0,0)),raw)
    data=buf.getvalue()
    i=data.index(raw[:96])
    check(data[i:i+len(raw)]==raw,'wrapper')
    wrap=[base64.b64encode(p).decode() for p in (data[:i],data[i+len(raw):])]
    record=dict(filename=filename,bytes=len(raw),sha256=HASH(raw),zip=wrap,
                parts=[[name,(stash/name).stat().st_size,v] for name,v in ops.items()])
    path=stash/(version+'.json')
    path.write_text(json.dumps(record,separators=(',',':'))+'\n')
    return path

def catalog(version,title,desc,size):
    if version=='eclipse-strait':return
    target=root/'updates.js'
    prefix='export const updates='
    rows=json.loads(target.read_text().strip()[len(prefix):-1]) if target.exists() else []
    summary,detail={
      '3.7':('Two naval titans join the fleets.', 'Upgrade Sunforge Harbor or Drowned Shipyard to tier 3. Recruit Dawnspire or Gravetide for 11,500 credits.'),
      '3.8':('Larger fleets, shipyards, mines and coastal defenses.', 'Build a tier 3 port to train either naval titan. High Tide enlarges naval builders and gives both armies larger defensive structures.')
    }.get(version,(desc.split('. ')[0][:160],desc))
    rows.append([version,escape(title),escape(summary),escape(detail),size])
    rows.sort(key=lambda r:tuple(map(int,r[0].split('.'))),reverse=True)
    target.write_text(prefix+json.dumps(rows,ensure_ascii=False,indent=2)+';\n')
    ids=[p.stem for p in stash.glob('*.json') if re.fullmatch(r'\d+\.\d+(?:\.\d+)?',p.stem)]
    latest=max(ids,key=lambda v:tuple(map(int,v.split('.'))))
    for p in [root/'index.html',root/'units/index.html']:
        s=p.read_text()
        s=re.sub(r'#download/[0-9.]+','#download/'+latest,s)
        s=re.sub(r'Download v[0-9.]+','Download v'+latest,s)
        s=re.sub(r'\b\d+ releases\b',str(len(ids)+1)+' releases',s)
        if version==latest:
            s=re.sub(r'(<p class="req">).*?(<span></span> )\d+\.\d+ MB',
                     lambda m:m[1]+escape(title)+' '+m[2]+f'{size/1000000:.1f} MB',s)
        p.write_text(s)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('packages',nargs='+',type=Path)
    args=parser.parse_args()
    index={}
    for p in args.packages:
        version,raw,title,desc=metadata(p)
        file=stash/(version+'.json')
        if file.exists():
            check(json.loads(file.read_text())['sha256']==HASH(raw),'conflicting release '+version)
            print('Already archived',version)
            continue
        if not index:
            for old in sorted(stash.glob('*.json'),reverse=True):index_previous(index,old)
        path=store(raw,p.name,version,index)
        index_previous(index,path)
        catalog(version,title,desc,len(raw))
        print('Added',version,HASH(raw))
