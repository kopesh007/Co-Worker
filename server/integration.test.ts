import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { fork, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { MongoClient } from 'mongodb'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Shift, ShiftInput, Point, Booking } from '../shared/model.js'
import { digest, id, prepare, store, type Store } from './db.js'
import { launchReplica } from './local-replica.js'
import { seed } from './seed.js'
import { server } from './http.js'
import { reconcileSettled } from './bookings.js'

const now = '2026-12-25T08:00:00+05:30'
const date = '2026-12-25'
let replica:Awaited<ReturnType<typeof launchReplica>>
let mongo:MongoClient
let db:Store
let http:Server
let closeStream:()=>Promise<void>
let stopped = false
let base:string
let childBase:string
let child:ChildProcess
let uri:string

async function launchApi() {
  child = fork('server/index.ts',[],{
    execArgv:['--import','tsx'],env:{
      ...process.env,MONGODB_URI:uri,NODE_ENV:'test',DEMO_MODE:'true',DEMO_TIME:now,API_PORT:'0'
    }
  })
  const address = await new Promise<AddressInfo>((resolve,reject)=>{
    child.once('message',resolve)
    child.once('exit',()=>reject(new Error('Second API process failed to start')))
  })
  childBase = 'http://127.0.0.1:'+address.port+'/api'
}
async function stopChild() {
  if (child?.connected) {
    child.send('shutdown')
    await once(child,'exit')
  }
}

class Client {
  cookie = ''
  csrf = ''
  userId = ''
  async request(path:string, body?:unknown, key?:string, origin=base, method=body===undefined?'GET':'POST') {
    const res = await fetch(origin+path,{method,headers:{
      ...(this.cookie && {cookie:this.cookie}),...(this.csrf && {'X-CSRF-Token':this.csrf}),
      ...(key && {'Idempotency-Key':key}),...(body!==undefined && {'Content-Type':'application/json'})
    },body:body===undefined?undefined:JSON.stringify(body)})
    const cookie = res.headers.get('Set-Cookie')
    if (cookie) {
      assert.match(cookie,/HttpOnly/)
      assert.match(cookie,/SameSite=Lax/)
      this.cookie=cookie.split(';')[0]
    }
    const data=await res.json()
    if (data.csrf) this.csrf=data.csrf
    if (data.user) this.userId=data.user.id
    return {status:res.status,data}
  }
  async ok(path:string,body?:unknown,key?:string,origin=base,method?:string) {
    const {status,data} = await this.request(path,body,key,origin,method)
    assert.equal(status,200,path+' -> '+JSON.stringify(data))
    return data
  }
  async login(n:number) {
    await this.ok('/session')
    await this.ok('/login',{phone:String(9000000000+n),password:'Demo1234'})
  }
  accept(s:Shift,key=id(),origin=base,meeting?:string) {
    return this.request('/shifts/'+s.id+'/accept',{version:s.version,meeting},key,origin)
  }
  async book(s:Shift,key=id(),meeting?:string):Promise<Booking> {
    const {status,data}=await this.accept(s,key,base,meeting)
    assert.equal(status,200,JSON.stringify(data))
    return data
  }
}
const owner = new Client(), other = new Client(), a = new Client(), b = new Client()
const offer:ShiftInput = {
  role:'Counter assistant',category:'Textiles',duties:'Assist at the counter',area:'T. Nagar',
  address:'77, Sample Road',point:[80.2337,13.0418],skills:'Organizing',languages:'Tamil',
  instructions:'Meet inside at the counter.',date,start:'10:00',end:'17:00',basis:'hourly',
  amount:10000,method:'UPI',due:'End of shift'
}
const post = (patch:Partial<ShiftInput>={},key=id()):Promise<Shift> => owner.ok('/shifts',{...offer,...patch},key)
const expectCode = (reply:{status:number;data:unknown},status:number,code:string) => {
  assert.equal(reply.status,status,JSON.stringify(reply.data))
  assert.equal((reply.data as {code:string}).code,code)
}
async function clock(value=now) {
  await owner.ok('/demo/time',{now:value})
}

before(async()=>{
  replica = await launchReplica()
  uri = replica.getUri('shiftnear_demo')
  mongo = await new MongoClient(uri).connect()
  await prepare(mongo.db())
  db = store(mongo,{demo:true,now:new Date(now),testFailure:key=>{
    if (key==='fail-after-claim') {
      const error = new Error('Forced transaction rollback')
      error.name = 'ExpectedRollbackInjection'
      throw error
    }
  }})
  await seed(db)
  const api = server(db)
  closeStream=api.close
  http = api.app.listen(0,'127.0.0.1')
  await once(http,'listening')
  base = 'http://127.0.0.1:'+(http.address() as AddressInfo).port+'/api'
  await launchApi()
  await Promise.all([owner.login(1),other.login(2),a.login(3),b.login(4)])
})
after(async()=>{
  await stopChild()
  if (!stopped) {
    await closeStream?.()
    http?.closeAllConnections()
    http?.close()
  }
  await mongo?.close()
  await replica?.stop()
})

