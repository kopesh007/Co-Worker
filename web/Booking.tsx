import {useState,type FormEvent} from 'react'
import {Link,useParams} from 'react-router-dom'
import {useMutation,useQuery} from '@tanstack/react-query'
import {ArrowLeft,CalendarPlus,CheckCircle2,Clock3,Copy,Flag,MapPin,Phone,Star,TriangleAlert} from 'lucide-react'
import {bookingStatus,reviewTags,type Booking as RecordOfShift} from '../shared/model'
import {brand} from '../shared/brand'
import {api,ApiError,client,clock,useApp,eventName,prettyDate,money,Sheet,type Translate} from './core'
import {Feedback,WorkerStats,tagName} from './WorkerStats'
import './booking.css'

function exportEvent(booking:RecordOfShift){
 const s=booking.shift
 const clean=(text:string)=>text.replace(/\\/g,'\\\\').replace(/[,;]/g,'\\$&').replace(/[\r\n]+/g,' ')
 const utc=(text:string)=>new Date(text).toISOString().replace(/[:-]|\.\d{3}/g,'')
 const content=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//'+brand.name+'//Shifts//EN','BEGIN:VEVENT',
  'UID:'+booking.id+'@local','DTSTAMP:'+utc(new Date().toISOString()),'DTSTART:'+utc(s.startAt),'DTEND:'+utc(s.endAt),
  'SUMMARY:'+clean(s.role+' · '+s.shopName),'LOCATION:'+clean(booking.contact?.address||s.area),
  'DESCRIPTION:'+clean(money(s.total)+' · '+s.method),'END:VEVENT','END:VCALENDAR',''].join('\r\n')
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([content],{type:'text/calendar;charset=utf-8'}))
 link.download='shift-'+s.date+'.ics'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}

type Action='approve'|'cancel'|'report'|'comment'|'absent'|'dispute'|'paid'|'received'|'complete'
function labels(t:Translate):Record<Action,string>{
 return {approve:t('Accept request','கோரிக்கையை ஏற்கவும்'),cancel:t('Cancel booking','பதிவை ரத்து செய்'),report:t('Report a problem','சிக்கலைத் தெரிவி'),comment:t('Report review','மதிப்பீட்டைப் புகாரளி'),
 absent:t('Report no-show','வராததைப் பதிவிடு'),dispute:t('Report a payment issue','பணம் பற்றி முறையிடு'),
 paid:t('Mark as paid','பணம் கொடுத்தேன்'),received:t('Confirm receipt','பணம் பெற்றேன்'),complete:t('Mark complete','வேலை முடிந்தது')}
}

export default function Booking(){
 const {id}=useParams()
 const {t}=useApp()
 const q=useQuery({queryKey:['booking',id],queryFn:()=>api<RecordOfShift>('/bookings/'+id),staleTime:0})
 if(q.isError)return <div className="card stack"><h2>{t('Couldn’t open this booking','இந்தப் பதிவைக் காண முடியவில்லை')}</h2><button className="btn" onClick={()=>q.refetch()}>{t('Retry','மீண்டும் முயற்சி')}</button></div>
 if(!q.data||!q.isFetchedAfterMount)return <p>{t('Loading booking…','பதிவு ஏற்றப்படுகிறது…')}</p>
 return <Slip key={id} record={q.data}/>
}

