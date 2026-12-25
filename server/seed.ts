import bcrypt from 'bcryptjs'
import { areas, day, iso, type Profile, type ShiftInput, type Role } from '../shared/model.js'
import { type Store, type Post, type Reservation, id, duplicate } from './db.js'
import { listing, timedTerms } from './shifts.js'

const at = (name:string) => areas.find(a=>a.name===name)!.point
const workerProfile:Profile = {
  area:'West Mambalam',point:at('West Mambalam'),radius:5,skills:'Customer service, stocking',
  experience:'Six months in a neighbourhood shop',languages:'Tamil, English',categories:['Textiles','Bakery']
}

export async function seed(store:Store) {
  if (!store.demo) throw new Error('Demo data is disabled.')
  if (await store.users.findOne({},{projection:{_id:1}})) return
  const hash = await bcrypt.hash('Demo1234',11)
  const now = store.now()
  const today = day(now)
  const tomorrow = day(new Date(+now+86400000))
  const yesterday = day(new Date(+now-86400000))
  const accounts:{role:Role;name:string;data:Profile}[] = [
    {role:'owner',name:'Priya Raman',data:{
      shopName:'Loom Lane Textiles',category:'Textiles',area:'T. Nagar',point:at('T. Nagar'),
      address:'14, Rose Market Lane, T. Nagar, Chennai',opens:'10:00',closes:'17:00'
    }},
    {role:'owner',name:'Arun Kumar',data:{
      shopName:'Butter & Crumb',category:'Bakery',area:'Ashok Nagar',point:at('Ashok Nagar'),
      address:'22, Mango Walk, Ashok Nagar, Chennai',opens:'09:00',closes:'20:00'
    }},
    {role:'worker',name:'Kavya Selvan',data:workerProfile},
    {role:'worker',name:'Karthik Mani',data:{...workerProfile,experience:''}},
    {role:'worker',name:'Meena Ravi',data:workerProfile},
    {role:'owner',name:'Vijay Anand',data:{
      shopName:'Paper Street Stationery',category:'Stationery',area:'Saidapet',point:at('Saidapet'),
      address:'7, Park Lane, Saidapet, Chennai',opens:'09:30',closes:'18:30'
    }}
  ]
  const ids = accounts.map(()=>id())
  const posts:Post[] = []
  const bookings:Reservation[] = []
  const add = (shop:number,date:string,fields: Partial<ShiftInput>, booked?:'COMPLETED'|'BOOKED')=>{
    const p = accounts[shop].data
    const terms:ShiftInput = {
      role:'Counter assistant',category:p.category!,area:p.area,point:p.point,address:p.address!,
      skills:'Customer service',languages:'Tamil',instructions:'Ask for the shop manager at the main counter.',
      duties:'Fold sarees, organize shelves and help customers find sizes.',
      start:'10:00',end:'17:00',date,basis:'hourly',amount:10000,method:'UPI',due:'End of shift',...fields
    }
    const ownerId = ids[shop]
    const row:Post = {
      _id:id(),ownerId,shopName:p.shopName!,...timedTerms(terms),publishKey:id(),fingerprint:id(),
      version:1,status:'OPEN',changes:[{actor:ownerId,action:'OPEN',at:new Date(iso(date,'07:00')),version:1}]
    }
    posts.push(row)
    if (!booked) return
    const workerId = ids[4]
    const confirmedAt = new Date(iso(date,'08:00'))
    row.bookingId=id()
    row.status='BOOKED'
    row.version=2
    row.changes.push({actor:workerId,action:'BOOKED',at:confirmedAt,version:2})
    const booking:Reservation = {
      _id:row.bookingId,shiftId:row._id,ownerId,workerId,startAt:row.startAt,endAt:row.endAt,
      status:'CONFIRMED',active:true,payment:'PENDING',shift:listing(store,row),
      worksite:{address:row.address,point:row.point,instructions:row.instructions},
      history:[{action:'REQUESTED',by:'worker',at:new Date(+confirmedAt-60000).toISOString()},
        {action:'CONFIRMED',by:'owner',at:confirmedAt.toISOString()}]
    }
    if (booked==='COMPLETED') {
      row.status='COMPLETED'
      row.version=3
      row.changes.push({actor:ownerId,action:'COMPLETED',at:row.endAt,version:3})
      booking.status='COMPLETED'
      booking.active=false
      booking.history.push({action:'COMPLETED',by:'owner',at:row.endAt.toISOString()})
    }
    bookings.push(booking)
  }
  for (const date of [today,tomorrow]) {
    add(0,date,{})
    add(1,date,{
      role:'Bakery assistant',start:'10:00',end:'14:30',amount:12000,method:'Cash',
      duties:'Pack fresh loaves, arrange the pastry display and help serve customers.'
    })
    add(5,date,{
      role:'Shop assistant',start:'11:00',end:'18:00',amount:75000,basis:'fixed',
      duties:'Arrange notebooks, label stationery and pack school orders.',skills:'Organizing'
    })
    add(0,date,{
      role:'Stock assistant',start:'14:00',end:'19:00',amount:11000,
      duties:'Sort deliveries by size and help the team restock the sales floor.',skills:'Stocking'
    })
    add(1,date,{
      role:'Evening cashier',start:'17:00',end:'21:00',amount:60000,basis:'fixed',
      duties:'Take takeaway orders, handle the register and close the counter.',skills:'Billing'
    })
  }
  add(0,today,{role:'Floor assistant',start:'12:00',end:'18:00'},'BOOKED')
  add(0,yesterday,{role:'Sales assistant'},'COMPLETED')
  try {
    await store.transaction(async session=>{
      await store.metadata.insertOne({_id:'demo',at:now},{session})
      await store.users.insertMany(accounts.map(({role,name},i)=>({_id:ids[i],name,role,hash,phone:String(9000000001+i)})),{session})
      await store.profiles.insertMany(accounts.map(({data},i)=>({_id:ids[i],data,revision:0})),{session})
      await store.shifts.insertMany(posts,{session})
      await store.bookings.insertMany(bookings,{session})
      await store.notifications.insertMany(bookings.flatMap(b=>[b.workerId,b.ownerId].map(userId=>({
        _id:id(),eventId:b._id+'-seed',userId,kind:b.status,bookingId:b._id,read:false,at:b.history.at(-1)!.at
      }))),{session})
    })
  } catch(e) {
    if (!duplicate(e) || !await store.metadata.findOne({_id:'demo'})) throw e
  }
}