test('session rotation, CSRF, duplicate phone normalization, role and field allowlists',async()=>{
  const user = new Client()
  const body = {name:'Vijay',role:'worker',phone:'+91 98888-11111',password:'long-test-password'}
  expectCode(await user.request('/register',body),403,'CSRF')
  await user.ok('/session')
  const prior = user.cookie
  const session = await user.ok('/register',body)
  assert.equal(session.user.phone,'9888811111')
  assert.notEqual(user.cookie,prior)
  assert.equal((await user.ok('/session')).user.role,'worker')
  expectCode(await user.request('/register',{...body,phone:'9888811111'}),409,'PHONE_EXISTS')
  expectCode(await user.request('/shifts',offer,id()),403,'FORBIDDEN')
  expectCode(await user.request('/profile',{area:'A',point:[80,13],address:'Home'},undefined,base,'PUT'),400,'INVALID_PROFILE')
  await user.ok('/profile',{area:'A',point:[80,13],skills:'Billing'},undefined,base,'PUT')
  const old=user.cookie
  await user.ok('/logout',{})
  user.cookie=old
  assert.equal((await user.ok('/session')).user,null)
  expectCode(await owner.request('/shifts',{...offer,ownerId:'forged'},id()),400,'INVALID_INPUT')
  expectCode(await owner.request('/shifts',{...offer,duties:'Call 9000000991'},id()),400,'PRIVATE_TEXT')
})

test('50 different workers race one opening, first one API and then two separate API processes',async()=>{
  const workers = Array.from({length:50},()=>new Client())
  await Promise.all(workers.map(async(user,i)=>{
    const workerId = id()
    await db.users.insertOne({_id:workerId,name:'Race worker '+i,role:'worker',phone:String(9100000000+i),hash:'session-only'})
    await db.profiles.insertOne({_id:workerId,data:{area:'T. Nagar',point:[80,13]},revision:0})
    const token=randomBytes(32).toString('hex')
    user.csrf=id()
    user.cookie='shift-session='+token
    user.userId=workerId
    await db.sessions.insertOne({_id:digest(token),userId:workerId,csrf:user.csrf,expires:new Date(Date.now()+300000)})
  }))
  for (const split of [false,true]) {
    const row = await post({date:split?'2026-12-27':'2026-12-26'})
    let start!:()=>void
    const barrier=new Promise<void>(resolve=>{start=resolve})
    const pending = workers.map(async(user,i)=>{
      await barrier
      return user.accept(row,id(),split && i%2 ? childBase : base)
    })
    start()
    const replies = await Promise.all(pending)
    assert.equal(replies.filter(r=>r.status===200).length,1)
    assert.equal(replies.filter(r=>r.status===409 && r.data.code==='SHIFT_TAKEN').length,49)
    const booking = (await db.bookings.find({shiftId:row.id,active:true}).toArray())
    assert.equal(booking.length,1)
    assert.equal(booking[0].workerId,workers[replies.findIndex(r=>r.status===200)].userId)
    assert.equal((await db.shifts.findOne({_id:row.id}))?.bookingId,booking[0]._id)
    const recipients = await db.notifications.distinct('userId',{bookingId:booking[0]._id})
    assert.deepEqual(recipients.sort(),[owner.userId,booking[0].workerId].sort())
    assert.equal(await db.notifications.countDocuments({bookingId:booking[0]._id}),2)
  }
})

test('same worker serialized for overlapping posts, adjacent and separate dates allowed',async()=>{
  const date='2027-01-10'
  const first = await post({date,start:'10:00',end:'17:00'})
  const second = await post({date,start:'10:00',end:'17:00'})
  const raced = await Promise.all([a.accept(first),a.accept(second,id(),childBase)])
  assert.equal(raced.filter(r=>r.status===200).length,1)
  assert.equal(raced.filter(r=>r.data.code==='WORKER_BUSY').length,1)
  const free = raced[0].status===200 ? second : first
  assert.equal((await db.shifts.findOne({_id:free.id}))?.status,'OPEN')
  await b.book(free)
  for (const [start,end] of [['09:30','10:30'],['09:00','18:00'],['11:30','14:30'],['16:30','18:00']]) {
    const clash=await post({date,start,end})
    const result=await a.accept(clash)
    expectCode(result,409,'WORKER_BUSY')
    assert.ok(result.data.bookingId)
    assert.equal(result.data.startAt,first.startAt)
  }
  await a.book(await post({date,start:'17:00',end:'19:00'}))
  await a.book(await post({date:'2027-01-11'}))
})

