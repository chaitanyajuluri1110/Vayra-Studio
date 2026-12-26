// Prepare dist/server/worker.json for a public Cloudflare deployment.
import {readFileSync,writeFileSync} from 'node:fs'
const [name,id]=process.argv.slice(2)
if (!/^[a-z][a-z0-9-]{2,49}$/.test(name||'')||!/^[a-f0-9-]{36}$/.test(id||'')||/^0{8}-0{4}/.test(id))throw Error('Usage: node scripts/worker-config.mjs WORKER_NAME D1_DATABASE_ID')
const config=JSON.parse(readFileSync('dist/server/wrangler.json','utf8'))
const manifest=JSON.parse(readFileSync('.openai/hosting.json','utf8'))
if(!manifest.publicDemo && !manifest.standalone)throw Error('Use a public demo or standalone source deployment.')
const {main,compatibility_flags,compatibility_date,no_bundle,assets,rules}=config
const worker={name,main,compatibility_flags,compatibility_date,no_bundle,assets,rules,d1_databases:[{binding:'DB',database_id:id,database_name:name+'-db',migrations_dir:'../../drizzle'}]}
writeFileSync('dist/server/worker.json',JSON.stringify(worker,null,2))
console.log('Worker configuration prepared. Configure secrets on the server before use.')

