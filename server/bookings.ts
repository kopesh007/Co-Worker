import type { ClientSession } from 'mongodb'
import { bookingStatus, type Booking, type Review, type Role } from '../shared/model.js'
import { type Actor, type Store, type Reservation, digest, duplicate, id, Problem, required } from './db.js'
import { checkVersion, listing, lockSchedule, scheduleFilter, privateText, timedTerms } from './shifts.js'

const stamp = (action: string, by: Role, at: Date) => ({action,by,at:at.toISOString()})

async function notify(store:Store, session:ClientSession, booking:Reservation, kind:string, at:Date, actorId?:string) {
  const eventId = booking._id + '-' + kind + '-' + booking.history.length
  const participants = [booking.ownerId,booking.workerId].filter(userId=>userId!==actorId)
  await store.notifications.insertMany(participants.map(userId=>({
    _id:id(), userId, kind, eventId, bookingId:booking._id, at:at.toISOString(), read:false
  })), {session})
}

export async function accept(store:Store, workerId:string, shiftId:string, key:string, request:{version:number;meeting?:string}) {
  const fingerprint = digest(JSON.stringify([shiftId,request.version,request.meeting || '']))
  const replay = async (session?:ClientSession) => {
    const prior = await store.requests.findOne({workerId,key},{session})
    if (prior && prior.fingerprint !== fingerprint) throw new Problem('IDEMPOTENCY_MISMATCH')
    return prior?.bookingId
  }
  const prior = await replay()
  if (prior) return prior
  const requestId = id()
  const bookingId = id()
  try {
    return await store.transaction(async session=>{
      // Serialize all schedule changes, including different shifts booked by this worker.
      await lockSchedule(store,session,workerId)
      const previous = await replay(session)
      if (previous) return previous
      const row = required(await store.shifts.findOne({_id:shiftId},{session}))
      const remember = async (value:string) => {
        await store.requests.insertOne({_id:requestId,key,workerId,fingerprint,bookingId:value},{session})
        return value
      }
      if (row.status === 'BOOKED' && row.bookingId) {
        const existing = await store.bookings.findOne({_id:row.bookingId,active:true,workerId},{session})
        if (existing) return remember(existing._id)
      }
      checkVersion(row,request.version,store.now())
      if (row.ownerId === workerId) throw new Problem('FORBIDDEN',403)
      const {total,minutes,startAt,endAt} = timedTerms({...row,point:row.point.coordinates})
      const conflict = await store.bookings.findOne({...scheduleFilter(workerId,store.now()),startAt:{$lt:endAt},endAt:{$gt:startAt}},{session})
      if (conflict) throw new Problem('WORKER_BUSY',409,{
        bookingId:conflict._id,startAt:conflict.startAt.toISOString(),endAt:conflict.endAt.toISOString()
      })
      const now = store.now()
      const claim = await store.shifts.findOneAndUpdate(
        {_id:shiftId,status:'OPEN',version:request.version,startAt:{$gt:now}},
        {$set:{status:'BOOKED',bookingId,total,minutes},$inc:{version:1},$push:{changes:{
          actor:workerId,action:'BOOKED',at:now,version:row.version+1
        }}},{session,returnDocument:'after'}
      )
      if (!claim) throw new Problem('CLAIM_CHANGED')
      store.testFailure?.(key)
      const booking:Reservation = {
        _id:bookingId, workerId, shiftId, ownerId:row.ownerId, active:true, startAt, endAt,
        shift:listing(store,claim), status:'REQUESTED', payment:'PENDING',
        worksite:{address:row.address,instructions:row.instructions,point:row.point},
        ...(request.meeting && {meeting:request.meeting}),
        history:[stamp('REQUESTED','worker',now)]
      }
      await store.bookings.insertOne(booking,{session})
      await remember(bookingId)
      await notify(store,session,booking,'REQUESTED',now)
      return bookingId
    })
  } catch(e) {
    if (e instanceof Problem && e.code !== 'CLAIM_CHANGED') throw e
    const committed = await replay()
    if (committed) return committed
    if (duplicate(e) || e instanceof Problem) {
      const current = required(await store.shifts.findOne({_id:shiftId}))
      checkVersion(current,request.version,store.now())
      throw new Problem('TERMS_CHANGED')
    }
    throw e
  }
}

function membership(user:Actor, bookingId:string) {
  return {_id:bookingId,...(user.role==='owner'?{ownerId:user.id}:{workerId:user.id})}
}

export type Action =
  | {kind:'approve'}
  | {kind:'cancel';reason:string}
  | {kind:'complete';noShow:boolean}
  | {kind:'payment';action:'paid'|'received'|'dispute'}
  | ({kind:'review'} & Omit<Review,'id'>)
  | {kind:'report';reason:string;reviewId?:string}

