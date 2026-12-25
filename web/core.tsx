import {createContext, useContext, useEffect, useRef, type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {motion,useReducedMotion} from 'motion/react'
import {X} from 'lucide-react'
import {motionTokens} from './lib/motion-tokens'
import type {Category,Session,User} from '../shared/model'
import { QueryClient } from '@tanstack/react-query'

export const client = new QueryClient({defaultOptions:{mutations:{networkMode:'always',retry:false},queries:{
 staleTime:8000,refetchInterval:30000,refetchOnWindowFocus:'always',refetchOnReconnect:'always',
 retry:(fail,error)=> fail<1 && (!(error instanceof ApiError)||error.status>=500)
}}})
export type Translate=(english:string,tamil:string)=>string
interface AppCtx {
 user:User; now:string; ta:boolean; t:Translate; toast:(msg:string)=>void
 toggleLanguage:()=>void; demo:boolean
 gps?:import('./worker/filters').Origin;setGps:(origin:import('./worker/filters').Origin|undefined)=>void
}
export const AppContext=createContext<AppCtx>(null!)
export function useApp(){return useContext(AppContext)}
export class ApiError extends Error {
 constructor(public code:string, public data:Record<string,any>={}, public status=0){super(code)}
}
export async function api<T>(path:string,method='GET',body?:unknown,key?:string):Promise<T>{
 const headers:Record<string,string>={}
 if(method!=='GET'){
  const token=client.getQueryData<Session>(['session'])?.csrf
  if(token) headers['X-CSRF-Token']=token
  if(body!==undefined) headers['Content-Type']='application/json'
  if(key) headers['Idempotency-Key']=key
 }
 let res:Response
 try{
   res=await fetch('/api'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(16000),cache:'no-store'})
 }catch{throw new ApiError('NETWORK')}
 const data=await res.json().catch(()=>({code:'NETWORK'}))
 if(!res.ok){
   if((res.status===401&&path!=='/login')||data.code==='CSRF') void client.invalidateQueries({queryKey:['session']})
   throw new ApiError(data.code||'UNKNOWN',data,res.status)
 }
 if(data.code==='NETWORK') throw new ApiError('NETWORK')
 return data as T
}
export function money(n:number){return '₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2})}
export function clock(value:string){
 const [h,m]=value.split(':').map(Number)
 return (h%12||12)+(m?':'+String(m).padStart(2,'0'):'')+(h>=12?' PM':' AM')
}
export function addDays(date:string,n:number){
 return new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10)
}
export function categoryName(c:Category,ta:boolean){
 return ta?({Textiles:'ஜவுளி',Bakery:'பேக்கரி',Grocery:'மளிகை',Stationery:'எழுதுபொருள்',Restaurant:'உணவகம்',Other:'மற்றவை'})[c]:c
}
export const eventNames:Record<string,[string,string]>={
 REQUESTED:['Shift requested','வேலை கோரப்பட்டது'], EXPIRED:['Request expired','கோரிக்கை காலாவதியானது'], CONFIRMED:['Shift confirmed','வேலை உறுதியானது'], CANCELLED:['Booking cancelled','முன்பதிவு ரத்தானது'], COMPLETED:['Shift completed','வேலை முடிந்தது'], NO_SHOW:['Absence reported','வரவில்லை எனப் பதிவு'], PAID:['Owner marked paid','பணம் கொடுத்ததாக உரிமையாளர் பதிவு'], RECEIVED:['Worker confirmed receipt','பணம் பெற்றதாக பணியாளர் உறுதி'], DISPUTED:['Payment issue reported','பணம் தொடர்பான சிக்கல்'], REVIEWED:['Feedback added','மதிப்பீடு சேர்க்கப்பட்டது'], REPORTED:['Problem reported','சிக்கல் தெரிவிக்கப்பட்டது'], PENDING:['Payment pending','பணம் நிலுவையில் உள்ளது']
}
export function eventName(code:string,t:Translate){return eventNames[code]?t(...eventNames[code]):code}
export function prettyDate(v:string,ta:boolean,includeTime=false){
 return new Date(v).toLocaleString(ta?'ta-IN':'en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',...(includeTime?{hour:'numeric',minute:'2-digit',hour12:true}:{})})
}

export function Sheet({title,onClose,children,footer}:{title:string;onClose:()=>void;children:ReactNode;footer?:ReactNode}){
 const {t}=useApp()
 const ref=useRef<HTMLDialogElement>(null)
 const panel=useRef<HTMLDivElement>(null)
 const drag=useRef<{id:number,y:number,start:number,last:number,velocity:number}|null>(null)
 const reduce=useReducedMotion()!==false
 useEffect(()=>{
  const dialog=ref.current!
  const prev=document.activeElement as HTMLElement|null
  const old=document.body.style.overflow
  document.body.style.overflow='hidden'
  dialog.showModal()
  return ()=>{dialog.close(); document.body.style.overflow=old;if(prev?.isConnected)prev.focus({preventScroll:true})}
 },[])
 function reset(){drag.current=null; if(panel.current){panel.current.style.transition=reduce?'none':'transform 180ms ease'; panel.current.style.transform=''}}
 return createPortal(<dialog ref={ref} className="sheet-dialog" aria-label={title} onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===ref.current)onClose()}}>
 <motion.div className="sheet-enter" initial={reduce?false:{opacity:.4,scale:.965,...(window.matchMedia('(max-width:959px)').matches?{y:'30%'}:{x:'35%'})}} animate={{opacity:1,y:0,x:0,scale:1}} transition={motionTokens.spring}>
 <div className="sheet-shell" ref={panel}>
 <div className="sheet-grip" aria-hidden="true" onPointerDown={e=>{
  if(!e.isPrimary||e.button!==0)return
  e.currentTarget.setPointerCapture(e.pointerId)
  drag.current={id:e.pointerId,y:e.clientY,start:e.clientY,last:e.timeStamp,velocity:0}
  panel.current!.style.transition='none'
 }} onPointerMove={e=>{
  const d=drag.current
  if(!d||d.id!==e.pointerId)return
  const dy=e.clientY-d.y
  if(dy < -4||e.clientY<d.start-4){reset();return}
  d.velocity=dy/Math.max(1,e.timeStamp-d.last);d.y=e.clientY;d.last=e.timeStamp
  if(!reduce)panel.current!.style.transform='translateY('+Math.max(0,e.clientY-d.start)+'px)'
 }} onPointerUp={e=>{
  const d=drag.current
  if(d?.id===e.pointerId&&e.clientY>=d.y-3&&d.velocity>=0&&(e.clientY-d.start>110||(e.clientY-d.start>48&&d.velocity>.55&&e.timeStamp-d.last<120))) onClose()
  reset()
 }} onPointerCancel={reset} onLostPointerCapture={reset}/>
 <div className="sheet-head row"><h2>{title}</h2><button className="icon-btn" type="button" aria-label={t('Close','மூடு')} onClick={onClose}><X size={21}/></button></div>
 <div className="sheet-body">{children}</div>
 {footer&&<div className="sheet-footer">{footer}</div>}
 </div>
 </motion.div>
 </dialog>,document.body)
}
