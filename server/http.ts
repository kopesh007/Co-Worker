import { randomBytes } from 'node:crypto'
import express, { type ErrorRequestHandler, type Request, type Response, type RequestHandler } from 'express'
import cookieParser from 'cookie-parser'
import bcrypt from 'bcryptjs'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import {
  acceptSchema, loginSchema, profileSchema, registerSchema, reviewSchema, searchSchema, shiftSchema,
  type Role, type Session, type User
} from '../shared/model.js'
import { id, digest, duplicate, Problem, required, type Store } from './db.js'
import { detail, listing, mark, publish, revise, saved, search } from './shifts.js'
import { accept, stats, transition, visibleBooking } from './bookings.js'

const requestKey = z.string().regex(/^[a-zA-Z0-9_.:-]{8,128}$/)
const version = z.number().int().positive()
const reason = z.string().trim().min(1).max(500)
const phoneNumber = (phone:string) => phone.replace(/\D/g,'').slice(-10)
const lifetime = 7*24*60*60*1000

const actor = (res:Response) => required<User>(res.locals.user,'UNAUTHORIZED',401)
const protect = (role?:Role):RequestHandler => (_req,res,next)=>{
  const user = actor(res)
  if (role && user.role!==role) throw new Problem('FORBIDDEN',403)
  next()
}
const owner = protect('owner')
const worker = protect('worker')
const key = (req:Request) => requestKey.parse(req.get('Idempotency-Key'))

function events(store:Store) {
  type Listener = {user:User; res:Response; sid:string}
  const listeners = new Set<Listener>()
  // One shared change stream per process. Only minimal invalidation data leaves the server.
  const watch = store.db.watch([{$match:{
    'ns.coll':{$in:['shifts','notifications','bookings','sessions']},
    operationType:{$in:['insert','update','replace','delete']}
  }}],{fullDocument:'updateLookup'})
  watch.on('change',change=>{
    if (!('ns' in change) || !('documentKey' in change)) return
    if (change.ns.coll === 'sessions') {
      if (change.operationType==='delete') {
        for (const item of listeners) if (item.sid===String(change.documentKey._id)) item.res.end()
      }
      return
    }
    if (!('fullDocument' in change) || !change.fullDocument) return
    const row = change.fullDocument
    for (const {user,res} of listeners) {
      const allowed = change.ns.coll==='shifts' ? user.role==='worker' || user.id===row.ownerId :
        change.ns.coll==='notifications' ? row.userId===user.id : [row.workerId,row.ownerId].includes(user.id)
      if (allowed) res.write('data: '+JSON.stringify({id:row._id,version:row.version})+'\n\n')
    }
  })
  watch.on('error',()=>{
    for (const item of listeners) item.res.end()
    console.warn('Database event stream unavailable. Clients will refresh by polling.')
  })
  function subscribe(_req:Request,res:Response) {
    res.set({'Content-Type':'text/event-stream','Connection':'keep-alive','X-Accel-Buffering':'no'})
    res.flushHeaders()
    res.write('retry: 3000\n\n')
    const item = {user:actor(res),sid:res.locals.sid as string,res}
    listeners.add(item)
    const heartbeat = setInterval(async()=>{
      try {
        const exists = await store.sessions.findOne({_id:item.sid,expires:{$gt:new Date()}},{projection:{_id:1}})
        if (exists) res.write(': connected\n\n')
        else res.end()
      } catch { res.end() }
    },15000)
    res.on('close',()=>{clearInterval(heartbeat);listeners.delete(item)})
  }
  return {subscribe,close:async()=>{
    for (const item of listeners) item.res.end()
    await watch.close()
  }}
}