test('idempotent publishing, double tap, discarded response, rollback and persistent replay',async()=>{
  const key=id()
  const patch={date:'2027-01-12'}
  const [row,copy]=await Promise.all([post(patch,key),post(patch,key)])
  assert.equal(row.id,copy.id)
  assert.equal(await db.shifts.countDocuments({ownerId:owner.userId,publishKey:key}),1)
  expectCode(await owner.request('/shifts',offer,key),409,'IDEMPOTENCY_MISMATCH')
  expectCode(await a.accept(row,'fail-after-claim'),503,'RETRY')
  assert.equal((await db.shifts.findOne({_id:row.id}))?.status,'OPEN')
  assert.equal(await db.bookings.countDocuments({shiftId:row.id}),0)
  assert.equal(await db.requests.countDocuments({key:'fail-after-claim'}),0)
  const bookingKey=id()
  await Promise.all([b.accept(row,bookingKey),b.accept(row,bookingKey,childBase)])
  const result=await b.book(row,bookingKey)
  const check=await b.ok('/requests/'+bookingKey)
  assert.equal(check.booking.id,result.id)
  assert.equal((await a.ok('/requests/'+bookingKey)).booking,null)
  assert.equal(await db.bookings.countDocuments({shiftId:row.id}),1)
  assert.equal(await db.notifications.countDocuments({bookingId:result.id}),2)
  expectCode(await b.accept(row,bookingKey,base,'Different meeting point'),409,'IDEMPOTENCY_MISMATCH')
  await stopChild()
  await launchApi()
  assert.equal((await b.ok('/bookings/'+result.id,undefined,undefined,childBase)).id,result.id)
  assert.equal((await b.accept(row,bookingKey,childBase)).data.id,result.id)
})

test('changing terms, withdrawing and crossing start time invalidate all stale previews',async()=>{
  const row = await post()
  const request = {...offer,address:'Another road',amount:12000,version:1}
  const updated=await owner.ok('/shifts/'+row.id,request,undefined,base,'PUT')
  assert.equal(updated.total,84000)
  const changed=await a.accept(row)
  expectCode(changed,409,'TERMS_CHANGED')
  assert.equal(changed.data.locationChanged,true)
  await owner.ok('/shifts/'+row.id+'/withdraw',{version:updated.version})
  expectCode(await a.accept(updated),409,'SHIFT_EXPIRED')
  const concurrent = await post({date:'2027-01-18'})
  const [withdrawn,booking] = await Promise.all([
    owner.request('/shifts/'+concurrent.id+'/withdraw',{version:1}),a.accept(concurrent,id(),childBase)
  ])
  const final = await db.shifts.findOne({_id:concurrent.id})
  if (withdrawn.status===200) {
    expectCode(booking,409,'SHIFT_EXPIRED')
    assert.equal(final?.status,'WITHDRAWN')
    assert.equal(final?.bookingId,undefined)
  } else {
    expectCode(withdrawn,409,'SHIFT_TAKEN')
    assert.equal(booking.status,200)
    assert.equal(final?.bookingId,booking.data.id)
  }
  const second = await post()
  await a.ok('/shifts/'+second.id+'/save',{saved:true})
  await clock(second.startAt)
  try {
    expectCode(await a.accept(second),409,'SHIFT_EXPIRED')
    expectCode(await owner.request('/shifts/'+second.id+'/withdraw',{version:1}),409,'SHIFT_EXPIRED')
    assert.equal((await a.ok('/saved'))[0].status,'EXPIRED')
    assert.equal((await a.ok('/shifts/'+second.id)).status,'EXPIRED')
  } finally { await clock() }
})

