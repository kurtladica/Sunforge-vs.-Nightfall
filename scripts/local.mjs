import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { randomBytes, pbkdf2Sync, createHmac } from 'node:crypto'

// Local-only adapter for the same prepared SQL that runs on D1 in production.
export function openDatabase(){
  const sql=new DatabaseSync(':memory:')
  for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()){
    sql.exec(readFileSync('drizzle/'+file,'utf8'))
  }
  return {
    sql,
    prepare(query){
      const stmt=sql.prepare(query)
      return {bind(...args){
        const params=Object.fromEntries(args.map((x,i)=>['?'+(i+1),x]))
        return {first:async()=>stmt.get(params)||null,run:async()=>stmt.run(params)}
      }}
    },
    async batch(statements){
      sql.exec('BEGIN')
      try{for(const stmt of statements)await stmt.run();sql.exec('COMMIT')}
      catch(e){sql.exec('ROLLBACK');throw e}
    }
  }
}
export function secrets(password){
  if(!password)throw Error('Empty password')
  const salt=randomBytes(16),pepper=randomBytes(32)
  const derived=pbkdf2Sync(password,salt,100000,32,'sha256')
  const verifier=createHmac('sha256',pepper).update(derived).digest('base64')
  return {ADMIN_VERIFIER:salt.toString('base64')+'.'+verifier,ADMIN_PEPPER:pepper.toString('base64'),
    ARCHIVE_KEY:randomBytes(32).toString('base64')}
}