export async function transition(store:Store, user:Actor, bookingId:string, action:Action) {
  const owner = user.role === 'owner'
  if (!owner && (action.kind==='approve' || action.kind==='review' || action.kind==='complete')) throw new Problem('FORBIDDEN',403)
  const selector = membership(user,bookingId)
  const changesSchedule = action.kind === 'approve' || action.kind === 'cancel' || action.kind === 'complete' || (action.kind === 'payment' && action.action === 'received')
  const workerId = changesSchedule ? required(await store.bookings.findOne(selector)).workerId : ''
  await store.transaction(async session=>{
    if (changesSchedule) await lockSchedule(store,session,workerId)
    const b = required(await store.bookings.findOne(selector,{session}))
    const now = store.now()
    let event:string
    let removeMeeting = false
    let closeOnReceipt = false
    const patch:Partial<Reservation> = {}
    const report = async (reason:string,reviewId?:string) => {
      await store.reports.insertOne({_id:id(),bookingId,actorId:user.id,reason,at:now,...(reviewId&&{reviewId})},{session})
    }
    const closeShift = async (nextStatus:'OPEN'|'CANCELLED'|'COMPLETED'|'NO_SHOW', reopen = false) => {
      const changed = await store.shifts.updateOne(
        {_id:b.shiftId,status:'BOOKED',bookingId,version:b.shift.version},
        {$set:{status:nextStatus},$inc:{version:1},
          ...(reopen && {$unset:{bookingId:''}}),
          $push:{changes:{actor:user.id,action:reopen?'REOPENED':nextStatus,at:now,version:b.shift.version+1}}
        },{session}
      )
      if (!changed.matchedCount) throw new Problem('BOOKING_CLOSED')
    }
    switch(action.kind) {
      case 'approve': {
        if (!b.active || b.status !== 'REQUESTED') throw new Problem('BOOKING_CLOSED')
        if (now >= b.startAt) throw new Problem('ALREADY_STARTED')
        required(await store.shifts.findOne({
          _id:b.shiftId,ownerId:user.id,status:'BOOKED',bookingId,version:b.shift.version
        },{session}),'BOOKING_CLOSED',409)
        patch.status = event = 'CONFIRMED'
        break
      }
      case 'cancel':
      case 'complete': {
        if (!b.active || (b.status !== 'CONFIRMED' && !(action.kind === 'cancel' && b.status === 'REQUESTED'))) {
          throw new Problem('BOOKING_CLOSED')
        }
        if (action.kind === 'cancel' && !owner && b.status === 'CONFIRMED') throw new Problem('OWNER_ONLY_CANCELLATION',403)
        if (action.kind === 'cancel' && now >= b.startAt) throw new Problem('ALREADY_STARTED')
        if (action.kind === 'complete' && now < b.endAt) throw new Problem('TOO_EARLY')
        const reopen = action.kind === 'cancel' && !owner
        const status = action.kind === 'cancel' ? 'CANCELLED' : action.noShow ? 'NO_SHOW' : 'COMPLETED'
        event = status
        patch.status = status
        patch.active = false
        if (action.kind === 'cancel') patch.reason = action.reason
        if (status === 'NO_SHOW') await report('NO_SHOW')
        removeMeeting = true
        await closeShift(reopen ? 'OPEN' : status, reopen)
        break
      }
      case 'payment': {
        if (b.status === 'CANCELLED' || b.status === 'REQUESTED' || b.status === 'EXPIRED') throw new Problem('BOOKING_CLOSED')
        if (action.action === 'dispute') {
          if (b.payment === 'DISPUTED') throw new Problem('PAYMENT_CONFLICT')
          patch.payment = 'DISPUTED'
          await report('PAYMENT_DISPUTED')
        } else if (action.action === 'paid') {
          if (!owner) throw new Problem('FORBIDDEN',403)
          if (b.payment !== 'PENDING') throw new Problem('PAYMENT_CONFLICT')
          patch.payment = 'PAID'
        } else {
          if (owner) throw new Problem('FORBIDDEN',403)
          if (b.payment !== 'PAID') throw new Problem('PAYMENT_CONFLICT')
          patch.payment = 'RECEIVED'
          if (b.active && b.status === 'CONFIRMED') {
            closeOnReceipt = true
            patch.status = 'COMPLETED'
            patch.active = false
            removeMeeting = true
            await closeShift('COMPLETED')
          }
        }
        event = patch.payment
        break
      }
      case 'review': {
        if (b.status!=='COMPLETED' || b.workerId===user.id) throw new Problem('REVIEW_INELIGIBLE')
        if (privateText(action.comment)) throw new Problem('PRIVATE_TEXT',400)
        if (await store.reviews.findOne({bookingId},{session})) throw new Problem('ALREADY_REVIEWED')
        const {rating,tags,comment} = action
        try {
          await store.reviews.insertOne({_id:id(),bookingId,workerId:b.workerId,ownerId:user.id,rating,tags,comment,at:now},{session})
        } catch(e) {
          if (duplicate(e)) throw new Problem('ALREADY_REVIEWED')
          throw e
        }
        event = 'REVIEWED'
        break
      }
      case 'report':
        if (action.reviewId) {
          if (owner) throw new Problem('FORBIDDEN',403)
          required(await store.reviews.findOne({_id:action.reviewId,bookingId,workerId:user.id},{session}))
        }
        await report(action.reason,action.reviewId)
        event = 'REPORTED'
        break
    }
    const guardActive = action.kind === 'approve' || action.kind === 'cancel' || action.kind === 'complete' || closeOnReceipt
    const historyUpdate = closeOnReceipt
      ? {$each:[stamp(event,user.role,now),stamp('COMPLETED',user.role,now)]}
      : stamp(event,user.role,now)
    const updated = required(await store.bookings.findOneAndUpdate(
      {...selector,...(guardActive && {active:true})},
      {...(Object.keys(patch).length && {$set:patch}),...(removeMeeting && {$unset:{meeting:''}}),
        $push:{history:historyUpdate}},{session,returnDocument:'after'}
    ),'BOOKING_CLOSED',409)
    if (event !== 'REPORTED') await notify(store,session,updated,event,now,user.id)
  })
}