test('distance in metres, windows, radius boundary, ties, pagination, alternatives, saved and skip visibility',async()=>{
  const point:Point=[80.22265,13.0418]
  const north = (metres:number):Point=>[point[0],point[1]+metres*180/(Math.PI*6378100)]
  const date='2027-01-13'
  const filter={date,point,radius:5}
  const search=async(user:Client,patch:Record<string,unknown>={}):Promise<{shifts:Shift[];more:boolean}> =>
    user.ok('/shifts/search',{...filter,...patch})
  const near=await post({date,point:north(1200)})
  const medium=await post({date,point:north(3800),category:'Bakery',start:'11:00',end:'15:00',basis:'fixed',amount:75000})
  await post({date,point:north(5100)})
  const first=await search(a)
  assert.deepEqual(first.shifts.map(s=>s.distance),[1200,3800])
  assert.deepEqual(first.shifts.map(s=>s.id),[near.id,medium.id])
  for (const s of first.shifts) {
    for (const privateField of ['address','point','instructions','ownerId','bookingId','changes','phone','fingerprint']) {
      assert.equal(privateField in s,false)
    }
  }
  for (const patch of [{minimum:73000},{category:'Bakery'},{from:'10:30',to:'15:00'},{basis:'fixed'}]) {
    assert.deepEqual((await search(a,patch)).shifts.map(s=>s.id),[medium.id])
  }
  assert.deepEqual((await search(a,{from:'11:01'})).shifts,[])
  await a.ok('/shifts/'+near.id+'/skip',{skipped:true})
  assert.deepEqual((await search(a)).shifts.map(s=>s.id),[medium.id])
  assert.deepEqual((await search(b)).shifts.map(s=>s.id),[near.id,medium.id])
  await a.ok('/shifts/'+near.id+'/skip',{skipped:false})
  await b.ok('/shifts/'+near.id+'/save',{saved:true})
  await a.book(near)
  assert.deepEqual((await search(a)).shifts,[])
  assert.deepEqual((await search(b,{alternativeTo:near.id})).shifts.map(s=>s.id),[medium.id])
  assert.deepEqual((await search(b,{alternativeTo:near.id,radius:3})).shifts,[])
  assert.equal(((await b.ok('/saved')) as Shift[]).find(s=>s.id===near.id)?.status,'BOOKED')
  await b.ok('/shifts/'+near.id+'/save',{saved:false})
  const boundary=await post({date,point:north(5000)})
  assert.deepEqual((await search(b)).shifts.map(s=>s.id),[medium.id,boundary.id])
  assert.deepEqual((await search(b,{radius:4.99999})).shifts.map(s=>s.id),[medium.id])
  const ties = await Promise.all(Array.from({length:13},()=>post({date,point:north(2000)})))
  const earlier = await post({date,point:north(2000),start:'09:30'})
  const p1=await search(b,{page:1}),p2=await search(b,{page:2})
  assert.equal(p1.more,true)
  assert.equal(p1.shifts.length,12)
  assert.equal(p2.more,false)
  assert.deepEqual([...p1.shifts,...p2.shifts].map(s=>s.id),[earlier.id,...ties.map(s=>s.id).sort(),medium.id,boundary.id])
  const alternatives=(await search(b,{alternativeTo:near.id})).shifts
  assert.equal(alternatives.length,3)
  assert.ok(alternatives.every(row=>row.category==='Textiles' && row.start==='10:00'))
})

test('worker cancellation permits replacement, stale keys cannot mutate replacement and owner cancellation closes post',async()=>{
  const row = await post({date:'2027-01-14'})
  const key=id()
  const booked = await a.book(row,key,'Front gate, by the bakery')
  const path='/bookings/'+booked.id
  assert.equal(booked.status,'REQUESTED')
  assert.equal(booked.contact,undefined)
  assert.equal((await owner.ok(path)).contact,undefined)
  assert.ok((await owner.ok(path)).applicant.name)
  expectCode(await a.request(path+'/approve',{}),403,'FORBIDDEN')
  expectCode(await other.request(path+'/approve',{}),404,'NOT_FOUND')
  expectCode(await owner.request(path+'/payment',{action:'paid'}),409,'BOOKING_CLOSED')
  assert.equal((await a.ok(path+'/cancel',{reason:'Plans changed'})).status,'CANCELLED')
  assert.equal((await owner.ok(path)).contact,undefined)
  const open = await b.ok('/shifts/'+row.id)
  assert.equal(open.status,'OPEN')
  assert.equal(open.version,3)
  const next = await b.book(open)
  const replay=await a.book(row,key,'Front gate, by the bakery')
  assert.equal(replay.status,'CANCELLED')
  assert.equal(replay.contact,undefined)
  expectCode(await a.request(path+'/cancel',{reason:'Old request'}),409,'BOOKING_CLOSED')
  expectCode(await owner.request(path+'/cancel',{reason:'Stale request'}),409,'BOOKING_CLOSED')
  assert.equal((await db.shifts.findOne({_id:row.id}))?.bookingId,next.id)
  assert.equal((await db.bookings.findOne({_id:booked.id}))?.meeting,undefined)
  assert.equal((await db.bookings.findOne({_id:next.id}))?.active,true)
  const newPath='/bookings/'+next.id
  expectCode(await owner.request(path+'/approve',{}),409,'BOOKING_CLOSED')
  assert.equal((await owner.ok(newPath+'/approve',{})).status,'CONFIRMED')
  assert.equal((await b.ok(newPath)).contact.address,offer.address)
  expectCode(await b.request(newPath+'/cancel',{reason:'Changed plans'}),403,'OWNER_ONLY_CANCELLATION')
  assert.equal((await owner.ok(newPath)).contact.meeting,undefined)
  assert.equal((await owner.ok(newPath+'/cancel',{reason:'Shop closed'})).status,'CANCELLED')
  assert.equal((await a.ok('/shifts/'+row.id)).status,'CANCELLED')
  assert.equal((await b.ok(newPath)).contact,undefined)
  expectCode(await owner.request(newPath+'/review',{rating:1,tags:[],comment:''}),409,'REVIEW_INELIGIBLE')
  expectCode(await a.accept(open),409,'SHIFT_EXPIRED')
  assert.equal(await db.bookings.countDocuments({shiftId:row.id,active:true}),0)
})

