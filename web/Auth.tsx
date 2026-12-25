import {useState, type FormEvent} from 'react'
import {Link,useNavigate,useParams} from 'react-router-dom'
import {useMutation} from '@tanstack/react-query'
import {ArrowRight,BriefcaseBusiness,Eye,EyeOff,Store} from 'lucide-react'
import {type Session,type Role,registerSchema,loginSchema} from '../shared/model'
import {api,ApiError,client,useApp} from './core'
import {Liquid} from './Liquid'
import {PublicHeader} from './Landing'

export function setSession(s:Session){
 void client.cancelQueries({queryKey:['session']})
 const previous=client.getQueryData<Session>(['session'])
 if(previous?.user?.id!==s.user?.id) client.removeQueries({predicate:q=>q.queryKey[0]!=='session'})
 client.setQueryData(['session'],s)
}

export default function Auth({join=false}:{join?:boolean}){
 const {t,demo}=useApp()
 const params=useParams()
 const nav=useNavigate()
 const [name,setName]=useState('')
 const [phone,setPhone]=useState('')
 const [password,setPassword]=useState('')
 const [visible,setVisible]=useState(false)
 const [error,setError]=useState('')
 const role:Role|undefined=params.role==='owner'?'owner':params.role==='worker'?'worker':undefined
 const isOwner=role==='owner'
 const form=useMutation({
  mutationFn:(input:{phone:string;password:string;role?:Role;name?:string})=>api<Session>(join?'/register':'/login','POST',input),
  onSuccess:s=>{setSession(s);nav('/'+s.user!.role+(s.user!.profile?'':'/profile'),{replace:true})},
  onError:e=>{
   const code=e instanceof ApiError?e.code:''
   setError(code==='PHONE_EXISTS'?t('This number already has an account. Sign in to continue.','இந்த எண்ணில் கணக்கு உள்ளது. உள்நுழையவும்.'):
    code==='INVALID_LOGIN'?t('Check your phone, password and account type.','எண், கடவுச்சொல் மற்றும் கணக்கு வகையைச் சரிபார்க்கவும்.'):
    code==='RATE_LIMITED'?t('Too many attempts. Try again in 15 minutes.','15 நிமிடங்களுக்குப் பிறகு முயலவும்.'):
    t('Couldn’t connect. Please try again.','இணைக்க முடியவில்லை. மீண்டும் முயலவும்.'))
  }
 })
 function submit(e:FormEvent){
  e.preventDefault()
  if(form.isPending)return
  const check=join?registerSchema.safeParse({phone,password,name,role}):loginSchema.safeParse({phone,password,role})
  if(!check.success){
   const issue=check.error.issues[0].path[0]
   setError(issue==='phone'?t('Enter a valid Indian mobile number.','சரியான இந்திய கைப்பேசி எண்ணை உள்ளிடவும்.'):issue==='name'?t('Enter your name.','பெயரை உள்ளிடவும்.'):t('Use at least 8 characters and up to 72 bytes.','குறைந்தது 8 எழுத்துகள், அதிகபட்சம் 72 பைட்டுகள்.'))
   return
  }
  setError('')
  form.mutate(check.data)
 }
 function demoLogin(i:number){
  const input={phone:String(9000000000+i),password:'Demo1234'}
  setPhone(input.phone);setError('');form.mutate(input)
 }
 return <div className="entry-page">
 <PublicHeader/>
 <main className="auth-main public-inner">
 <div className="auth-box stack">
 <p className="eyebrow">{join?t('Create an account','கணக்கு உருவாக்கு'):t('Welcome back','மீண்டும் வரவேற்கிறோம்')}</p>
 <h1>{join?(isOwner?t('Find a worker','பணியாளரைக் கண்டறியவும்'):t('Find work near you','அருகில் வேலை தேடுங்கள்')):t('Sign in','உள்நுழை')}</h1>
 <div className="segments">
 {(['worker','owner'] as const).map(r=><button key={r} type="button" onClick={()=>{setError('');nav('/'+(join?'join':'signin')+'/'+r,{replace:true})}} aria-pressed={role===r}>{role===r&&<Liquid group="account"/>}{r==='owner'?<><Store size={18}/>{t('Shop owner','உரிமையாளர்')}</>:<><BriefcaseBusiness size={18}/>{t('Worker','பணியாளர்')}</>}</button>)}
 </div>
 <form onSubmit={submit} className="stack">
 {join&&<label className="field">{isOwner?t('Contact name','தொடர்பு நபர்'):t('Your name','உங்கள் பெயர்')}<input required value={name} onChange={e=>setName(e.target.value)} autoComplete="name" maxLength={80}/></label>}
 <label className="field">{t('Phone number','கைப்பேசி எண்')}<input type="tel" required autoComplete="tel" placeholder="+91 00000 00000" maxLength={24} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
 <label className="field">{t('Password','கடவுச்சொல்')}<span className="password"><input required type={visible?'text':'password'} placeholder={join?t('At least 8 characters','8 எழுத்துகள் அல்லது அதிகம்'):undefined} autoComplete={join?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="icon-btn" onClick={()=>setVisible(!visible)} aria-label={visible?t('Hide password','மறை'):t('Show password','காண்பி')}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></span></label>
 {error&&<p className="error-line" role="alert">{error}</p>}
 <button className="btn primary" disabled={form.isPending}>{form.isPending?t('Please wait…','காத்திருக்கவும்…'):join?t('Create account','கணக்கை உருவாக்கு'):t('Sign in','உள்நுழை')}<ArrowRight size={18}/></button>
 </form>
 <p>{join?t('Already have an account?','ஏற்கனவே கணக்கு உள்ளதா?'):t('New here?','புதியவரா?')} <Link className="text-btn" to={(join?'/signin/':'/join/')+(role||'worker')}>{join?t('Sign in','உள்நுழை'):t('Create account','கணக்கு உருவாக்கு')}</Link></p>
 {demo&&<div className="sample-login"><b>{t('Try a demo account','மாதிரிக் கணக்கில் முயலவும்')}</b><div className="row">
 {(!role||isOwner)&&<button className="btn" disabled={form.isPending} onClick={()=>demoLogin(1)}>{t('Owner','உரிமையாளர்')} · Priya</button>}
 {!isOwner&&[3,4].map(i=><button key={i} className="btn" disabled={form.isPending} onClick={()=>demoLogin(i)}>{t('Worker','பணியாளர்')} · {i===3?'Kavya':'Karthik'}</button>)}
 </div></div>}
 </div></main></div>
}
