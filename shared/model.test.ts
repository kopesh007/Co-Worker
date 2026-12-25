import {test} from 'node:test'
import assert from 'node:assert/strict'
import {areas,bookingStatus,calculate,day,iso,registerSchema,reviewSchema,searchSchema,shiftSchema,type ShiftInput} from './model'
import {nearbySort} from '../server/shifts.js'
import {suggestedStart,amountInPaise,checkTime,draftFrom} from '../web/owner/draft'
import {filterParams,readFilters,searchBody} from '../web/worker/filters'

const sample:ShiftInput={role:'Counter assistant',category:'Textiles',skills:'',languages:'',instructions:'',duties:'Help at the counter',area:areas[0].name,point:areas[0].point,address:'12 South Lane',date:'2026-12-25',start:'10:00',end:'17:00',basis:'hourly',amount:10000,method:'UPI',due:'End of shift'}
const eight='2026-12-25T08:00:00+05:30'

test('Asia/Kolkata calendar, leap years and midnight boundaries',()=>{
 assert.equal(day('2026-12-31T18:29:59.999Z'),'2026-12-31')
 assert.equal(day('2026-12-31T18:30:00Z'),'2027-01-01')
 assert.equal(iso('2026-12-25','10:00'),'2026-12-25T04:30:00.000Z')
 assert.equal(shiftSchema.safeParse({...sample,date:'2024-02-29'}).success,true)
 for(const date of ['2026-02-29','2026-04-31','2026-13-01','26-12-25'])assert.equal(shiftSchema.safeParse({...sample,date}).success,false)
})
test('all scheduled minutes are paid, with one half-up rounding step',()=>{
 assert.deepEqual(calculate(sample),{minutes:420,total:70000,startAt:'2026-12-25T04:30:00.000Z',endAt:'2026-12-25T11:30:00.000Z'})
 assert.equal(calculate({...sample,amount:12000,end:'14:30'}).total,54000)
 assert.equal(calculate({...sample,basis:'fixed',amount:75000,end:'14:30'}).total,75000)
 assert.equal(calculate({...sample,amount:101,end:'10:30'}).total,51)
 assert.equal(calculate({...sample,amount:10000,end:'10:01'}).total,167)
 assert.equal(amountInPaise('456.78'),45678)
 assert.equal(amountInPaise('1.001'),0)
})
test('invalid work, pay, schedule or location cannot be published',()=>{
 assert.ok(shiftSchema.safeParse(sample).success)
 for(const change of [{amount:0},{amount:-1},{amount:1.5},{start:'17:00'},{end:'00:01'},{end:'24:00'},{start:'25:30'},{point:[80,91]},{point:[-181,13]},{role:'  '},{total:6}]){
  assert.equal(shiftSchema.safeParse({...sample,...change}).success,false)
 }
 assert.equal(checkTime(sample,eight,s=>s),'')
 assert.ok(checkTime(sample,iso(sample.date,sample.start),s=>s))
})
test('a partially elapsed shop day gets a future suggestion and a closed day rolls over',()=>{
 const profile={area:sample.area,point:sample.point,opens:sample.start,closes:sample.end}
 assert.equal(suggestedStart(iso(sample.date,'10:12')),'10:15')
 assert.equal(suggestedStart(iso(sample.date,'23:55')),'')
 assert.equal(draftFrom(profile,eight).date,sample.date)
 assert.equal(draftFrom(profile,iso(sample.date,'18:00')).date,'2026-12-26')
})
test('strict account and review inputs',()=>{
 const user={name:'Demo',role:'worker',phone:'+91 90000 00003',password:'long enough'}
 assert.ok(registerSchema.safeParse(user).success)
 for(const change of [{name:''},{role:'admin'},{phone:'12345'},{password:'short'},{id:'bad'}])assert.ok(!registerSchema.safeParse({...user,...change}).success)
 for(const rating of [-1,0,1.5,6,'5'])assert.ok(!reviewSchema.safeParse({rating,tags:[],comment:''}).success)
 assert.ok(reviewSchema.safeParse({rating:5,tags:['Punctual'],comment:''}).success)
})
test('ordering is distance, then start time and stable ID, all ascending',()=>{
 assert.deepEqual(Object.entries(nearbySort),[['distance',1],['startAt',1],['_id',1]])
})
test('filter round trip retains window and money without precise coordinates',()=>{
 const profile={area:sample.area,point:sample.point}
 const origin={key:'temporary',point:areas[1].point}
 const f=readFilters(new URLSearchParams('radius=3&from=10:00&to=17:00&minimum=550.50&category=Textiles&origin=temporary'),profile,sample.date,origin)
 assert.equal(f.minimum,55050)
 const url=filterParams(f,origin)
 assert.ok(!url.toString().includes('80.22265'))
 assert.deepEqual(readFilters(url,profile,sample.date,origin),f)
 assert.equal(readFilters(url,profile,sample.date).gps,false)
 assert.ok(searchSchema.safeParse(searchBody(f)).success)
 for(const change of [{radius:0},{radius:101},{to:'09:00'},{minimum:-1}])assert.ok(!searchSchema.safeParse({...searchBody(f),...change}).success)
})
test('effective booking status marks confirmed and receipt-verified bookings as completed',()=>{
 assert.equal(bookingStatus({status:'CONFIRMED',payment:'RECEIVED'}),'COMPLETED')
 assert.equal(bookingStatus({status:'CONFIRMED',payment:'PAID'}),'CONFIRMED')
 assert.equal(bookingStatus({status:'CONFIRMED',payment:'PENDING'}),'CONFIRMED')
 assert.equal(bookingStatus({status:'CONFIRMED',payment:'DISPUTED'}),'CONFIRMED')
 assert.equal(bookingStatus({status:'NO_SHOW',payment:'RECEIVED'}),'NO_SHOW')
 assert.equal(bookingStatus({status:'CANCELLED',payment:'PENDING'}),'CANCELLED')
 assert.equal(bookingStatus({status:'REQUESTED',payment:'PENDING'}),'REQUESTED')
})
