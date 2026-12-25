import { type ClientSession, type Document } from 'mongodb'
import { calculate, type ShiftInput, type Shift, type Search, type Role } from '../shared/model.js'
import { type Store, type Post, Problem, required, geo, digest, id, duplicate } from './db.js'

// Unapproved requests stop blocking other work at the scheduled start.
export function scheduleFilter(workerId:string,now:Date) {
  return {workerId,active:true,$or:[{status:'CONFIRMED' as const,payment:{$ne:'RECEIVED' as const}},{status:'REQUESTED' as const,startAt:{$gt:now}}]}
}

export function listing(store: Store, row: Post, owner = false): Shift {
  const { role, category, duties, area, skills, languages, date, start, end, basis, amount, method, due, shopName, version, total, minutes } = row
  return {
    id:row._id, role, category, duties, area, skills, languages, date, start, end, basis, amount,
    method, due, shopName, version, total, minutes,
    startAt: row.startAt.toISOString(), endAt: row.endAt.toISOString(),
    status: row.status === 'OPEN' && row.startAt <= store.now() ? 'EXPIRED' : row.status,
    ...(owner ? { address:row.address, instructions:row.instructions, point:row.point.coordinates, bookingId:row.bookingId } : {})
  }
}

export function checkVersion(row: Post, version: number, now: Date) {
  if (row.status === 'BOOKED' || row.status === 'COMPLETED') throw new Problem('SHIFT_TAKEN')
  if (row.status !== 'OPEN' || row.startAt <= now) throw new Problem('SHIFT_EXPIRED')
  if (row.version !== version) throw new Problem('TERMS_CHANGED',409,{
    locationChanged:row.changes.some(change=>change.version>version && change.locationChanged)
  })
}

export function timedTerms(data: ShiftInput) {
  const { minutes, total, startAt, endAt } = calculate(data)
  return {...data, point:geo(data.point), minutes,total, startAt:new Date(startAt),endAt:new Date(endAt)}
}

async function terms(store: Store, ownerId: string, input: ShiftInput) {
  const shopName = required((await store.profiles.findOne({_id:ownerId}))?.data.shopName,'PROFILE_REQUIRED',400)
  const terms = timedTerms(input)
  if (terms.startAt <= store.now()) throw new Problem('SHIFT_EXPIRED')
  // Keep phone numbers, coordinates and the supplied street address out of public text.
  for (const field of [input.duties,input.role,input.area,input.languages,input.skills,input.due,shopName]) {
    if (privateText(field) || field.toLowerCase().includes(input.address.toLowerCase())) throw new Problem('PRIVATE_TEXT',400)
  }
  return {...terms,shopName}
}
export function privateText(value:string) {
  return /(?:\d[ ().+-]*){9,}|\d{1,3}\.\d{4,}\s*[, ]\s*\d{1,3}\.\d{4,}|https?:\/\//iu.test(value)
}

export async function publish(store: Store, ownerId:string, input: ShiftInput, key:string) {
  const fingerprint = digest(JSON.stringify(input))
  const replay = async () => {
    const old = await store.shifts.findOne({ ownerId, publishKey:key })
    if (old && old.fingerprint !== fingerprint) throw new Problem('IDEMPOTENCY_MISMATCH')
    return old
  }
  const old = await replay()
  if (old) return listing(store,old,true)
  const row:Post = {
    ...await terms(store,ownerId,input), _id:id(), ownerId, publishKey:key, fingerprint,
    status:'OPEN',version:1,changes:[{actor:ownerId,at:store.now(),action:'OPEN',version:1}]
  }
  try {
    await store.shifts.insertOne(row,{writeConcern:{w:'majority'}})
    return listing(store,row,true)
  } catch (e) {
    const committed = await replay()
    if (committed) return listing(store,committed,true)
    throw e
  }
}

export async function revise(store:Store, ownerId:string, shiftId:string, version:number, input?:ShiftInput) {
  const old = required(await store.shifts.findOne({_id:shiftId,ownerId}))
  checkVersion(old,version,store.now())
  const locationChanged = !!input && (input.address!==old.address || input.instructions!==old.instructions ||
    input.area!==old.area || input.point.join()!==old.point.coordinates.join())
  const data = input ? await terms(store,ownerId,input) : {status:'WITHDRAWN' as const}
  const at = store.now()
  const row = await store.shifts.findOneAndUpdate(
    {_id:shiftId,ownerId,status:'OPEN',version,startAt:{$gt:at}},
    {$set:data,$inc:{version:1},$push:{changes:{actor:ownerId,action:input?'EDIT':'WITHDRAWN',at,version:version+1,locationChanged}}},
    {returnDocument:'after'}
  )
  if (!row) {
    checkVersion(required(await store.shifts.findOne({_id:shiftId,ownerId})),version,store.now())
    throw new Problem('TERMS_CHANGED')
  }
  return listing(store,row,true)
}

