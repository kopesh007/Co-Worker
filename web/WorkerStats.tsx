import {useQuery} from '@tanstack/react-query'
import {Star} from 'lucide-react'
import {type Review} from '../shared/model'
import {api,useApp,type Translate} from './core'

export function tagName(tag:string,t:Translate){
 return t(tag,({'Punctual':'நேரம் தவறாமை','Helpful with customers':'வாடிக்கையாளருக்கு உதவி','Organized':'ஒழுங்கானவர்'} as Record<string,string>)[tag]||tag)
}
export function Feedback({review}:{review:Review}){
 const {t}=useApp()
 return <div className="feedback"><b><Star size={16} fill="currentColor"/> {review.rating} / 5</b>
 {review.comment&&<p>{review.comment}</p>}
 <small className="muted">{review.tags.map(tag=>tagName(tag,t)).join(' · ')}</small></div>
}
export function WorkerStats({id}:{id:string}){
 const {t}=useApp()
 const {data,isError,refetch}=useQuery({queryKey:['stats',id],queryFn:()=>api<{rating:number|null;count:number;completed:number;reviews:Review[]}>('/workers/'+id)})
 return <section className="stack card"><h3>{t('Worker profile','பணியாளர் சுயவிவரம்')}</h3>
 {data?<><div><b>{data.rating?'★ '+data.rating.toFixed(1)+' · '+data.count+' '+t(data.count===1?'review':'reviews','மதிப்பீடுகள்'):t('New worker','புதிய பணியாளர்')}</b><p className="muted">{t('Completed shifts','முடித்த வேலைகள்')} · {data.completed}</p></div>
 {data.reviews.map(r=><Feedback review={r} key={r.id}/>)}</>:isError?<button className="btn" onClick={()=>refetch()}>{t('Retry','மீண்டும் முயலவும்')}</button>:<span>…</span>}
 </section>
}
