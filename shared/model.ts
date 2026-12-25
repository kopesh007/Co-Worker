import {z} from 'zod'

export const categories = ['Textiles','Bakery','Stationery','Grocery','Restaurant','Other'] as const
export type Category = typeof categories[number]
export type Role = 'worker'|'owner'
export type Point = [number,number]
export const areas:{name:string, point:Point}[] = [
 {name:'T. Nagar',point:[80.2337,13.0418]},
 {name:'West Mambalam',point:[80.22265,13.0418]},
 {name:'Adyar',point:[80.2565,13.0012]},
 {name:'Anna Nagar',point:[80.209,13.085]},
 {name:'Ashok Nagar',point:[80.2121,13.0354]},
 {name:'Besant Nagar',point:[80.2667,13.0003]},
 {name:'Guindy',point:[80.2206,13.0067]},
 {name:'Kodambakkam',point:[80.2245,13.0521]},
 {name:'Koyambedu',point:[80.1945,13.0694]},
 {name:'Mylapore',point:[80.2676,13.0339]},
 {name:'Nandanam',point:[80.2428,13.0315]},
 {name:'Nungambakkam',point:[80.2425,13.0604]},
 {name:'Royapettah',point:[80.2642,13.054]},
 {name:'Saidapet',point:[80.2221,13.0196]},
 {name:'Teynampet',point:[80.2478,13.0405]},
 {name:'Vadapalani',point:[80.211,13.0500]},
 {name:'Velachery',point:[80.218,12.9796]}
]

const role=z.enum(['worker','owner'])
const phone=z.string().trim().max(24).regex(/^(?:(?:\+?91|0)[ -]?)?[6-9](?:[ -]?\d){9}$/)
const password=z.string().min(8).max(72).refine(v=>new TextEncoder().encode(v).length<=72)
const required=(n:number)=>z.string().trim().min(1).max(n)
const short=z.string().trim().max(160)
const time=z.iso.time({precision:-1})
const point=z.tuple([z.number().min(-180).max(180),z.number().min(-90).max(90)])
const category=z.enum(categories)
const radius=z.number().positive().max(100)
export const registerSchema=z.strictObject({name:required(80),phone,password,role})
export const loginSchema=z.strictObject({phone,password,role:role.optional()})
export const profileSchema=z.strictObject({
 area:required(80),point,shopName:required(90).optional(),category:category.optional(),address:required(300).optional(),opens:time.optional(),closes:time.optional(),skills:short.optional(),experience:z.string().trim().max(400).optional(),languages:short.optional(),availability:short.optional(),radius:radius.optional(),categories:z.array(category).max(6).optional()
}).refine(p=>!(p.opens&&p.closes)||p.closes>p.opens)
export type Profile=z.infer<typeof profileSchema>
export interface User {id:string;name:string;role:Role;phone:string;profile?:Profile}
export interface Session {user:User|null;csrf:string;now:string;demo:boolean}

const basis=z.enum(['hourly','fixed'])
export const shiftSchema=z.strictObject({
 role:required(80),category,duties:required(500),area:required(80),address:required(300),point,
 skills:short,languages:short,instructions:z.string().trim().max(400),date:z.iso.date(),start:time,end:time,
 basis,amount:z.number().int().positive().max(100000000),method:z.enum(['Cash','UPI']),due:required(120)
}).refine(s=>s.end>s.start,{path:['end']}).refine(s=>calculate(s).total>0,{path:['amount']})
export type ShiftInput=z.infer<typeof shiftSchema>
export interface Shift extends Omit<ShiftInput,'address'|'point'|'instructions'> {
 address?:string;point?:Point;instructions?:string;id:string;shopName:string;version:number;
 status:'OPEN'|'BOOKED'|'COMPLETED'|'CANCELLED'|'EXPIRED'|'WITHDRAWN'|'NO_SHOW'
 total:number;minutes:number;startAt:string;endAt:string;distance?:number;saved?:boolean;bookingId?:string
}
export const searchSchema=z.strictObject({date:z.iso.date(),point,radius,from:time.optional(),to:time.optional(),category:category.optional(),basis:basis.optional(),minimum:z.number().int().nonnegative().max(2400000000).optional(),page:z.number().int().min(0).max(1000).optional(),alternativeTo:required(100).optional()}).refine(s=>!(s.from&&s.to)||s.from<s.to)
export type Search=z.infer<typeof searchSchema>
export const acceptSchema=z.strictObject({version:z.number().int().positive(),meeting:required(240).optional()})
export const reviewTags=['Punctual','Helpful with customers','Organized'] as const
export const reviewSchema=z.strictObject({rating:z.number().int().min(1).max(5),tags:z.array(z.enum(reviewTags)).max(3),comment:z.string().trim().max(300)})
export interface Review extends z.infer<typeof reviewSchema> {id:string}
export interface Booking {
 id:string;shift:Shift;status:'REQUESTED'|'EXPIRED'|'CONFIRMED'|'CANCELLED'|'COMPLETED'|'NO_SHOW';
 payment:'PENDING'|'PAID'|'RECEIVED'|'DISPUTED'
 applicant?:{name:string;area:string}
 contact?:{name:string;phone:string;area:string;experience?:string;rating?:number|null;meeting?:string;address?:string;instructions?:string}
 workerId?:string;review?:Review;reason?:string;reported?:boolean;history:{action:string;by:Role;at:string}[]
}
export interface Notice {id:string;kind:string;bookingId:string;at:string;read:boolean}

export function bookingStatus(b:Pick<Booking,'status'|'payment'>):Booking['status']{
 return b.status==='CONFIRMED'&&b.payment==='RECEIVED'?'COMPLETED':b.status
}

// Chennai uses UTC+05:30 year-round.
export function day(now:Date|string){return new Date(new Date(now).getTime()+19800000).toISOString().slice(0,10)}
export function iso(date:string,time:string){return new Date(date+'T'+time+':00+05:30').toISOString()}
export function calculate(s:{date:string;start:string;end:string;basis:'fixed'|'hourly';amount:number}){
 const minutesAt=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(3,5))
 const minutes=minutesAt(s.end)-minutesAt(s.start)
 const total=s.basis==='fixed'?s.amount:Math.floor((s.amount*minutes+30)/60)
 const stamp=(time:string)=>{try{return iso(s.date,time)}catch{return ''}}
 return {minutes,total,startAt:stamp(s.start),endAt:stamp(s.end)}
}
