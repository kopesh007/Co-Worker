import {useState,useId,useEffect,useRef} from 'react'
import {LocateFixed} from 'lucide-react'
import {areas,type Point} from '../shared/model'
import {useApp} from './core'

export function Worksite({area,point,onChange}:{area:string;point:Point;onChange:(area:string,point:Point)=>void}){
 const {t}=useApp()
 const list=useId()
 const locationRequest=useRef(0)
 useEffect(()=>()=>{locationRequest.current++},[])
 const [gps,setGps]=useState<'idle'|'search'|'failed'>('idle')
 const [manual,setManual]=useState(false)
 const centre=areas.find(item=>item.name===area && item.point.every((v,i)=>v===point[i]))
 function locate(){
  const ticket=++locationRequest.current
  const fail=()=>{if(ticket===locationRequest.current)setGps('failed')}
  if(!navigator.geolocation){fail();return}
  setGps('search')
  navigator.geolocation.getCurrentPosition(({coords})=>{
   if(ticket!==locationRequest.current)return
   setGps('idle')
   onChange(area,[coords.longitude,coords.latitude])
  },fail,{timeout:12000})
 }
 function change(value:string){
  const known=areas.find(item=>item.name.toLowerCase()===value.toLowerCase())
  if(known)onChange(known.name,known.point)
  else onChange(value,point)
 }
 return <div className="stack worksite">
 <div className="field-pair">
 <label className="field">{t('Work area','வேலைப் பகுதி')}
 <input list={list} value={area} required maxLength={80} disabled={gps==='search'} onFocus={e=>e.target.select()} onChange={e=>change(e.target.value)}/>
 <datalist id={list}>{areas.map(a=><option key={a.name} value={a.name}/>)}</datalist></label>
 <button type="button" className="btn" onClick={locate} disabled={gps==='search'}><LocateFixed size={18}/>{gps==='search'?t('Locating…','தேடுகிறது…'):t('Use my location','என் இருப்பிடம்')}</button>
 </div>
 {gps==='failed'&&<p className="error-line" role="alert">{t('Location unavailable. Choose a known area or enter the coordinates.','இருப்பிடம் கிடைக்கவில்லை. பகுதியைத் தேர்ந்தெடுக்கவும் அல்லது ஆயங்களை உள்ளிடவும்.')}</p>}
 <div className="point-editor"><small>{centre?t('Estimate from area centre','பகுதி மையத்திலிருந்து தோராயம்'):t('Check this point. Typing an address won’t move it.','இடத்தைச் சரிபார்க்கவும். முகவரியை உள்ளிடுவதால் இடம் மாறாது.')} · {point.every(Number.isFinite)?point[1].toFixed(5)+', '+point[0].toFixed(5):t('Enter both coordinates','இரு ஆயங்களையும் உள்ளிடவும்')}</small>
 <button type="button" className="text-btn" disabled={gps==='search'||!point.every(Number.isFinite)} aria-expanded={manual} onClick={()=>setManual(!manual)}>{manual?t('Done','முடிந்தது'):t('Adjust point','இடத்தை மாற்றவும்')}</button></div>
 {manual&&<div className="field-pair">
 {[1,0].map(i=><label className="field" key={i}>{i?t('Latitude','அட்சரேகை'):t('Longitude','தீர்க்கரேகை')}
 <input type="number" step="any" required disabled={gps==='search'} min={i?-90:-180} max={i?90:180} value={Number.isFinite(point[i])?point[i]:''} onChange={e=>{
   const next:Point=[...point];next[i]=e.target.valueAsNumber;onChange(area,next)
 }}/></label>)}
 </div>}
 </div>
}
