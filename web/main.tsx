import {useEffect,useState,lazy,Suspense,useCallback} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter,Routes,Route,NavLink,Navigate,useLocation,useNavigate,useNavigationType} from 'react-router-dom'
import {QueryClientProvider,useQuery} from '@tanstack/react-query'
import {Bell,Bookmark,CalendarDays,CalendarCheck2,CirclePlus,Compass,History,UserRound,MailCheck,ChevronRight} from 'lucide-react'
import {brand} from '../shared/brand'
import type {Session,Notice} from '../shared/model'
import {api,client,AppContext,Sheet,eventName,prettyDate,useApp} from './core'
import './styles.css'
import Landing,{Logo,Language} from './Landing'
const Auth=lazy(()=>import('./Auth'))
import './app.css'
import './profile.css'
import './polish.css'
import {Liquid} from './Liquid'
import {useLayoutEffect,useRef} from 'react'
const Profile=lazy(()=>import('./Profile'))
const Booking=lazy(()=>import('./Booking'))
const Owner=lazy(()=>import('./owner'))
const Worker=lazy(()=>import('./worker'))
document.title=brand.name+' · Local shifts in Chennai'

function Inbox(){
 const {t,toast,ta}=useApp()
 const [open,setOpen]=useState(false)
 const {data=[],isError,refetch}=useQuery({queryKey:['notifications'],queryFn:()=>api<Notice[]>('/notifications')})
 const nav=useNavigate()
 const unread=data.some(n=>!n.read)
 async function read(n?:Notice){
  try{
   if(!n?.read){await api('/notifications/read','POST',n?{id:n.id}:{});void refetch()}
   if(n){setOpen(false);nav('/booking/'+n.bookingId)}
  }catch{toast(t('Please reconnect and try again.','இணைப்பைச் சரிபார்த்து மீண்டும் முயலவும்.'))}
 }
 return <><button className="icon-btn alerts" aria-label={t('Notifications','அறிவிப்புகள்')} onClick={()=>setOpen(true)}><Bell size={21}/>{unread&&<i/>}</button>
 {open&&<Sheet title={t('Notifications','அறிவிப்புகள்')} onClose={()=>setOpen(false)}>
 {isError?<button className="btn" onClick={()=>refetch()}>{t('Retry','மீண்டும் முயலவும்')}</button>:data.length===0?<p>{t('No notifications yet.','அறிவிப்புகள் இல்லை.')}</p>:<>
 {unread&&<button className="text-btn row" onClick={()=>read()}><MailCheck size={18}/>{t('Mark all as read','அனைத்தையும் படித்ததாகக் குறி')}</button>}
 {data.map(n=><button className={'notice row '+(n.read?'':'unread')} key={n.id} onClick={()=>read(n)}><span>{eventName(n.kind,t)}<small>{prettyDate(n.at,ta,true)}</small></span><ChevronRight size={18}/></button>)}
 </>}
 </Sheet>}</>
}
function Account(){
 const context=useApp()
 const {user,t}=context
 const [gps,setGps]=useState<import('./worker/filters').Origin>()
 const navType=useNavigationType()
 const {pathname}=useLocation()
 const workspace=useRef<HTMLElement>(null)
 const previous=useRef(pathname)
 const owner=user.role==='owner'
 const base='/'+user.role
 const nav=owner?[
  ['',t('Today','இன்று'),CalendarDays],['/post',t('Post shift','பதிவிடு'),CirclePlus],['/history',t('History','வரலாறு'),History]
 ] as const:[
  ['',t('Nearby','அருகில்'),Compass],['/shifts',t('My shifts','வேலைகள்'),CalendarCheck2],['/saved',t('Saved','சேமிப்பு'),Bookmark]
 ] as const
 useEffect(()=>{
  const source=new EventSource('/api/events')
  let pending=0
  const update=()=>{
   clearTimeout(pending)
   pending=window.setTimeout(()=>{void client.invalidateQueries()},120)
  }
  source.onmessage=update
  source.onopen=update
  return ()=>{source.close();clearTimeout(pending)}
 },[user.id])
 useLayoutEffect(()=>{
  const index=(value:string)=>[base,base+(owner?'/post':'/shifts'),base+(owner?'/history':'/saved'),base+'/profile'].indexOf(value)
  const from=previous.current
  previous.current=pathname
  if(from===pathname||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const back=navType==='POP'||(index(pathname)>=0&&index(pathname)<index(from))
  const animation=workspace.current?.animate([
   {opacity:.48,transform:'translateX('+(back?'-':'')+'min(6vw,72px)) scale(.986)'},
   {opacity:1,transform:'translateX(0) scale(1)'}
  ],{duration:390,easing:'cubic-bezier(.19,.93,.25,1.06)'})
  return ()=>animation?.cancel()
 },[pathname,base,owner,navType])
 useEffect(()=>{if(navType!=='POP')window.scrollTo({top:0,behavior:'instant'})},[pathname,navType])
 return <AppContext.Provider value={{...context,gps,setGps}}>
 <header className="app-head"><div className="app-inner row">
 <Logo/>
 {user.profile&&<nav className="main-nav">{[...nav,['/profile',t('Profile','சுயவிவரம்'),UserRound] as const].map(([path,text,I])=><NavLink key={path} end to={base+path}>{({isActive})=><>{isActive&&<Liquid group="nav"/>}<I size={19}/>{text}</>}</NavLink>)}</nav>}
 <div className="row utilities"><Language/><Inbox/></div>
 </div></header>
 <main ref={workspace} className="app-inner workspace">
 <Suspense fallback={<p role="status">{t('Loading…','ஏற்றுகிறது…')}</p>}>
 <Routes>
 <Route path={base+'/profile'} element={<Profile/>}/>
 {user.profile&&<>
 <Route path={base+'/*'} element={owner?<Owner/>:<Worker/>}/>
 <Route path="/booking/:id" element={<Booking/>}/>
 </>}
 <Route path="*" element={<Navigate replace to={base+(user.profile?'':'/profile')}/>}/>
 </Routes></Suspense>
 </main></AppContext.Provider>
}

function App(){
 const [ta,setTa]=useState(()=>localStorage.getItem('language')==='ta')
 const t=useCallback((en:string,tm:string)=>ta?tm:en,[ta])
 const [message,setMessage]=useState('')
 const [online,setOnline]=useState(navigator.onLine)
 useEffect(()=>{
  function update(){setOnline(navigator.onLine)}
  window.addEventListener('offline',update);window.addEventListener('online',update)
  return ()=>{window.removeEventListener('offline',update);window.removeEventListener('online',update)}
 },[])
 useEffect(()=>{document.documentElement.lang=ta?'ta':'en';localStorage.setItem('language',ta?'ta':'en')},[ta])
 useEffect(()=>{if(message){const timeout=setTimeout(()=>setMessage(''),3800);return ()=>clearTimeout(timeout)}},[message])
 const {data,isError,refetch}=useQuery({queryKey:['session'],queryFn:async({signal})=>{
  const current=await api<Session>('/session')
  if(!signal.aborted && client.getQueryData<Session>(['session'])?.user?.id!==current.user?.id){
   client.removeQueries({predicate:q=>q.queryKey[0]!=='session'})
  }
  return current
 },networkMode:'always',refetchInterval:q=>q.state.data?.user?12000:60000})
 const {pathname}=useLocation()
 const home=pathname==='/'
 const user=data?.user
 return <AppContext.Provider value={{ta,t,user:user!,now:data?.now||new Date().toISOString(),toast:setMessage,toggleLanguage:()=>setTa(v=>!v),demo:data?.demo??false,setGps:()=>{}}}>
 {!online&&<div className="offline" role="status">{t('Offline. Reconnect to check live availability.','இணைப்பு இல்லை. மீண்டும் இணையவும்.')}</div>}
 {data?.user?<Account key={data.user.id}/>:home?<Landing/>:!data?<div className="loading stack">{isError?<><p>{t('Unable to reach the server.','சேவையகத்தை அணுக முடியவில்லை.')}</p><button className="btn" onClick={()=>refetch()}>{t('Retry','மீண்டும் முயலவும்')}</button></>:<p>{t('Loading…','ஏற்றுகிறது…')}</p>}</div>:
 <Suspense fallback={<p className="loading">{t('Loading…','ஏற்றுகிறது…')}</p>}><Routes><Route path="/signin/:role?" element={<Auth key="login"/>}/><Route path="/join/:role" element={<Auth key="join" join/>}/><Route path="*" element={<Navigate to="/signin" replace/>}/></Routes></Suspense>}
 {message&&<div className="toast" role="status">{message}</div>}
 </AppContext.Provider>
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><BrowserRouter><App/></BrowserRouter></QueryClientProvider>)