export async function reconcileSettled(store:Store) {
  const stuck = await store.bookings.find({active:true,status:'CONFIRMED',payment:'RECEIVED'},{projection:{_id:1,workerId:1}}).toArray()
  for (const item of stuck) {
    await store.transaction(async session=>{
      await lockSchedule(store,session,item.workerId)
      const b = await store.bookings.findOne({_id:item._id,active:true,status:'CONFIRMED',payment:'RECEIVED'},{session})
      if (!b) return
      const now = store.now()
      const changed = await store.shifts.updateOne(
        {_id:b.shiftId,status:'BOOKED',bookingId:b._id,version:b.shift.version},
        {$set:{status:'COMPLETED'},$inc:{version:1},
          $push:{changes:{actor:b.workerId,action:'COMPLETED',at:now,version:b.shift.version+1}}
        },{session}
      )
      if (!changed.matchedCount) return
      await store.bookings.updateOne(
        {_id:b._id,active:true},
        {$set:{status:'COMPLETED',active:false},$unset:{meeting:''},
          $push:{history:stamp('COMPLETED','worker',now)}
        },{session}
      )
    })
  }
}

const feedback = (r:Omit<Review,'id'>&{_id:string}):Review => ({id:r._id,rating:r.rating,tags:r.tags,comment:r.comment})
export async function stats(store:Store,workerId:string) {
  required(await store.users.findOne({_id:workerId,role:'worker'},{projection:{_id:1}}))
  const complete = await store.bookings.find({workerId,$or:[{status:'COMPLETED'},{status:'CONFIRMED',payment:'RECEIVED'}]},{projection:{_id:1}}).toArray()
  const reviews = await store.reviews.find({workerId,hidden:{$ne:true},bookingId:{$in:complete.map(b=>b._id)}})
    .sort({at:-1}).toArray()
  const count = reviews.length
  const rating = count ? +(reviews.reduce((sum,row)=>sum+row.rating,0)/count).toFixed(1) : null
  return {count,rating,completed:complete.length,reviews:reviews.slice(0,5).map(feedback)}
}

export async function visibleBooking(store:Store,user:Actor,bookingId:string):Promise<Booking> {
  const selector = membership(user,bookingId)
  const b = required(await store.bookings.findOne(selector))
  const {shift,status,payment,history,reason} = b
  const effective = bookingStatus(b)
  const result:Booking = {
    id:bookingId,
    shift:effective==='COMPLETED'&&status==='CONFIRMED'?{...shift,status:'COMPLETED'}:shift,
    status:effective,payment,history,reason
  }
  const review = await store.reviews.findOne({bookingId,hidden:{$ne:true}})
  if (review) result.review = feedback(review)
  result.reported = !!await store.reports.findOne({bookingId,resolvedAt:{$exists:false}})
  const owner = user.role === 'owner'
  if (effective === 'REQUESTED') {
    if (store.now() >= b.startAt) result.status = 'EXPIRED'
    else if (owner) {
      const {name} = required(await store.users.findOne({_id:b.workerId}))
      const {data} = required(await store.profiles.findOne({_id:b.workerId}))
      result.applicant = {name,area:data.area}
    }
  }
  if (owner) result.workerId = b.workerId
  if (b.active && effective === 'CONFIRMED') {
    const otherId = owner ? b.workerId : b.ownerId
    const {name,phone} = required(await store.users.findOne({_id:otherId}))
    const profile = required(await store.profiles.findOne({_id:otherId})).data
    const contact = owner ? {
      name,phone,area:profile.area,experience:profile.experience,
      rating:(await stats(store,b.workerId)).rating ?? undefined,meeting:b.meeting
    } : {name,phone,area:shift.area,address:b.worksite.address,instructions:b.worksite.instructions}
    // A previous lookup may have yielded to cancellation or completion.
    if (await store.bookings.findOne({...selector,active:true},{projection:{_id:1}})) result.contact = contact
  }
  return result
}