test('unapproved requests expire without revealing contacts or blocking later shifts',async()=>{
  const date='2027-01-17'
  const row=await post({date})
  const later=await post({date,start:'15:00',end:'18:00'})
  const booking=await a.book(row)
  const path='/bookings/'+booking.id
  await clock(row.startAt)
  try {
    assert.equal((await a.ok(path)).status,'EXPIRED')
    expectCode(await owner.request(path+'/approve',{}),409,'ALREADY_STARTED')
    assert.equal((await owner.ok(path)).contact,undefined)
    assert.equal((await a.book(later)).status,'REQUESTED')
  } finally { await clock() }
})

test('strict membership, immutable terms, rating aggregate, payment dispute, reports and no-show',async()=>{
  const date='2027-01-15'
  const one=await post({date}), two=await post({date,start:'17:00',end:'19:00'}),three=await post({date,start:'19:00',end:'20:00'})
  const before=await owner.ok('/workers/'+a.userId)
  assert.equal(before.rating,null)
  assert.equal(before.count,0)
  const first=await a.book(one),second=await a.book(two),third=await a.book(three)
  const path='/bookings/'+first.id
  const secondPath='/bookings/'+second.id
  const thirdPath='/bookings/'+third.id
  const publicResult=await b.ok('/shifts/'+one.id)
  assert.equal(publicResult.bookingId,undefined)
  assert.equal(publicResult.address,undefined)
  assert.equal(publicResult.phone,undefined)
  assert.equal(first.shift.address,undefined)
  assert.equal(first.shift.point,undefined)
  for (const url of [path,secondPath,thirdPath]) await owner.ok(url+'/approve',{})
  assert.equal((await a.ok(path)).contact?.phone,'9000000001')
  assert.equal((await owner.ok(path)).contact.phone,'9000000003')
  for (const nonMember of [other,b]) expectCode(await nonMember.request(path),404,'NOT_FOUND')
  expectCode(await other.request('/shifts/'+one.id),404,'NOT_FOUND')
  expectCode(await owner.request('/shifts/'+one.id,{...offer,date,version:2},undefined,base,'PUT'),409,'SHIFT_TAKEN')
  expectCode(await owner.request(path+'/complete',{noShow:false}),409,'TOO_EARLY')
  const review={rating:4,comment:'Helpful with customers.',tags:['Punctual']}
  expectCode(await owner.request(path+'/review',review),409,'REVIEW_INELIGIBLE')
  await clock('2027-01-15T20:01:00+05:30')
  try {
    expectCode(await owner.request(path+'/cancel',{reason:'Late'}),409,'ALREADY_STARTED')
    const done=await owner.ok(path+'/complete',{noShow:false})
    assert.equal(done.status,'COMPLETED')
    assert.equal(done.payment,'PENDING')
    assert.equal(done.contact,undefined)
    assert.equal((await a.ok(path)).contact,undefined)
    expectCode(await a.request(path+'/payment',{action:'paid'}),403,'FORBIDDEN')
    expectCode(await a.request(path+'/payment',{action:'received'}),409,'PAYMENT_CONFLICT')
    const paid=await owner.ok(path+'/payment',{action:'paid'})
    assert.equal(paid.payment,'PAID')
    assert.equal((await a.ok(path+'/payment',{action:'received'})).payment,'RECEIVED')
    const stored=await db.bookings.findOne({_id:first.id})
    assert.equal(stored?.payment,'RECEIVED')
    assert.equal(stored?.status,'COMPLETED')
    assert.equal(stored?.active,false)
    assert.equal(stored?.shift.total,70000)
    assert.deepEqual(stored?.history.map(entry=>entry.by),['worker','owner','owner','owner','worker'])
    assert.deepEqual(stored?.history.map(entry=>entry.action),['REQUESTED','CONFIRMED','COMPLETED','PAID','RECEIVED'])
    expectCode(await other.request(path+'/review',review),404,'NOT_FOUND')
    expectCode(await a.request(path+'/review',review),403,'FORBIDDEN')
    expectCode(await owner.request(path+'/review',{...review,rating:4.5}),400,'INVALID_INPUT')
    const reviewed=await owner.ok(path+'/review',review)
    expectCode(await owner.request(path+'/review',review),409,'ALREADY_REVIEWED')
    await owner.ok(secondPath+'/complete',{noShow:false})
    await owner.ok(secondPath+'/review',{...review,rating:5})
    const stats=await other.ok('/workers/'+a.userId)
    assert.equal(stats.rating,4.5)
    assert.equal(stats.count,2)
    assert.equal(stats.completed,2)
    assert.deepEqual(Object.keys(stats).sort(),['completed','count','rating','reviews'])
    assert.equal((await a.ok(path+'/report',{reviewId:reviewed.review.id,reason:'Identifying details'})).reported,true)
    assert.equal((await a.ok(secondPath+'/payment',{action:'dispute'})).payment,'DISPUTED')
    assert.equal((await db.bookings.findOne({_id:second.id}))?.payment,'DISPUTED')
    const absent=await owner.ok(thirdPath+'/complete',{noShow:true})
    assert.equal(absent.status,'NO_SHOW')
    assert.equal(absent.reported,true)
    assert.equal(absent.review,undefined)
    assert.equal((await db.bookings.findOne({_id:third.id}))?.active,false)
    assert.equal(await db.reports.countDocuments({bookingId:{$in:[first.id,second.id,third.id]}}),3)
    const notices=await a.ok('/notifications')
    assert.ok(notices.length>0)
    assert.deepEqual(Object.keys(notices[0]).sort(),['at','bookingId','id','kind','read'])
    await a.ok('/notifications/read',{id:notices[0].id})
    assert.equal((await a.ok('/notifications')).find((n:{id:string})=>n.id===notices[0].id).read,true)
  } finally { await clock() }
})