export async function detail(store:Store, user:{id:string;role:Role}, shiftId:string) {
  const owner = user.role === 'owner'
  const row = required(await store.shifts.findOne({_id:shiftId,...(owner?{ownerId:user.id}:{})}))
  if (owner) return listing(store,row,true)
  const mark = await store.marks.findOne({workerId:user.id,shiftId})
  return {...listing(store,row),saved:!!mark?.saved}
}

export async function mark(store:Store, workerId:string, shiftId:string, update:{skipped:boolean}|{saved:boolean}) {
  required(await store.shifts.findOne({_id:shiftId},{projection:{_id:1}}))
  const data = {$set:{...update,at:store.now()},$setOnInsert:{_id:id()}}
  try {
    await store.marks.updateOne({workerId,shiftId},data,{upsert:true})
  } catch(e) {
    if (!duplicate(e)) throw e
    await store.marks.updateOne({workerId,shiftId},data)
  }
  return {ok:true}
}

export async function saved(store:Store, workerId:string) {
  const marks = await store.marks.find({workerId,saved:true}).sort({at:-1}).toArray()
  const rows = await store.shifts.find({_id:{$in:marks.map(m=>m.shiftId)}}).toArray()
  const map = new Map(rows.map(row=>[row._id,row]))
  return marks.flatMap(mark=>{
    const row = map.get(mark.shiftId)
    return row ? [{...listing(store,row),saved:true}] : []
  })
}

export const nearbySort = {distance:1,startAt:1,_id:1} as const

export async function search(store:Store, workerId:string, filter: Search) {
  const {date,point,radius,from,to,category,basis,minimum,page=1,alternativeTo} = filter
  const reference = alternativeTo ? required(await store.shifts.findOne({_id:alternativeTo})) : null
  const marks = await store.marks.find({workerId}).toArray()
  const saved = new Set(marks.filter(row=>row.saved).map(row=>row.shiftId))
  const excluded = marks.filter(row=>row.skipped).map(row=>row.shiftId)
  if (reference) excluded.push(reference._id)
  const active = await store.bookings.find({...scheduleFilter(workerId,store.now()),'shift.date':date},
    {projection:{startAt:1,endAt:1}}).toArray()
  const query = {
    date,status:'OPEN', startAt:{$gt:store.now()}, _id:{$nin:excluded},
    ...(from && {start:{$gte:from}}), ...(to && {end:{$lte:to}}),
    ...(category && {category}), ...(basis && {basis}), ...(minimum && {total:{$gte:minimum}}),
    ...(active.length && {$nor:active.map(b=>({startAt:{$lt:b.endAt},endAt:{$gt:b.startAt}}))})
  }
  const pipeline:Document[] = [{$geoNear:{
    // One micrometre covers floating-point drift at an exact spherical boundary.
    near:geo(point),key:'point',distanceField:'distance',spherical:true,maxDistance:radius*1000 + 1e-6,query
  }}]
  const limit = reference ? 3 : 12
  if (reference) {
    pipeline.push({$set:{
      different:{$cond:[{$eq:['$category',reference.category]},0,1]},
      timeGap:{$add:[{$abs:{$subtract:['$startAt',reference.startAt]}},{$abs:{$subtract:['$endAt',reference.endAt]}}]}
    }},{$sort:{different:1,timeGap:1,distance:1,startAt:1,_id:1}})
  } else {
    pipeline.push({$sort:nearbySort},{$skip:Math.max(page-1,0)*limit})
  }
  pipeline.push({$limit:limit+1})
  const rows = await store.shifts.aggregate<Post & {distance:number}>(pipeline).toArray()
  return {
    shifts:rows.slice(0,limit).map(row=>({...listing(store,row),distance:Math.round(row.distance),saved:saved.has(row._id)})),
    more:!reference && rows.length>limit
  }
}

export async function lockSchedule(store:Store, session:ClientSession, workerId:string) {
  const lock = await store.profiles.updateOne({_id:workerId},{$inc:{revision:1}},{session})
  if (!lock.matchedCount) throw new Problem('PROFILE_REQUIRED',400)
}
