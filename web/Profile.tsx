import {useState,type FormEvent} from 'react'
import {LogOut,Check,UserRound,Store} from 'lucide-react'
import {useNavigate} from 'react-router-dom'
import {useMutation} from '@tanstack/react-query'
import {areas,categories,profileSchema,type Profile as Info,type Session} from '../shared/model'
import {api,useApp,categoryName,client} from './core'
import {Worksite} from './Worksite'
import {setSession} from './Auth'
import {WorkerStats} from './WorkerStats'
import './profile.css'

export default function Profile(){
 const {user,t,ta,toast}=useApp()
 const nav=useNavigate()
 const owner=user.role==='owner'
 const [error,setError]=useState('')
 const [info,setInfo]=useState<Info>(()=>user.profile||{area:areas[0].name,point:areas[0].point,...(owner?{category:'Textiles',shopName:'',address:'',opens:'10:00',closes:'17:00'}:{skills:'',categories:[],radius:5})})
 function update(changes:Partial<Info>){setInfo(v=>({...v,...changes}))}
 const save=useMutation({
  mutationFn:(logout:boolean)=>logout?api<Session>('/logout','POST'):api<Session>('/profile','PUT',info),
  onSuccess:(s,logout)=>{
   if(logout){
    client.clear()
    window.location.replace('/')
    return
   }
   setSession(s)
   toast(t('Profile saved','சேமிக்கப்பட்டது'))
   void client.invalidateQueries()
   if(!user.profile)nav('/'+user.role,{replace:true})
  },
  onError:()=>setError(t('Couldn’t save changes. Check your details and connection.','விவரங்களையும் இணைப்பையும் சரிபார்க்கவும்.'))
 })
 function submit(e:FormEvent){
  e.preventDefault()
  if(!profileSchema.safeParse(info).success){
   setError(owner&&info.opens&&info.closes&&info.opens>=info.closes?t('Closing time must be later than opening time.','முடியும் நேரம் தொடக்க நேரத்திற்குப் பிறகு இருக்க வேண்டும்.'):t('Please check the details and try again.','விவரங்களைச் சரிபார்க்கவும்.'))
   return
  }
  setError('');save.mutate(false)
 }
 return <div className="profile-shell stack">
 <h1>{user.profile?t('Profile','சுயவிவரம்'):owner?t('Set up your shop','கடை விவரங்கள்'):t('Your work preferences','வேலை விருப்பங்கள்')}</h1>
 <div className="profile-grid">
 <div className="stack">
 <section className="card stack">
 <div className="row"><span className="avatar">{owner?<Store/>:<UserRound/>}</span><div><span className="eyebrow">{owner?t('Shop owner','கடை உரிமையாளர்'):t('Worker','பணியாளர்')}</span><h2>{user.name}</h2></div></div>
 <p>+91 {user.phone}<br/><small className="muted">{t('Phone not verified','எண் சரிபார்க்கப்படவில்லை')}</small></p>
 <button className="btn" disabled={save.isPending} onClick={()=>save.mutate(true)}><LogOut size={16}/>{t('Sign out','வெளியேறு')}</button>
 </section>
 {!owner&&user.profile&&<WorkerStats id={user.id}/>}
 </div>
 <form onSubmit={submit} className="stack card profile-fields">
 {owner?<><h2>{t('Shop details','கடை விவரங்கள்')}</h2>
 <div className="field-pair">
 <label className="field">{t('Shop name','கடைப் பெயர்')}<input required maxLength={90} value={info.shopName} onChange={e=>update({shopName:e.target.value})}/></label>
 <label className="field">{t('Category','வகை')}<select value={info.category} onChange={e=>update({category:e.target.value as Info['category']})}>{categories.map(c=><option key={c} value={c}>{categoryName(c,ta)}</option>)}</select></label>
 </div>
 <label className="field">{t('Work address','வேலை முகவரி')}<input required maxLength={300} value={info.address} onChange={e=>update({address:e.target.value})}/><small>{t('Only your confirmed worker can see this address.','உறுதி செய்த பணியாளர் மட்டுமே முகவரியைக் காணலாம்.')}</small></label>
 <Worksite area={info.area} point={info.point} onChange={(area,point)=>update({area,point})}/>
 <div className="field-pair">
 <label className="field">{t('Opening time','திறக்கும் நேரம்')}<input required type="time" value={info.opens} onChange={e=>update({opens:e.target.value})}/></label>
 <label className="field">{t('Closing time','மூடும் நேரம்')}<input required type="time" value={info.closes} onChange={e=>update({closes:e.target.value})}/></label>
 </div></>:<>
 <h2>{t('Work preferences','வேலை விருப்பங்கள்')}</h2>
 <p className="muted">{t('Choose a general area. No home address is needed.','பகுதியைத் தேர்வு செய்யவும். வீட்டு முகவரி தேவையில்லை.')}</p>
 <div className="field-pair">
 <label className="field">{t('Area','பகுதி')}<select value={info.area} onChange={e=>{const area=areas.find(a=>a.name===e.target.value)!;update({area:area.name,point:area.point})}}>{areas.map(a=><option key={a.name}>{a.name}</option>)}</select></label>
 <label className="field">{t('Search radius (km)','தேடல் தூரம் (கி.மீ.)')}<input type="number" min="0.1" step="0.1" max="100" required value={info.radius||''} onChange={e=>update({radius:Number(e.target.value)})}/></label>
 </div>
 <label className="field">{t('Skills','திறன்கள்')}<input maxLength={160} value={info.skills||''} placeholder={t('Customer service, stocking','வாடிக்கையாளர் சேவை')} onChange={e=>update({skills:e.target.value})}/></label>
 <fieldset><legend>{t('Preferred categories','விருப்பமான வகைகள்')}</legend>
 <div className="choices">{categories.map(c=>{
 const selected=info.categories||[]
 return <label key={c}><input type="checkbox" checked={selected.includes(c)} onChange={e=>update({categories:e.target.checked?[...selected,c]:selected.filter(item=>item!==c)})}/>{categoryName(c,ta)}</label>
 })}</div></fieldset>
 <label className="field">{t('Experience (optional)','அனுபவம் (விருப்பம்)')}<textarea rows={2} maxLength={400} value={info.experience||''} onChange={e=>update({experience:e.target.value})}/></label>
 <div className="field-pair">
 <label className="field">{t('Languages (optional)','மொழிகள் (விருப்பம்)')}<input maxLength={160} value={info.languages||''} onChange={e=>update({languages:e.target.value})}/></label>
 <label className="field">{t('Availability (optional)','வேலை நேரம் (விருப்பம்)')}<input maxLength={160} placeholder={t('Weekdays, 9 AM – 5 PM','திங்கள் முதல் வெள்ளி வரை')} value={info.availability||''} onChange={e=>update({availability:e.target.value})}/></label>
 </div>
 </>}
 {error&&<p role="alert" className="error-line">{error}</p>}
 <button type="submit" className="btn primary" disabled={save.isPending}><Check size={19}/>{t('Save profile','சுயவிவரத்தைச் சேமி')}</button>
 </form></div></div>
}
