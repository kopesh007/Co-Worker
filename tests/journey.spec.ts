import {test,expect,type Page} from '@playwright/test'
import {MongoClient} from 'mongodb'
import {tables} from '../server/db.js'
import {type Booking} from '../shared/model'
import {brand} from '../shared/brand'
import {mkdir} from 'node:fs/promises'

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
async function capture(p:Page,name:string){
 await p.evaluate(()=>document.fonts.ready.then(()=>null))
 await p.waitForTimeout(440)
 await p.screenshot({path:'doc/captures/'+name+'.png',fullPage:false,animations:'disabled'})
}
async function read(p:Page,id:string):Promise<Booking>{
 const result=await p.request.get('/api/bookings/'+id)
 expect(result.ok()).toBeTruthy()
 return result.json()
}
async function action(p:Page,name:string){
 await button(p,name).click()
 await button(p,'Confirm · '+name).click()
 await expect(p.getByRole('dialog')).toHaveCount(0)
}
async function signIn(p:Page,name:string){
 await p.goto('/signin')
 await button(p,name).click()
 await expect(p.locator('.main-nav')).toBeVisible()
}
test('8 AM opening, two simultaneous requests, owner approval, completion, settlement and feedback',async({browser,baseURL})=>{
 test.skip(!process.env.PLAYWRIGHT_MONGO,'Runs on the isolated test replica only')
 test.setTimeout(210000)
 await mkdir('doc/captures',{recursive:true})
 const dbClient=await MongoClient.connect(process.env.PLAYWRIGHT_MONGO!)
 const db=tables(dbClient.db())
 const issues:string[]=[]
 const sessions=await Promise.all(Array.from({length:3},()=>browser.newContext({baseURL,viewport:{width:1440,height:960},timezoneId:'Asia/Kolkata',reducedMotion:'reduce'})))
 try{
 const [owner,a,b]=await Promise.all(sessions.map(s=>s.newPage()))
 for(const p of [owner,a,b]){
  p.on('pageerror',e=>issues.push(e.message))
  p.on('response',r=>{if(r.status()>=400&&r.status()!==409)issues.push(r.url()+' '+r.status())})
 }
 await owner.goto('/')
 await expect(owner).toHaveTitle(brand.name+' · Local shifts in Chennai')
 await expect(owner.locator('header .logo')).toHaveText(brand.name)
 await capture(owner,'welcome')
 await owner.goto('/signin')
 await expect(button(owner,'Owner · Priya')).toBeVisible()
 await capture(owner,'signin')
 const phone=await a.context().newPage()
 await phone.setViewportSize({width:390,height:844})
 await phone.goto('/')
 await expect(phone.locator('.art img')).toBeVisible()
 await capture(phone,'mobile')
 await Promise.all([signIn(owner,'Owner · Priya'),signIn(a,'Worker · Kavya'),signIn(b,'Worker · Karthik')])
 await owner.goto('/owner/post')
 await owner.getByLabel('Role',{exact:true}).fill('Counter assistant')
 await owner.getByLabel('Duties').fill('Fold sarees, organize shelves and help customers find sizes.')
 await button(owner,'Continue').click()
 await button(owner,'Today').click()
 await button(owner,'Full shop day').click()
 await button(owner,'Continue').click()
 await owner.getByLabel('Amount (₹)').fill('100')
 await button(owner,'UPI').click()
 await expect(owner.locator('.own-pay')).toContainText('₹700')
 await capture(owner,'pay-preview')
 // The seeded listing already has these terms. Do not create a second opening.
 await owner.goto('/owner')
 await expect(a.getByText('Will this shift fit?')).toBeVisible()
 const cards=a.getByRole('article')
 await expect(cards.first()).toContainText('₹700')
 await capture(a,'nearest')
 await phone.goto('/worker')
 const counter=phone.getByRole('article').filter({hasText:'Counter assistant'})
 await expect(counter).toBeVisible()
 await capture(phone,'mobile-feed')
 await counter.getByRole('button',{name:'View shift'}).click()
 await button(phone,'Review shift').click()
 await expect(button(phone,'Request shift · ₹700')).toBeEnabled()
 await capture(phone,'mobile-review')
 await phone.close()
 const workers=[a,b]
 await Promise.all(workers.map(async p=>{
  await p.getByRole('article').filter({hasText:'Counter assistant'}).getByRole('button',{name:'View shift'}).click()
  await button(p,'Review shift').click()
  await expect(button(p,'Request shift · ₹700')).toBeEnabled()
 }))
 let release!:()=>void
 const barrier=new Promise<void>(resolve=>{release=resolve})
 let waiting=0
 for(const p of workers)await p.route('**/api/shifts/*/accept',async route=>{
  if(++waiting===2)release()
  await barrier
  await route.continue()
 })
 const results=await Promise.all(workers.map(async p=>{
  const response=p.waitForResponse(r=>r.url().endsWith('/accept'))
  await button(p,'Request shift · ₹700').click()
  return await response
 }))
 expect(results.map(r=>r.status()).sort()).toEqual([200,409])
 const winner=results.findIndex(r=>r.ok())
 const won=workers[winner],lost=workers[1-winner]
 const booked=await results[winner].json() as Booking
 const id=booked.id
 expect(booked.shift.total).toBe(70000)
 expect((await results[1-winner].json()).code).toBe('SHIFT_TAKEN')
 await expect(lost.getByText('Another worker already requested this shift')).toBeVisible()
 await expect(lost.getByText('Other shifts nearby')).toBeVisible()
 await expect(won.getByText('Request sent')).toBeVisible()
 await capture(lost,'alternatives')
 await capture(won,'confirmation')
 const row=await db.bookings.findOne({_id:id})
 expect(row).toMatchObject({active:true,status:'REQUESTED',payment:'PENDING'})
 expect(await db.shifts.findOne({_id:booked.shift.id})).toMatchObject({bookingId:id,status:'BOOKED'})
 expect(await db.notifications.countDocuments({bookingId:id})).toBe(2)
 const name=winner===0?'Kavya Selvan':'Karthik Mani'
 await expect(owner.getByText(name).first()).toBeVisible()
 expect((await read(owner,id)).contact).toBeUndefined()
 await owner.getByRole('link',{name:'Review request'}).first().click()
 await expect(button(owner,'Accept request')).toBeVisible()
 await capture(owner,'owner-request')
 await action(owner,'Accept request')
 await expect(owner.getByRole('button',{name:'Cancel booking'})).toBeVisible()
 expect((await read(owner,id)).contact?.name).toBe(name)
 expect((await read(won,id)).status).toBe('CONFIRMED')
 expect((await lost.request.get('/api/bookings/'+id)).status()).toBe(404)
 await won.getByRole('link',{name:'View my shift'}).click()
 await expect(won.getByText(/Rose Market Lane/)).toBeVisible()
 await expect(button(won,'Cancel booking')).toHaveCount(0)
 await expect(button(won,'Withdraw request')).toHaveCount(0)
 await capture(won,'confirmed-slip')
 const dl=won.waitForEvent('download')
 await button(won,'Add to calendar').click()
 expect((await dl).suggestedFilename()).toMatch(/\.ics$/)
 await won.reload()
 await expect(won.getByText(/Rose Market Lane/)).toBeVisible()
 const session=await (await owner.request.get('/api/session')).json()
 const tick=await owner.request.post('/api/demo/time',{data:{now:'2026-12-25T17:15:00+05:30'},headers:{'X-CSRF-Token':session.csrf}})
 expect(tick.ok()).toBe(true)
 await owner.goto('/booking/'+id)
 await action(owner,'Mark complete')
 await expect(won.getByText(/Rose Market Lane/)).toHaveCount(0)
 expect((await read(won,id)).contact).toBeUndefined()
 expect((await read(owner,id)).contact).toBeUndefined()
 await action(owner,'Mark as paid')
 expect((await read(won,id)).payment).toBe('PAID')
 await action(won,'Confirm receipt')
 expect((await read(owner,id)).payment).toBe('RECEIVED')
 await owner.getByRole('radio',{name:'5 stars'}).check({force:true})
 await owner.getByLabel('Punctual').check()
 await owner.getByLabel('Organized').check()
 await owner.getByLabel(/Work-related comment/).fill('Arrived on time and kept the shelves organised during the evening rush.')
 await expect(owner.locator('.toast')).toBeHidden()
 await owner.setViewportSize({width:1440,height:1190})
 await owner.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
 await capture(owner,'review')
 await button(owner,'Submit review').click()
 await expect(owner.getByText(/1 review$/)).toBeVisible()
 await expect(won.getByText(/Arrived on time/)).toBeVisible()
 expect(await db.bookings.findOne({_id:id})).toMatchObject({active:false,status:'COMPLETED',payment:'RECEIVED'})
 expect(await db.reviews.findOne({bookingId:id})).toMatchObject({rating:5})
 expect(await db.reviews.countDocuments({bookingId:id})).toBe(1)
 await button(won,'Notifications').click()
 await button(won,'Mark all as read').click()
 await expect(button(won,'Mark all as read')).toHaveCount(0)
 await won.keyboard.press('Escape')
 await button(won,'தமிழ்').click()
 for(const width of [320,390,768,1024,1440]){
  await won.setViewportSize({width,height:850})
  await expect.poll(()=>won.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
 }
 expect(issues).toEqual([])
 }finally{await dbClient.close();await Promise.all(sessions.map(s=>s.close()))}
})

test('early payment and worker receipt closes the booking before end time and clears Today',async({browser,baseURL})=>{
 test.skip(!process.env.PLAYWRIGHT_MONGO,'Runs on the isolated test replica only')
 test.setTimeout(120000)
 const sessions=await Promise.all([
  browser.newContext({baseURL,viewport:{width:1440,height:960},timezoneId:'Asia/Kolkata',reducedMotion:'reduce'}),
  browser.newContext({baseURL,viewport:{width:1440,height:960},timezoneId:'Asia/Kolkata',reducedMotion:'reduce'})
 ])
 const issues:string[]=[]
 try{
  const [owner,worker]=await Promise.all(sessions.map(s=>s.newPage()))
  for(const p of [owner,worker]){
   p.on('pageerror',e=>issues.push(e.message))
   p.on('response',r=>{if(r.status()>=400)issues.push(r.url()+' '+r.status())})
  }
  await Promise.all([signIn(owner,'Owner · Priya'),signIn(worker,'Worker · Kavya')])
  const ownerSession=await (await owner.request.get('/api/session')).json()
  const ownerCsrf=ownerSession.csrf
  const originalNow=ownerSession.now
  const workerCsrf=(await (await worker.request.get('/api/session')).json()).csrf
  try{
   // Move clock to a future shift morning so this test is independent of previous test state.
   expect((await owner.request.post('/api/demo/time',{data:{now:'2026-12-28T08:00:00+05:30'},headers:{'X-CSRF-Token':ownerCsrf}})).ok()).toBe(true)
   const shiftRes=await owner.request.post('/api/shifts',{
    data:{
     role:'Early finish test',category:'Textiles',duties:'Sort stock for morning delivery.',
     area:'T. Nagar',address:'12 Test Lane, T. Nagar',point:[80.2337,13.0418],
     skills:'Sorting',languages:'Tamil',instructions:'Use side door.',
     date:'2026-12-28',start:'10:00',end:'17:00',basis:'fixed',amount:50000,method:'Cash',due:'End of shift'
    },
    headers:{'X-CSRF-Token':ownerCsrf,'Idempotency-Key':'early-shift-'+Date.now()}
   })
   expect(shiftRes.ok()).toBe(true)
   const shift=await shiftRes.json()
   const reqRes=await worker.request.post('/api/shifts/'+shift.id+'/accept',{
    data:{version:shift.version},
    headers:{'X-CSRF-Token':workerCsrf,'Idempotency-Key':'early-req-'+Date.now()}
   })
   expect(reqRes.ok()).toBe(true)
   const booking=await reqRes.json() as Booking
   expect((await owner.request.post('/api/bookings/'+booking.id+'/approve',{data:{},headers:{'X-CSRF-Token':ownerCsrf}})).ok()).toBe(true)
   // Move clock into the middle of the shift (before 17:00 end time).
   expect((await owner.request.post('/api/demo/time',{data:{now:'2026-12-28T11:30:00+05:30'},headers:{'X-CSRF-Token':ownerCsrf}})).ok()).toBe(true)
   await owner.goto('/owner')
   await expect(owner.locator('.own-ticket')).toContainText('In progress')
   await owner.goto('/booking/'+booking.id)
   await action(owner,'Mark as paid')
   await owner.goto('/owner')
   await expect(owner.locator('.own-ticket')).toContainText('Awaiting receipt')
   await expect(owner.locator('.own-ticket')).toContainText('You marked paid')
   await worker.goto('/booking/'+booking.id)
   await action(worker,'Confirm receipt')
   await expect(worker.locator('.toast')).toContainText('Receipt confirmed · Shift completed')
   await expect(worker.getByText('Shift completed').first()).toBeVisible()
   await expect(worker.getByText('Use side door.')).toHaveCount(0)
   await owner.goto('/owner')
   await expect(owner.getByText('Early finish test')).toHaveCount(0)
   await expect(owner.locator('.own-ticket')).toHaveCount(0)
   await owner.goto('/owner/history')
   await button(owner,'Completed').click()
   const card=owner.getByRole('article').filter({hasText:'Early finish test'})
   await expect(card).toContainText('Completed')
   await expect(card).toContainText('Worker confirmed receipt')
   await owner.goto('/booking/'+booking.id)
   await expect(owner.getByText('Rate this worker')).toBeVisible()
   expect(issues).toEqual([])
  }finally{
   await owner.request.post('/api/demo/time',{data:{now:originalNow},headers:{'X-CSRF-Token':ownerCsrf}})
  }
 }finally{
  await Promise.all(sessions.map(s=>s.close()))
 }
})
