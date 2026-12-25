import {useState} from 'react'
import {ArrowRight,ArrowUpRight,BriefcaseBusiness,ChevronDown,Globe2,MapPin,Search,Store,Clock3,ShieldCheck,IndianRupee,MapPinned,Menu,X} from 'lucide-react'
import {Link} from 'react-router-dom'
import {motion,useReducedMotion} from 'motion/react'
import {brand} from '../shared/brand'
import {useApp} from './core'
import './landing.css'
import {Liquid} from './Liquid'

export function Logo(){
 return <Link className="logo" to="/" aria-label={brand.name}><img alt="" src="/mark.svg" width="37" height="41"/>{brand.name}</Link>
}
export function Language(){
 const {toggleLanguage,t}=useApp()
 return <button type="button" className="lang" onClick={toggleLanguage}><Globe2 size={18}/>{t('தமிழ்','English')}</button>
}
export function PublicHeader({home=false}:{home?:boolean}){
 const {t}=useApp()
 const [open,setOpen]=useState(false)
 return <header className="public-head"><div className="public-inner">
 <Logo/>
 {home&&<nav className={open?'expanded':''} onClick={()=>setOpen(false)}>
 <a href="#how">{t('How it works','எப்படி செயல்படுகிறது')}</a>
 <a href="#faq">{t('FAQs','கேள்விகள்')}</a>
 </nav>}
 <div className="entry-links"><Language/>{home&&<><Link to="/signin" className="signin">{t('Sign in','உள்நுழை')}<ArrowUpRight size={19}/></Link><button className="menu-toggle icon-btn" aria-expanded={open} aria-label={t('Menu','பட்டி')} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button></>}</div>
 </div></header>
}
export default function Landing(){
 const {t}=useApp()
 const [owner,setOwner]=useState(false)
 const reduce=useReducedMotion()!==false
 const action=owner?t('I need a worker','பணியாளர் தேவை'):t('Find work near me','அருகில் வேலை தேடு')
 const steps=owner?[
 [t('Post a shift','வேலை பதிவிடு'),t('Set the duties, hours and exact pay for one opening at your shop.','உங்கள் கடையின் ஒரு வேலைக்கான பணி, நேரம் மற்றும் ஊதியத்தைக் குறிப்பிடவும்.')],
 [t('Review the request','பணியாளரை அறிக'),t('Check the worker’s ratings and accept to exchange phone numbers.','மதிப்பீடுகளைப் பார்த்து ஏற்ற பின் அவரை அழைக்கலாம்.')],
 [t('Pay and review','ஊதியமும் மதிப்பீடும்'),t('Mark the shift complete, pay directly and leave a work-related review.','வேலை முடிந்ததும் நேரடியாகப் பணம் கொடுத்து மதிப்பிடவும்.')]
 ]:[
 [t('Choose your area','பகுதியைத் தேர்வுசெய்'),t('Start with a neighbourhood or use your location. Nearby shifts appear first.','பகுதியைத் தேர்ந்தெடுக்கவும். அருகிலுள்ள வேலைகள் முதலில் தெரியும்.')],
 [t('Check the details','விவரங்களைப் பார்'),t('Compare the hours, duties and total pay with your schedule.','வேலை நேரம், பணிகள், மொத்த ஊதியம் ஆகியவற்றைச் சரிபார்க்கவும்.')],
 [t('Request a shift','வேலை கோரு'),t('Wait for the owner to accept. Then you’ll see the shop address and phone number.','உரிமையாளர் ஏற்றதும் முகவரியும் தொடர்பு எண்ணும் கிடைக்கும். உரிமையாளரிடம் ஊதியம் பெறவும்.')]
 ]
 const faq=[
 [t('Can I use the app without GPS?','இருப்பிட அனுமதி வேண்டுமா?'),t('Yes. Choose a Chennai locality to see approximate distances from the area centre.','தேவையில்லை. சென்னையில் ஒரு பகுதியைத் தேர்வு செய்தால் அதன் மையத்திலிருந்து தோராயமான தூரத்தைக் காணலாம்.')],
 [t('Does saving a shift reserve it?','சேமித்தால் வேலை உறுதியாகுமா?'),t('No. Saving is a bookmark. The first request holds the slot until the owner accepts, the worker withdraws or the shift closes.','இல்லை. முதல் கோரிக்கையை உரிமையாளர் ஏற்றால் வேலை உறுதியாகும்.')],
 [t('Who pays the worker?','யார் ஊதியம் தருவார்?'),t('The shop owner pays the agreed amount directly by cash or UPI at the time shown on the listing. The app only records each person’s payment update.','குறிப்பிட்ட நேரத்தில் கடை உரிமையாளர் ரொக்கமாக அல்லது UPI மூலம் நேரடியாக ஊதியம் தருவார். செயலி இருவரின் பதிவுகளை மட்டுமே காட்டும்.')],
 [t('When are phone numbers shared?','தொலைபேசி எண்கள் எப்போது பகிரப்படும்?'),t('Only a confirmed worker and their shop owner see each other’s number. Contact access ends on completion or cancellation.','உறுதியான பிறகு கடை உரிமையாளரும் பணியாளரும் மட்டுமே எண்களைக் காணலாம். வேலை முடிந்ததும் அல்லது ரத்தானதும் அணுகல் முடியும்.')],
 [t('What if my plans change?','என் திட்டம் மாறினால் என்ன செய்வது?'),t('Workers can withdraw a pending request. Once accepted, only the shop owner can cancel before the start time. Call the owner if your plans change.','உரிமையாளர் ஏற்கும் வரை திரும்பப் பெறலாம். பின்னர் தொடக்க நேரத்திற்கு முன் அவர் மட்டுமே ரத்து செய்யலாம்.')]
 ]
 return <div className="landing">
 <PublicHeader home/>
 <main>
 <section className="intro public-inner">
 <div className="pitch">
 <div className="place"><MapPin size={17} strokeWidth={2.6}/>{t('Chennai, Tamil Nadu','சென்னை, தமிழ்நாடு')}</div>
 <h1>{t('Find a shift.','வேலை தேடு.')}<br/><span>{t('Fill a shift.','ஆள் தேடு.')}
 <svg aria-hidden="true" viewBox="0 0 360 28" preserveAspectRatio="none"><path d="M4 24C88 3 269 -6 355 13C359 14 358 19 354 19C225 8 99 15 7 28Z" fill="currentColor"/><path d="M35 23Q125 -1 345 16" fill="none" stroke="currentColor" strokeWidth="3"/></svg>
 </span></h1>
 <p>{t('Pick up paid shifts near you or find a local worker for your shop. Clear hours, upfront pay.','அருகில் வேலை தேடுங்கள் அல்லது உங்கள் கடைக்குப் பணியாளரைக் கண்டறியுங்கள். நேரமும் ஊதியமும் முன்பே தெரியும்.')}</p>
 <div className="hero-actions">
 <Link className="hero-btn work" to="/join/worker"><Search size={22}/>{t('Find work near me','அருகில் வேலை தேடு')}</Link>
 <Link className="hero-btn hire" to="/join/owner"><Store size={22}/>{t('I need a worker','பணியாளர் தேவை')}</Link>
 </div>
 </div>
 <div className="art">
 <img fetchPriority="high" width="1254" height="1254" src="/chennai.webp" alt={t('A worker arriving at a Chennai textile shop','சென்னை ஜவுளிக் கடைக்கு வரும் பணியாளர்')}/>
 </div>
 </section>
 <aside className="values"><div className="public-inner">
 <div><span><MapPinned/></span><div><h3>{t('Close to home','வீட்டிற்கு அருகில்')}</h3><p>{t('Search by area and distance.','பகுதி மற்றும் தூரம் மூலம் தேடலாம்.')}</p></div></div>
 <div><span><IndianRupee/></span><div><h3>{t('Upfront pay','தெளிவான ஊதியம்')}</h3><p>{t('See the total before you book.','பதிவுக்கு முன்பே மொத்த ஊதியம் தெரியும்.')}</p></div></div>
 <div><span><Clock3/></span><div><h3>{t('Owner approval','உரிமையாளர் ஒப்புதல்')}</h3><p>{t('Get notified when you’re confirmed.','உறுதியானதும் அறிவிப்பைப் பெறுங்கள்.')}</p></div></div>
 </div></aside>
 <section id="how" className="public-inner learn">
 <div className="how-head"><h2>{t('How it works','எப்படி செயல்படுகிறது')}</h2>
 <div className="segments"><button aria-pressed={!owner} onClick={()=>setOwner(false)}>{!owner&&<Liquid group="learn"/>}<BriefcaseBusiness size={18}/>{t('Workers','பணியாளர்கள்')}</button><button aria-pressed={owner} onClick={()=>setOwner(true)}>{owner&&<Liquid group="learn"/>}<Store size={18}/>{t('Shop owners','கடை உரிமையாளர்கள்')}</button></div></div>
 <div className="demo-flow">
 <motion.ol key={String(owner)} initial={reduce?false:{opacity:.45,x:owner?38:-38}} transition={{type:"spring",stiffness:310,damping:27}} whileInView={{opacity:1,x:0}} viewport={{once:true}}>{steps.map(([title,text],i)=><li key={i}><strong>0{i+1}</strong><div><h3>{title}</h3><p>{text}</p></div></li>)}</motion.ol>
 <div className="sample"><div className="card">
 <div className="row"><span className="eyebrow">{t('Sample shift','மாதிரி வேலை')}</span><Store size={21}/></div>
 <h3>{t('Counter assistant','கடை உதவியாளர்')}</h3><p>Loom Lane Textiles · T. Nagar</p>
 <div className="row dotted"><Clock3 size={18}/>10 AM – 5 PM <span>₹100/{t('hr','மணி')}</span></div>
 <div className="row"><b>{t('Total pay','மொத்த ஊதியம்')}</b><strong>₹700</strong></div>
 <Link className="btn primary" to={'/join/'+(owner?'owner':'worker')}>{action}<ArrowRight size={18}/></Link>
 </div></div></div>
 </section>
 <section id="faq" className="public-inner learn"><h2>{t('Common questions','பொதுவான கேள்விகள்')}</h2><div>{faq.map(([q,a])=><details key={q}><summary>{q}<ChevronDown/></summary><p>{a}</p></details>)}</div></section>
 </main>
 <footer><div className="public-inner row"><Logo/><span className="row"><ShieldCheck size={17}/>{t('Contact details stay private until booking.','பதிவு செய்யும் வரை தொடர்பு விவரங்கள் தனிப்பட்டவை.')}</span></div></footer>
 </div>
}
