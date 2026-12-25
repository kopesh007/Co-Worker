import { MongoClient } from 'mongodb'
import { isLocalDemo, loadEnv, localUri, prepare, store } from './db.js'
import { launchReplica } from './local-replica.js'
import { reconcileSettled } from './bookings.js'
import { server } from './http.js'
import { seed } from './seed.js'

loadEnv()
const env = process.env
const production = env.NODE_ENV==='production'
if (!env.MONGODB_URI && production) throw new Error('Set MONGODB_URI to a transaction-capable replica set with a dedicated database.')
const uri = env.MONGODB_URI || localUri
const demo = isLocalDemo(uri)
const port = Number(env.API_PORT || 4174)
const now = demo && env.DEMO_TIME ? new Date(env.DEMO_TIME) : undefined
if (now && !Number.isFinite(now.getTime())) throw new Error('Use ISO 8601 with an explicit offset for DEMO_TIME.')
const replica = env.MONGODB_URI ? null : await launchReplica(true)
const client = new MongoClient(uri,{serverSelectionTimeoutMS:10000})
const cleanup = async()=>{
  await client.close()
  await replica?.stop({doCleanup:false,force:false})
}

try {
  await client.connect()
  await prepare(client.db())
  const database = store(client,{demo,now})
  if (demo) await seed(database)
  await reconcileSettled(database)
  const {app,close} = server(database)
  const http = app.listen(port,'127.0.0.1')
  await new Promise<void>((resolve,reject)=>{
    http.once('error',reject)
    http.once('listening',resolve)
  })
  const address = http.address()
  if (address && typeof address!=='string') console.log('API listening at http://127.0.0.1:'+address.port+'/api' + (demo?' (demo)':''))
  let closing = false
  async function shutdown() {
    if (closing) return
    closing = true
    await close()
    await new Promise<void>(resolve=>http.close(()=>resolve()))
    await cleanup()
  }
  process.on('SIGINT',shutdown)
  process.on('SIGTERM',shutdown)
  process.on('message',msg=>{if (msg==='shutdown') void shutdown().then(()=>process.disconnect())})
  process.send?.(http.address())
} catch(e) {
  await cleanup()
  if ((e as {code?:string}).code==='EADDRINUSE') console.error('The API port is already in use. Stop the existing instance or set API_PORT.')
  else console.error('Startup failed. Verify the MongoDB replica set is writable, its members are reachable and MONGODB_URI names the correct database. See .env.example and docker compose up -d --wait.',(e as Error).name)
  process.exitCode=1
}