test('change streams broadcast minimal events across processes and omit unrelated booking identities',async()=>{
  const sockets = [a,b,other,owner].map(user=>({user,ctrl:new AbortController(),messages:[] as string[]}))
  const reads:Promise<void>[]=[]
  try {
    for (const socket of sockets) {
      const res=await fetch(childBase+'/events',{headers:{Cookie:socket.user.cookie},signal:socket.ctrl.signal})
      assert.equal(res.status,200)
      const reader=res.body!.pipeThrough(new TextDecoderStream()).getReader()
      reads.push((async()=>{
        let buffer=''
        while (!socket.ctrl.signal.aborted) {
          const {done,value}=await reader.read()
          if (done) return
          buffer+=value
          const parts=buffer.split('\n\n')
          buffer=parts.pop()!
          for (const part of parts) if (part.startsWith('data: ')) socket.messages.push(part.slice(6))
        }
      })().catch(err=>{if (!socket.ctrl.signal.aborted) throw err}))
    }
    const row=await post({date:'2027-01-16'})
    const booked=await a.book(row)
    for (let attempt=0;attempt<60;attempt++) {
      if (sockets[3].messages.some(v=>v.includes(booked.id))) break
      await new Promise(resolve=>setTimeout(resolve,50))
    }
    const [winner,worker,unrelated,shop]=sockets.map(s=>s.messages)
    assert.ok(winner.some(v=>v.includes(booked.id)))
    assert.ok(shop.some(v=>v.includes(booked.id)))
    assert.ok(worker.some(v=>v.includes(row.id)))
    assert.equal(worker.some(v=>v.includes(booked.id)),false)
    assert.equal(unrelated.some(v=>v.includes(booked.id) || v.includes(row.id)),false)
    for (const raw of sockets.flatMap(s=>s.messages)) {
      assert.ok(Object.keys(JSON.parse(raw)).every(k=>['id','version'].includes(k)))
      assert.ok(!raw.includes(a.userId) && !raw.includes('9000000003') && !raw.includes(offer.address))
    }
  } finally {
    for (const socket of sockets) socket.ctrl.abort()
    await Promise.all(reads)
  }
})