export function server(store:Store, options: {realtime?:boolean} = {}) {
  const app = express()
  const realtime = options.realtime !== false
  const stream = realtime ? events(store) : null
  const api = express.Router()
  const production = process.env.NODE_ENV==='production'
  const cookie = production ? '__Host-shift-session' : 'shift-session'
  const loginLimit = rateLimit({
    windowMs:15*60*1000,limit:20,skipSuccessfulRequests:true,standardHeaders:'draft-7',legacyHeaders:false,
    message:{code:'RATE_LIMITED'}
  })
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(helmet(),cookieParser(),express.json({limit:'32kb'}))
  app.use('/api',api)
  api.get('/health',async(_req,res)=>{
    await store.db.command({ping:1})
    res.json({ok:true})
  })

  async function rotate(req:Request,res:Response,user?:User) {
    if (res.locals.sid) await store.sessions.deleteOne({_id:res.locals.sid})
    const token = randomBytes(32).toString('hex')
    const csrf = randomBytes(32).toString('hex')
    const ttl = user?lifetime:60*60*1000
    await store.sessions.insertOne({_id:digest(token),csrf,expires:new Date(Date.now()+ttl),userId:user?.id})
    res.cookie(cookie,token,{
      httpOnly:true,sameSite:'lax',secure:production||req.secure||req.get('X-Forwarded-Proto')==='https',path:'/',maxAge:ttl
    })
    Object.assign(res.locals,{user,csrf})
  }
  function sessionInfo(res:Response):Session {
    return {user:res.locals.user??null,csrf:res.locals.csrf,now:store.now().toISOString(),demo:store.demo}
  }
  api.use(async(req,res,next)=>{
    res.set('Cache-Control','no-store')
    const token = req.cookies[cookie]
    const session = typeof token==='string' && token.length===64 ?
      await store.sessions.findOne({_id:digest(token),expires:{$gt:new Date()}}) : null
    if (session) {
      Object.assign(res.locals,{sid:session._id,csrf:session.csrf})
      if (session.userId) {
        const account = await store.users.findOne({_id:session.userId})
        if (account) {
          const {name,role,phone,_id} = account
          const profile = (await store.profiles.findOne({_id}))?.data
          res.locals.user = {name,role,phone,id:_id,profile}
        }
      }
    }
    if (!['GET','HEAD'].includes(req.method) && (!session || req.get('X-CSRF-Token')!==session.csrf || req.get('Sec-Fetch-Site')==='cross-site')) {
      throw new Problem('CSRF',403)
    }
    next()
  })
  api.get('/session',async(req,res)=>{
    if (!res.locals.sid) await rotate(req,res)
    res.json(sessionInfo(res))
  })
  api.post('/register',loginLimit,async(req,res)=>{
    const body = registerSchema.parse(req.body)
    const user:User = {id:id(),name:body.name,role:body.role,phone:phoneNumber(body.phone)}
    const hash = await bcrypt.hash(body.password,11)
    try {
      await store.users.insertOne({_id:user.id,name:user.name,role:user.role,phone:user.phone,hash})
    } catch(e) {
      if (duplicate(e)) throw new Problem('PHONE_EXISTS')
      throw e
    }
    await rotate(req,res,user)
    res.json(sessionInfo(res))
  })
  api.post('/login',loginLimit,async(req,res)=>{
    const body = loginSchema.parse(req.body)
    const account = await store.users.findOne({phone:phoneNumber(body.phone)})
    const good = await bcrypt.compare(body.password,account?.hash || '$2b$11$'+'x'.repeat(53))
    if (!account || !good || (body.role && account.role!==body.role)) throw new Problem('INVALID_LOGIN',401)
    const {_id,name,role,phone} = account
    const profile = (await store.profiles.findOne({_id}))?.data
    await rotate(req,res,{id:_id,name,role,phone,profile})
    res.json(sessionInfo(res))
  })
  api.post('/logout',async(req,res)=>{
    await rotate(req,res)
    res.json(sessionInfo(res))
  })
  api.put('/profile',protect(),async(req,res)=>{
    const user = actor(res)
    const profile = profileSchema.parse(req.body)
    if (user.role==='owner') {
      if (!profile.shopName || !profile.address || !profile.category) throw new Problem('INVALID_PROFILE',400)
    } else if (profile.address || profile.shopName) throw new Problem('INVALID_PROFILE',400)
    await store.profiles.updateOne({_id:user.id},{$set:{data:profile},$setOnInsert:{revision:0}},{upsert:true})
    user.profile = profile
    res.json(sessionInfo(res))
  })
  if (store.demo) api.post('/demo/time',(req,res)=>{
    const {now} = z.strictObject({now:z.iso.datetime({offset:true}).nullable()}).parse(req.body)
    store.setClock(now ? new Date(now) : undefined)
    res.json(sessionInfo(res))
  })

  api.get('/events',protect(),(req,res)=>{
    if (stream) return stream.subscribe(req,res)
    // On serverless hosts (e.g., Vercel), end cleanly so EventSource backs off to polling.
    res.set({'Content-Type':'text/event-stream','X-Accel-Buffering':'no'})
    res.write('retry: 30000\n\n: polling\n\n')
    res.end()
  })
  api.get('/shifts',owner,async(_req,res)=>{
    const rows = await store.shifts.find({ownerId:actor(res).id}).sort({startAt:1,_id:1}).toArray()
    res.json(rows.map(row=>listing(store,row,true)))
  })
  api.post('/shifts',owner,async(req,res)=>{
    res.json(await publish(store,actor(res).id,shiftSchema.parse(req.body),key(req)))
  })
  api.put('/shifts/:id',owner,async(req,res)=>{
    const {version:viewed,...data} = shiftSchema.safeExtend({version}).parse(req.body)
    res.json(await revise(store,actor(res).id,String(req.params.id),viewed,data))
  })
  api.post('/shifts/:id/withdraw',owner,async(req,res)=>{
    const data = z.strictObject({version}).parse(req.body)
    res.json(await revise(store,actor(res).id,String(req.params.id),data.version))
  })
  api.post('/shifts/search',worker,async(req,res)=>{
    res.json(await search(store,actor(res).id,searchSchema.parse(req.body)))
  })
  api.get('/shifts/:id',protect(),async(req,res)=>{
    res.json(await detail(store,actor(res),String(req.params.id)))
  })
  api.get('/saved',worker,async(_req,res)=>{
    res.json(await saved(store,actor(res).id))
  })
  api.post('/shifts/:id/save',worker,async(req,res)=>{
    res.json(await mark(store,actor(res).id,String(req.params.id),z.strictObject({saved:z.boolean()}).parse(req.body)))
  })
  api.post('/shifts/:id/skip',worker,async(req,res)=>{
    res.json(await mark(store,actor(res).id,String(req.params.id),z.strictObject({skipped:z.boolean()}).parse(req.body)))
  })
  api.post('/shifts/:id/accept',worker,async(req,res)=>{
    const user = actor(res)
    const bookingId = await accept(store,user.id,String(req.params.id),key(req),acceptSchema.parse(req.body))
    res.json(await visibleBooking(store,user,bookingId))
  })
  api.get('/requests/:key',worker,async(req,res)=>{
    const user = actor(res)
    const prior = await store.requests.findOne({workerId:user.id,key:requestKey.parse(req.params.key)})
    res.json({booking:prior ? await visibleBooking(store,user,prior.bookingId) : null})
  })
  api.get('/bookings',protect(),async(_req,res)=>{
    const user = actor(res)
    const filter = user.role==='owner'?{ownerId:user.id}:{workerId:user.id}
    const rows = await store.bookings.find(filter,{projection:{_id:1}}).sort({startAt:-1}).toArray()
    res.json(await Promise.all(rows.map(row=>visibleBooking(store,user,row._id))))
  })
  api.get('/bookings/:id',protect(),async(req,res)=>{
    res.json(await visibleBooking(store,actor(res),String(req.params.id)))
  })
  const schemas = {
    approve:z.strictObject({}),cancel:z.strictObject({reason}), complete:z.strictObject({noShow:z.boolean()}),
    payment:z.strictObject({action:z.enum(['paid','received','dispute'])}),review:reviewSchema,
    report:z.strictObject({reason,reviewId:z.string().min(1).max(100).optional()})
  }
  api.post('/bookings/:id/:kind',protect(),async(req,res)=>{
    const kind = z.enum(['approve','cancel','complete','payment','review','report']).parse(req.params.kind)
    const action = z.discriminatedUnion('kind',[
      schemas.approve.extend({kind:z.literal('approve')}),
      schemas.cancel.extend({kind:z.literal('cancel')}),schemas.complete.extend({kind:z.literal('complete')}),
      schemas.payment.extend({kind:z.literal('payment')}),schemas.review.extend({kind:z.literal('review')}),
      schemas.report.extend({kind:z.literal('report')})
    ]).parse({...z.record(z.string(),z.unknown()).parse(req.body),kind})
    const user = actor(res)
    await transition(store,user,String(req.params.id),action)
    res.json(await visibleBooking(store,user,String(req.params.id)))
  })
  api.get('/workers/:id',protect(),async(req,res)=>{
    const user = actor(res)
    if (user.role!=='owner' && user.id!==String(req.params.id)) throw new Problem('FORBIDDEN',403)
    res.json(await stats(store,String(req.params.id)))
  })
  api.get('/notifications',protect(),async(_req,res)=>{
    const rows = await store.notifications.find({userId:actor(res).id}).sort({at:-1,_id:-1}).toArray()
    res.json(rows.map(({_id,bookingId,read,kind,at})=>({id:_id,bookingId,read,kind,at})))
  })
  api.post('/notifications/read',protect(),async(req,res)=>{
    const {id} = z.strictObject({id:z.string().min(1).max(100).optional()}).parse(req.body)
    await store.notifications.updateMany({userId:actor(res).id,...(id && {_id:id})},{$set:{read:true}})
    res.json({ok:true})
  })
  app.use((_req,res)=>{res.status(404).json({code:'NOT_FOUND'})})
  const errors:ErrorRequestHandler = (err,_req,res,next)=>{
    if (res.headersSent) return next(err)
    if (err instanceof Problem) res.status(err.status).json({code:err.code,...err.extra})
    else if (err instanceof z.ZodError) res.status(400).json({code:'INVALID_INPUT',fields:err.issues.map(i=>i.path.join('.'))})
    else if (err?.status===400 || err?.status===413) res.status(err.status).json({code:'INVALID_INPUT'})
    else {
      console.error('Request failed:',err?.name || 'UnknownError',typeof err?.code==='number'?err.code:'')
      res.status(503).json({code:'RETRY'})
    }
  }
  app.use(errors)
  return {app,close:stream ? stream.close : async()=>{}}
}
