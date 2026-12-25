import express from 'express'
import {resolve} from 'node:path'
import {MongoClient} from 'mongodb'
import {prepare,store} from '../server/db.js'
import {launchReplica} from '../server/local-replica.js'
import {server} from '../server/http.js'
import {seed} from '../server/seed.js'

export default async function setup(){
 const replica=await launchReplica()
 const url=replica.getUri('shiftnear_test')
 const client=await MongoClient.connect(url)
 const db=store(client,{demo:true,now:new Date('2026-12-25T08:00:00+05:30')})
 await prepare(db.db)
 await seed(db)
 process.env.PLAYWRIGHT_MONGO=url
 const {app,close}=server(db)
 const host=express()
 host.use((req,res,next)=>req.path.startsWith('/api/')?app(req,res,next):next())
 host.use(express.static('dist'))
 host.get('/{*rest}',(_,res)=>res.sendFile(resolve('dist/index.html')))
 const http=host.listen(4278,'127.0.0.1')
 await new Promise<void>((ok,fail)=>{http.once('listening',ok);http.once('error',fail)})
 return async()=>{
  await close()
  http.closeAllConnections()
  await new Promise<void>(done=>http.close(()=>done()))
  await client.close()
  await replica.stop()
 }
}