function Slip({record:b}:{record:RecordOfShift}){
 const {user,t,ta,toast,now}=useApp()
 const s=b.shift
 const owner=user.role==='owner'
 const statusCode=bookingStatus(b)
 const confirmed=statusCode==='CONFIRMED'
 const completed=statusCode==='COMPLETED'
 const requested=statusCode==='REQUESTED'&&now<s.startAt
 const canCancel=requested||(owner&&confirmed&&now<s.startAt)
 const ended=now>=s.endAt
 const c=confirmed?b.contact:undefined
 const [action,setAction]=useState<Action|null>(null)
 const [reason,setReason]=useState('')
 const [rating,setRating]=useState(0)
 const [tags,setTags]=useState<string[]>([])
 const [comment,setComment]=useState('')
 const choices=labels(t)
 if(requested)choices.cancel=owner?t('Cancel shift','வேலையை ரத்து செய்'):t('Withdraw request','கோரிக்கையைத் திரும்பப் பெறு')
 const [err,setErr]=useState('')
 const change=useMutation({
  mutationFn:({path,body}:{path:string;body:object})=>api<RecordOfShift>('/bookings/'+b.id+'/'+path,'POST',body),
  onSuccess:(record,vars)=>{
   client.setQueryData(['booking',record.id],record)
   void client.invalidateQueries()
   setAction(null);setReason('');setErr('')
   const closedByReceipt=vars.path==='payment'&&(vars.body as {action?:string}).action==='received'&&confirmed&&bookingStatus(record)==='COMPLETED'
   toast(closedByReceipt?t('Receipt confirmed · Shift completed','ரசீது உறுதி · வேலை முடிந்தது'):eventName(record.history[record.history.length-1].action,t))
  },
  onError:e=>{
   setErr(e instanceof ApiError&&e.code==='OWNER_ONLY_CANCELLATION'?t('The owner has accepted. Only they can cancel now.','உரிமையாளர் ஏற்றதால் அவர் மட்டுமே ரத்து செய்யலாம்.'):
    e instanceof ApiError&&e.code==='PRIVATE_TEXT'?t('Please leave out contact and address details.','தொடர்பு, முகவரி விவரங்களை நீக்கவும்.'):
    e instanceof ApiError&&e.status===400?t('Check your input and try again.','விவரங்களைச் சரிபார்த்து மீண்டும் முயலவும்.'):
    e instanceof ApiError&&e.status===409?t('This booking changed. Check the latest status.','பதிவு மாறியுள்ளது. தற்போதைய நிலையைச் சரிபார்க்கவும்.'):
    t('Couldn’t save. Check your connection and retry.','சேமிக்க முடியவில்லை. இணைப்பைச் சரிபார்க்கவும்.'))
   void client.invalidateQueries({queryKey:['booking',b.id]})
  }
 })
 function open(a:Action){setErr('');setReason('');setAction(a)}
 function submit(e:FormEvent){
  e.preventDefault()
  if(change.isPending)return
  setErr('')
  switch(action){
   case 'comment':
   case 'report':change.mutate({path:'report',body:{reason,reviewId:action==='comment'?b.review?.id:undefined}});break
   case 'approve':change.mutate({path:'approve',body:{}});break
   case 'cancel':change.mutate({path:'cancel',body:{reason}});break
   case 'absent':
   case 'complete':change.mutate({path:'complete',body:{noShow:action==='absent'}});break
   case 'paid':
   case 'received':
   case 'dispute':change.mutate({path:'payment',body:{action}});break
   default:change.mutate({path:'review',body:{rating,tags,comment}})
  }
 }
 const perHour=s.basis==='hourly'?money(s.amount)+t('/hour','/மணி'):t('Fixed pay','நிலையான ஊதியம்')
 const due=s.due==='End of shift'?t('End of shift','வேலை முடிவில்'):s.due
 const method=s.method==='Cash'?t('Cash','ரொக்கம்'):s.method
 const status=statusCode==='REQUESTED'&&!requested?eventName('EXPIRED',t):confirmed&&ended?t('Shift time ended','வேலை நேரம் முடிந்தது'):eventName(statusCode,t)
 const needsReason=action&&['cancel','report','comment'].includes(action)
 const total=money(s.total)
 return <div className="slip-page stack">
 <Link className="row text-btn" to={owner?'/owner/history':'/worker/shifts'}><ArrowLeft size={18}/>{owner?t('History','வரலாறு'):t('My shifts','என் வேலைகள்')}</Link>
 <div className="slip-grid">
 <div className="stack">
 <section className="slip card stack">
 <div className="row slip-top"><b>{status}</b><small>#{b.id}</small></div>
 <div><h1>{s.role}</h1><p>{s.shopName} · {s.area}</p></div>
 <p className="row"><Clock3 size={20}/><b>{prettyDate(s.startAt,ta)} · {clock(s.start)} – {clock(s.end)}</b></p>
 <div className="slip-total row"><strong>{total}</strong><p>{perHour} · {Math.floor(s.minutes/60)}{t(' hr',' மணி')}{s.minutes%60?' '+s.minutes%60+t(' min',' நிமி'):''}<br/>{method} · {due}</p></div>
 <p>{s.duties}</p>
 {b.reason&&<p className="muted">{t('Reason','காரணம்')} · {b.reason}</p>}
 </section>
 {c&&<section className="card stack">
 <p className="eyebrow">{owner?t('Your worker','பணியாளர்'):t('Your shop contact','கடைத் தொடர்பு')}</p>
 <div className="row contact-line"><div><h2>{c.name}</h2>{owner&&<p>{c.area} · {c.rating?'★ '+c.rating.toFixed(1):t('New worker','புதிய பணியாளர்')}</p>}</div>
 <a className="btn primary" href={'tel:+91'+c.phone}><Phone size={17}/>{t('Call','அழை')} {c.phone}</a></div>
 {c.experience&&<p>{c.experience}</p>}
 {c.meeting&&<p><b>{t('Shared meeting point','பகிர்ந்த இடம்')}</b> · {c.meeting}</p>}
 {c.address&&<><p className="row"><MapPin size={20}/>{c.address}</p>
 {c.instructions&&<p>{c.instructions}</p>}
 <div className="row slip-actions"><button className="btn" onClick={async()=>{
  try{await navigator.clipboard.writeText(c.address!);toast(t('Address copied','முகவரி நகலெடுக்கப்பட்டது'))}
  catch{toast(t('Copy unavailable. Select the address above.','மேலுள்ள முகவரியைத் தேர்வு செய்யவும்.'))}
 }}><Copy size={17}/>{t('Copy address','முகவரியை நகலெடு')}</button>
 <button className="btn" onClick={()=>exportEvent(b)}><CalendarPlus size={17}/>{t('Add to calendar','நாட்காட்டியில் சேர்')}</button></div>
 </>}
 </section>}
 {owner&&confirmed&&ended&&<section className="card stack">
 <h2>{t('Attendance','வருகை')}</h2>
 <div className="row slip-actions"><button className="btn primary" onClick={()=>open('complete')}>{choices.complete}</button><button className="btn" onClick={()=>open('absent')}>{choices.absent}</button></div></section>}
 {b.review?<section className="card stack"><h2>{t('Review','மதிப்பீடு')}</h2><Feedback review={b.review}/>
 {!owner&&<button className="text-btn" onClick={()=>open('comment')}>{choices.comment}</button>}</section>:
 owner&&completed&&!b.history.some(h=>h.action==='REVIEWED')&&<form className="stack card review-form" onSubmit={submit}>
 <h2>{t('Rate this worker','பணியாளரை மதிப்பிடு')}</h2>
 <fieldset><legend>{t('How was the shift?','வேலை எப்படி இருந்தது?')}</legend>
 <div className="star-line">{[1,2,3,4,5].map(n=><label key={n}><input type="radio" name="stars" required checked={rating===n} aria-label={n+t(' stars',' நட்சத்திரம்')} value={n} onChange={()=>setRating(n)}/><Star size={31} strokeWidth={1.7} fill={rating>=n?'currentColor':'none'} color={rating>=n?'#df590d':'#70767f'}/></label>)}</div></fieldset>
 <div className="choices">{reviewTags.map(tag=><label key={tag}><input type="checkbox" checked={tags.includes(tag)} onChange={e=>setTags(e.target.checked?[...tags,tag]:tags.filter(v=>v!==tag))}/>{tagName(tag,t)}</label>)}</div>
 <label className="field">{t('Work-related comment (optional)','வேலை குறித்த கருத்து (விருப்பம்)')}<textarea maxLength={300} rows={3} value={comment} onChange={e=>setComment(e.target.value)}/><small>{t('Visible to other shop owners. Leave out identifying details.','பிற கடை உரிமையாளர்கள் பார்க்கலாம். அடையாள விவரங்களைத் தவிர்க்கவும்.')}</small></label>
 {!action&&err&&<p className="error-line" role="alert">{err}</p>}
 <button className="btn primary" disabled={change.isPending||!rating}>{t('Submit review','மதிப்பீட்டைச் சமர்ப்பி')}</button>
 </form>}
 </div>
 <aside className="stack">
 {requested&&<section className="card stack request-panel">
 <h2>{owner?b.applicant?.name:t('Waiting for owner approval','உரிமையாளரின் ஒப்புதலுக்காகக் காத்திருக்கிறது')}</h2>
 {owner&&<b>{b.applicant?.area}</b>}
 <p>{owner?t('Accept to confirm this worker and share contact details. Only you can cancel after acceptance, up to the start time.','ஏற்றதும் தொடர்பு விவரங்கள் பகிரப்படும். அதன் பின் தொடங்கும் வரை நீங்கள் மட்டுமே ரத்து செய்யலாம்.'):t('You can withdraw until the owner accepts. After that, only the owner can cancel. Unanswered requests expire at the start time.','உரிமையாளர் ஏற்கும் வரை திரும்பப் பெறலாம். பின்னர் அவர் மட்டுமே ரத்து செய்யலாம். பதில் வராவிட்டால் தொடக்க நேரத்தில் கோரிக்கை காலாவதியாகும்.')}</p>
 {owner&&<button className="btn primary" onClick={()=>open('approve')}>{choices.approve}</button>}
 <button className="btn danger" onClick={()=>open('cancel')}>{choices.cancel}</button>
 </section>}
 {confirmed&&!owner&&now<s.startAt&&<p className="card">{t('Only the shop owner can cancel a confirmed shift. Call them before the shift starts if your plans change.','உறுதியான வேலையை உரிமையாளர் மட்டுமே ரத்து செய்யலாம். திட்டம் மாறினால் தொடங்குவதற்கு முன் அழைக்கவும்.')}</p>}
 {(confirmed||completed||statusCode==='NO_SHOW')&&<section className="card stack">
 <h2>{t('Payment','ஊதியம்')}</h2>
 <div className={'payment-state '+b.payment}>{b.payment==='PENDING'?<Clock3 size={20}/>:b.payment==='DISPUTED'?<TriangleAlert size={20}/>:<CheckCircle2 size={20}/>}{eventName(b.payment,t)}</div>
 <p>{total} · {method} · {due}</p>
 <small className="muted">{b.payment==='DISPUTED'?t('Payment updates are paused for manual review.','பரிசீலனைக்காக ஊதியப் பதிவுகள் நிறுத்தப்பட்டுள்ளன.'):t('The owner pays the worker directly. Report missing or incorrect cash or UPI payments below.','ரொக்கம் அல்லது UPI மூலம் நேரடியாக ஊதியம் வழங்கப்படும். தொகை தவறாக அல்லது கிடைக்காமல் இருந்தால் தெரிவிக்கவும்.')}</small>
 {owner&&b.payment==='PENDING'&&<button className="btn primary" onClick={()=>open('paid')}>{choices.paid}</button>}
 {!owner&&b.payment==='PAID'&&<button className="btn primary" onClick={()=>open('received')}>{choices.received}</button>}
 {b.payment!=='DISPUTED'&&<button className="btn" onClick={()=>open('dispute')}>{choices.dispute}</button>}
 </section>}
 <section className="card stack">
 <h3>{t('Activity','செயல்பாடு')}</h3>
 {b.history.map(({action:a,at,by},i)=><div key={i} className="history-line"><b>{eventName(a,t)}</b><br/><small className="muted">{by==='owner'?t('Owner','உரிமையாளர்'):t('Worker','பணியாளர்')} · {prettyDate(at,ta,true)}</small></div>)}
 {b.reported&&<b>{t('Open report · awaiting review','புகார் பரிசீலனையில் உள்ளது')}</b>}
 <button className="btn" onClick={()=>open('report')}><Flag size={16}/>{choices.report}</button>
 {confirmed&&canCancel&&<button className="btn danger" onClick={()=>open('cancel')}>{choices.cancel}</button>}
 </section>
 {owner&&b.workerId&&<WorkerStats id={b.workerId}/>}
 </aside>
 </div>
 {action&&(action!=='cancel'||canCancel)&&(action!=='approve'||requested)&&<Sheet title={choices[action]} onClose={()=>{if(!change.isPending)setAction(null)}}>
 <form className="stack" onSubmit={submit}>
 <h3>{s.role} · {total}</h3>
 {action==='approve'&&<p>{t('Confirm this booking and share phone numbers with the worker? Only you can cancel before the shift starts.','பதிவை உறுதி செய்து தொலைபேசி எண்களைப் பகிரவா? வேலை தொடங்குமுன் நீங்கள் மட்டுமே ரத்து செய்யலாம்.')}</p>}
 {action==='cancel'&&<p>{owner?t('This closes the shift and alerts the worker.','வேலை மூடப்பட்டு பணியாளருக்குத் தெரிவிக்கப்படும்.'):t('This releases your place and reopens the shift for others. The shop owner will be notified.','வேலை மற்றவர்களுக்குத் திறக்கப்படும். உரிமையாளருக்குத் தெரிவிக்கப்படும்.')} {t('Contact access will end.','தொடர்பு விவரங்கள் மறைக்கப்படும்.')}</p>}
 {action==='complete'&&<p>{t('Confirm that the worker finished the shift. Contact details will be hidden and payment stays separate.','பணியாளர் வேலையை முடித்ததை உறுதி செய்யவும். தொடர்பு விவரங்கள் மறைக்கப்படும். ஊதியம் தனியாகப் பதிவாகும்.')}</p>}
 {action==='absent'&&<p>{t('Close the booking and report an absence for review. This does not create a rating.','பதிவை முடித்து வராததைத் தெரிவிக்கவும். மதிப்பீடு தானாகச் சேராது.')}</p>}
 {action==='paid'&&<p>{confirmed?t('Only confirm after paying the worker directly. Once the worker confirms receipt, the shift closes as completed even before the scheduled end time. This action records your statement and sends no money.','நேரடியாக ஊதியம் கொடுத்த பின் மட்டும் உறுதிசெய்யவும். பணியாளர் ரசீதை உறுதி செய்தவுடன், குறித்த நேரத்திற்கு முன்பாகவே இந்த வேலை முடிந்ததாக மூடப்படும். இங்கு பணம் அனுப்ப முடியாது.'):t('Only confirm after paying the worker directly. This action records your statement and sends no money.','நேரடியாக ஊதியம் கொடுத்த பின் மட்டும் உறுதிசெய்யவும். இங்கு பணம் அனுப்ப முடியாது.')}</p>}
 {action==='received'&&<p>{confirmed?t('Confirm you received the full amount from the shop owner. This closes the shift as completed even before the scheduled end time and ends contact access.','கடை உரிமையாளரிடம் முழுத் தொகையைப் பெற்றதை உறுதி செய்யவும். இதனால் குறித்த நேரத்திற்கு முன்பாகவே வேலை முடிந்ததாக மூடப்பட்டு தொடர்பு விவரங்கள் மறைக்கப்படும்.'):t('Confirm you received the full amount from the shop owner.','கடை உரிமையாளரிடம் முழுத் தொகையைப் பெற்றதை உறுதி செய்யவும்.')}</p>}
 {action==='dispute'&&<p>{t('If cash is short or a UPI transfer is missing or incorrect, flag it for manual review. This pauses payment updates. Coworker cannot transfer or refund money.','ரொக்கம் அல்லது UPI தொகையில் சிக்கல் இருந்தால் பரிசீலனைக்கு அனுப்பவும். பதிவுகள் நிறுத்தப்படும். செயலி பணம் அனுப்பவோ திருப்பி அளிக்கவோ முடியாது.')}</p>}
 {needsReason&&<label className="field">{t('Reason','காரணம்')}<textarea required rows={4} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
 {err&&<p className="error-line" role="alert">{err}</p>}
 <button className={'btn '+(['absent','cancel','dispute'].includes(action)?'danger':'primary')} disabled={change.isPending||!!needsReason&&!reason.trim()}>{t('Confirm','உறுதி செய்')} · {choices[action]}</button>
 </form></Sheet>}
 </div>
}
