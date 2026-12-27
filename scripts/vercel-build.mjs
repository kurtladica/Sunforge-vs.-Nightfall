import { randomBytes } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { compile } from './build.mjs'

// The optional manual source ZIP ships gzip-compressed blocks to reduce upload size.
const root = 'archive/stash/'
for (const name of readdirSync(root)) {
  if (!/^[0-9a-f]{24}\.bin\.gz$/.test(name)) continue
  writeFileSync(root+name.slice(0,-3), gunzipSync(readFileSync(root+name),{maxOutputLength:4_194_304}))
}

// Never put build keys, the worker, or editable source in the public output.
const key = randomBytes(32).toString('base64')
compile(key, 'dist', {vercel:true})
writeFileSync('dist/server/config.json', JSON.stringify({ARCHIVE_KEY:key}), {mode:0o600})
const names = readdirSync('dist/client',{recursive:true})
if (!names.includes('sealed') || names.some(p=>p!=='sealed' && !/^sealed\/[0-9a-f]{64}\.dat$/.test(p))) {
  throw Error('Unexpected public files')
}