test('8 AM textile counter shift to payment and review, with two previews and one winner',async()=>{
  const filter={date,point:[80.22265,13.0418],radius:5}
  const feed=await a.ok('/shifts/search',filter)
  const top=feed.shifts[0]
  assert.equal(top.role,'Counter assistant')
  assert.equal(top.shopName,'Loom Lane Textiles')
  assert.equal(top.minutes,420)
  assert.equal(top.total,70000)
  assert.equal(top.start,'10:00')
  assert.equal(top.end,'17:00')
  assert.equal((top.distance/1000).toFixed(1),'1.2')
  const path='/shifts/'+top.id
  const [first,second]=await Promise.all([a.ok(path),b.ok(path)])
  assert.equal(first.status,'OPEN')
  assert.equal(second.status,'OPEN')
  const replies=await Promise.all([a.accept(first),b.accept(second,id(),childBase)])
  const success=replies.findIndex(r=>r.status===200)
  assert.notEqual(success,-1)
  const [winner,loser] = success===0?[a,b]:[b,a]
  expectCode(replies[1-success],409,'SHIFT_TAKEN')
  const related=await loser.ok('/shifts/search',{...filter,alternativeTo:top.id})
  assert.ok(related.shifts.length>0 && related.shifts.length<=3)
  assert.ok(related.shifts.every((s:Shift)=>s.id!==top.id && (s.distance??Infinity)<=5000))
  const bookingId=replies[success].data.id
  const bookingPath='/bookings/'+bookingId
  assert.equal((await owner.ok(bookingPath+'/approve',{})).workerId,winner.userId)
  await clock('2026-12-25T17:00:00+05:30')
  try {
    await owner.ok(bookingPath+'/complete',{noShow:false})
    await owner.ok(bookingPath+'/payment',{action:'paid'})
    await winner.ok(bookingPath+'/payment',{action:'received'})
    await owner.ok(bookingPath+'/review',{rating:5,comment:'Kept the shelves organised.',tags:['Organized']})
    const stored=await db.bookings.findOne({_id:bookingId})
    assert.equal(stored?.status,'COMPLETED')
    assert.equal(stored?.payment,'RECEIVED')
    assert.equal((await db.reviews.findOne({bookingId}))?.rating,5)
  } finally { await clock() }
})

test('worker receipt confirmation closes a confirmed booking early, releases schedule, revokes contacts and unlocks review',async()=>{
  const date='2027-01-21'
  const early=await post({date,start:'10:00',end:'17:00'})
  const overlap=await post({date,start:'12:00',end:'15:00'})
  const disputed=await post({date,start:'17:00',end:'19:00'})
  const noShow=await post({date,start:'19:00',end:'20:00'})
  const first=await a.book(early,id(),'Near the bus stop')
  const second=await a.book(disputed)
  const third=await a.book(noShow)
  const p1='/bookings/'+first.id, p2='/bookings/'+second.id, p3='/bookings/'+third.id
  for (const p of [p1,p2,p3]) await owner.ok(p+'/approve',{})
  await clock('2027-01-21T11:00:00+05:30')
  try {
    expectCode(await owner.request(p1+'/complete',{noShow:false}),409,'TOO_EARLY')
    const beforeCompleted=(await owner.ok('/workers/'+a.userId)).completed
    const paid=await owner.ok(p1+'/payment',{action:'paid'})
    assert.equal(paid.status,'CONFIRMED')
    assert.equal(paid.payment,'PAID')
    assert.ok(paid.contact)
    assert.equal((await owner.ok('/workers/'+a.userId)).completed,beforeCompleted)
    const closed=await a.ok(p1+'/payment',{action:'received'})
    assert.equal(closed.status,'COMPLETED')
    assert.equal(closed.payment,'RECEIVED')
    assert.equal(closed.contact,undefined)
    assert.equal((await owner.ok(p1)).contact,undefined)
    const stored=await db.bookings.findOne({_id:first.id})
    assert.equal(stored?.active,false)
    assert.equal(stored?.status,'COMPLETED')
    assert.equal(stored?.payment,'RECEIVED')
    assert.equal(stored?.meeting,undefined)
    assert.deepEqual(stored?.history.slice(-2).map(h=>h.action),['RECEIVED','COMPLETED'])
    assert.deepEqual(stored?.history.slice(-2).map(h=>h.by),['worker','worker'])
    const shift=await db.shifts.findOne({_id:early.id})
    assert.equal(shift?.status,'COMPLETED')
    assert.equal(shift?.version,early.version+2)
    expectCode(await owner.request(p1+'/complete',{noShow:false}),409,'BOOKING_CLOSED')
    expectCode(await owner.request(p1+'/cancel',{reason:'Too late'}),409,'BOOKING_CLOSED')
    assert.equal(await db.notifications.countDocuments({bookingId:first.id,userId:owner.userId,kind:'RECEIVED'}),1)
    // Released schedule lets the worker request an overlapping shift immediately.
    assert.equal((await a.book(overlap)).status,'REQUESTED')
    // Owner can review immediately after early completion via receipt, and completed count already rose.
    assert.equal((await owner.ok('/workers/'+a.userId)).completed,beforeCompleted+1)
    await owner.ok(p1+'/review',{rating:5,tags:['Punctual'],comment:'Wrapped up cleanly ahead of time.'})
    assert.equal((await owner.ok('/workers/'+a.userId)).completed,beforeCompleted+1)
    // Disputed payment blocks receipt confirmation and keeps booking active.
    await owner.ok(p2+'/payment',{action:'paid'})
    await a.ok(p2+'/payment',{action:'dispute'})
    expectCode(await a.request(p2+'/payment',{action:'received'}),409,'PAYMENT_CONFLICT')
    assert.equal((await owner.ok(p2)).status,'CONFIRMED')
  } finally { await clock() }
  // A NO_SHOW booking settled afterwards remains NO_SHOW (does not flip to COMPLETED).
  await clock('2027-01-21T20:05:00+05:30')
  try {
    await owner.ok(p3+'/complete',{noShow:true})
    await owner.ok(p3+'/payment',{action:'paid'})
    const settled=await a.ok(p3+'/payment',{action:'received'})
    assert.equal(settled.status,'NO_SHOW')
    assert.equal(settled.payment,'RECEIVED')
  } finally { await clock() }
  // Concurrent owner cancel vs worker receipt before start commits cleanly to one terminal state.
  const prePaid=await post({date:'2027-01-22',start:'10:00',end:'17:00'})
  const b4=await a.book(prePaid)
  const p4='/bookings/'+b4.id
  await owner.ok(p4+'/approve',{})
  await owner.ok(p4+'/payment',{action:'paid'})
  const race=await Promise.all([
    owner.request(p4+'/cancel',{reason:'Closed'}),
    a.request(p4+'/payment',{action:'received'})
  ])
  assert.equal(race.filter(r=>r.status===200).length,1)
  assert.equal(race.filter(r=>r.status===409 && r.data.code==='BOOKING_CLOSED').length,1)
  const final4=await db.bookings.findOne({_id:b4.id})
  assert.equal(final4?.active,false)
  assert.ok(final4?.status==='CANCELLED' || final4?.status==='COMPLETED')
  // Legacy CONFIRMED + RECEIVED record is treated as COMPLETED everywhere and reconciled safely.
  const legacyShift=await post({date:'2027-01-23',start:'10:00',end:'17:00'})
  const legacyBooking=await a.book(legacyShift)
  const lp='/bookings/'+legacyBooking.id
  await owner.ok(lp+'/approve',{})
  await db.bookings.updateOne({_id:legacyBooking.id},{$set:{payment:'RECEIVED'}})
  const seenOwner=await owner.ok(lp)
  const seenWorker=await a.ok(lp)
  assert.equal(seenOwner.status,'COMPLETED')
  assert.equal(seenOwner.shift.status,'COMPLETED')
  assert.equal(seenOwner.contact,undefined)
  assert.equal(seenWorker.status,'COMPLETED')
  assert.equal(seenWorker.contact,undefined)
  await reconcileSettled(db)
  assert.equal((await db.bookings.findOne({_id:legacyBooking.id}))?.status,'COMPLETED')
  assert.equal((await db.bookings.findOne({_id:legacyBooking.id}))?.active,false)
  assert.equal((await db.shifts.findOne({_id:legacyShift.id}))?.status,'COMPLETED')
})

test('a full API and mongod restart keeps the booking, session, frozen terms and request reference',async()=>{
  const row = await post({date:'2027-01-20'})
  const key = id()
  const booking = await a.book(row,key)
  await stopChild()
  await closeStream()
  http.closeAllConnections()
  await new Promise<void>(resolve=>http.close(()=>resolve()))
  stopped = true
  await mongo.close()
  assert.equal(await replica.stop({doCleanup:false,force:false}),true)
  await replica.start()
  uri = replica.getUri('shiftnear_demo')
  mongo = await new MongoClient(uri).connect()
  await launchApi()
  const saved = await a.ok('/bookings/'+booking.id,undefined,undefined,childBase)
  assert.deepEqual(saved,booking)
  assert.equal((await a.accept(row,key,childBase)).data.id,booking.id)
  const stored = store(mongo,{demo:true})
  assert.equal(await stored.bookings.countDocuments({shiftId:row.id,active:true}),1)
  assert.equal((await stored.shifts.findOne({_id:row.id}))?.bookingId,booking.id)
})
