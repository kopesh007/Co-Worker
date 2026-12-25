import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft, ArrowRight, CalendarDays, ChevronRight, CircleCheck, Clock3, HandCoins,
  LockKeyhole, MapPin, RefreshCw, X,
} from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { bookingStatus, type Shift } from '../../shared/model'
import { api, categoryName, money, Sheet, useApp } from '../core'
import { motionTokens } from '../lib/motion-tokens'
import { aboutKm, minutes, searchBody, type Filters } from './filters'
import { clashes, Schedule } from './Schedule'
import { WidenSearch } from './SearchTools'
import { dated, duration, method, rate, Retry, schedule, settlement, unavailable, useBookings, type Page } from './shared'
import { useAcceptance } from './useAcceptance'

type DetailProps = {
  shift: Shift
  desktop: boolean
  selected: boolean
  initialReview?: boolean
  select: (s: Shift, review?: boolean) => void
  close: () => void
  filters: Filters
  apply: (next: Filters) => void
}

function Alternatives({ shift, filters, select, apply }: DetailProps) {
  const { t, ta } = useApp()
  const params = { ...searchBody(filters), alternativeTo: shift.id }
  const alternatives = useQuery({
    queryKey: ['shifts', 'alternatives', shift.id, filters],
    queryFn: () => api<Page>('/shifts/search', 'POST', params),
  })
  if (alternatives.isError) return <Retry retry={alternatives.refetch} />
  if (!alternatives.data) return <p role="status">{t('Checking nearby shifts…', 'அருகிலுள்ள வேலைகளைத் தேடுகிறது…')}</p>
  if (!alternatives.data.shifts.length) return <div className="stack">
    <p>{t('No other shifts match these filters.', 'இந்த வடிகட்டிகளில் வேறு வேலைகள் இல்லை.')}</p>
    <WidenSearch filters={filters} apply={apply} />
  </div>
  return <div className="w-options">
    <h3>{t('Other shifts nearby', 'அருகிலுள்ள மற்ற வேலைகள்')}</h3>
    <p className="muted w-small">{t('Using your current filters', 'உங்கள் தற்போதைய வடிகட்டிகளுடன்')} · {filters.radius} km</p>
    {alternatives.data.shifts.map(s => {
      const delta = minutes(s.start) - minutes(shift.start)
      const elapsed = Math.abs(delta)
      const offset = elapsed % 60 === 0 ? elapsed/60 + t(' hr',' மணி') : elapsed + t(' min',' நிமிடம்')
      const why = delta === 0 ? t('Same start time', 'அதே தொடக்க நேரம்') :
        delta > 0 ? t('Starts ' + offset + ' later', offset + ' கழித்துத் தொடங்கும்') :
          t('Starts ' + offset + ' earlier', offset + ' முன் தொடங்கும்')
      return <button className="w-option" key={s.id} onClick={() => select(s)}>
        <span>
          <strong>{s.role} · {money(s.total)}</strong>
          <span>{s.shopName} · {s.area} · {aboutKm(s.distance!)} km</span>
          <span>{schedule(s)} · {method(s, t)} · {rate(s, t)}</span>
          <small>{s.category === shift.category && t('Also ', 'இதே வகை ') + categoryName(s.category, ta) + ' · '}{why}</small>
        </span>
        <ChevronRight size={20} />
      </button>
    })}
  </div>
}

function ChangedTerms(props: DetailProps & { locationChanged: boolean }) {
  const { shift: old, select, locationChanged } = props
  const { t, ta } = useApp()
  const next = useQuery({
    queryKey: ['shifts', 'changed', old.id, old.version],
    queryFn: () => api<Shift>('/shifts/' + old.id),
  })
  if (next.isError) return <Retry retry={next.refetch} />
  if (!next.data) return <p role="status">{t('Checking the new terms…', 'புதிய விவரங்களைச் சரிபார்க்கிறது…')}</p>
  const shift = next.data
  if (shift.status !== 'OPEN') return <>
    <h3>{unavailable(shift, t)}</h3>
    <Alternatives {...props} />
  </>
  const rows = [
    [t('Role', 'வேலை'), old.role, shift.role],
    [t('Shop', 'கடை'), old.shopName, shift.shopName],
    [t('Category', 'வகை'), categoryName(old.category, ta), categoryName(shift.category, ta)],
    [t('Date & time', 'நேரம்'), old.date + ' · ' + schedule(old), shift.date + ' · ' + schedule(shift)],
    [t('Pay', 'ஊதியம்'), money(old.total) + ' · ' + rate(old, t), money(shift.total) + ' · ' + rate(shift, t)],
    [t('Settlement', 'பணம் வழங்குதல்'), settlement(old, t), settlement(shift, t)],
    [t('Area', 'பகுதி'), old.area, shift.area],
    [t('Duties', 'பணிகள்'), old.duties, shift.duties],
    [t('Skills', 'திறன்கள்'), old.skills, shift.skills],
    [t('Languages', 'மொழிகள்'), old.languages, shift.languages],
  ].filter(([, before, after]) => before !== after)
  return <div className="stack">
    <h3 role="alert">{t('The shift has changed. Review the new offer before booking.',
      'வேலை விவரங்கள் மாறியுள்ளன. முன்பதிவுக்கு முன் புதிய விவரங்களைப் பார்க்கவும்.')}</h3>
    {rows.map(([label, before, after]) => <p key={label}><strong>{label}</strong><br />
      <del className="muted">{before || '—'}</del> → {after || '—'}</p>)}
    {locationChanged && <p className="w-warning">{t('The worksite or reporting instructions changed. Exact details are available after owner approval.',
      'வேலை இடம் அல்லது வழிமுறைகள் மாறியுள்ளன. முன்பதிவுக்குப் பிறகு முழு விவரங்கள் கிடைக்கும்.')}</p>}
    <button className="btn primary" onClick={() => select(shift)}>{t('View updated shift', 'புதிய விவரங்களைக் காட்டு')}</button>
  </div>
}

function Terms({ shift: s, compact }: { shift: Shift; compact?: boolean }) {
  const { t, ta, now } = useApp()
  return <div className={'w-terms' + (compact ? ' is-compact' : '')}>
    {!compact && <div className="w-item-label">
      <span>{categoryName(s.category, ta)}</span>
      {s.distance != null && <span><MapPin size={14} /> {aboutKm(s.distance)} km</span>}
    </div>}
    <div>
      <h2>{s.role}</h2>
      <p className="muted">{s.shopName} · {s.area}</p>
    </div>
    <div className="w-pay">
      <strong>{money(s.total)}</strong> {t('total', 'மொத்தம்')}
      <span>{rate(s, t)}</span>
    </div>
    <div className="w-facts">
      <p><CalendarDays />{dated(s.date, now, t)} · {schedule(s)}{compact && ' · ' + duration(s.minutes, t)}</p>
      {!compact && <p><Clock3 />{duration(s.minutes, t)}</p>}
      <p><HandCoins />{settlement(s, t)}</p>
    </div>
  </div>
}

function OpenDetails({ title, desktop, close, selected, footer, children, stage }: Omit<DetailProps, 'filters' | 'apply' | 'select' | 'shift'> &
  { title: string; footer?: ReactNode; children: ReactNode; stage: string }) {
  const { t } = useApp()
  const reduced = useReducedMotion()
  const content = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = content.current
    const scroll = el?.closest('.sheet-body, .w-detail-content')
    if (scroll) scroll.scrollTop = 0
    if (desktop && selected) el?.focus({ preventScroll: true })
  }, [desktop, selected, stage])
  useEffect(() => {
    if (!desktop) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [desktop, close])
  const body = <div className="w-scope w-details" ref={content} tabIndex={-1}>{children}</div>
  if (!desktop) return <Sheet title={title} onClose={close} footer={footer}>{body}</Sheet>
  return <motion.aside className="w-detail-box" aria-label={title}
    initial={reduced === false ? { x: motionTokens.travel, opacity: 0.7 } : false}
    animate={{ x: 0, opacity: 1 }} transition={motionTokens.spring}>
    <div className="w-detail-top">
      <h2>{title}</h2>
      <button type="button" className="icon-btn" aria-label={t('Close', 'மூடு')} onClick={close}><X size={19} /></button>
    </div>
    <div className="w-detail-content">{body}</div>
    {footer && <div className="w-footer">{footer}</div>}
  </motion.aside>
}

export function Details(props: DetailProps) {
  const { shift, close, select, selected } = props
  const { t, ta } = useApp()
  const bookings = useBookings()
  const booked = (bookings.data ?? []).filter(b =>
    ['CONFIRMED', 'REQUESTED'].includes(bookingStatus(b)) && b.shift.date === shift.date && b.shift.id !== shift.id)
  const conflict = booked.find(b => clashes(shift, b.shift))
  const mine = bookings.data?.find(b => b.shift.id === shift.id && ['CONFIRMED', 'REQUESTED'].includes(bookingStatus(b)))
  const [review, setReview] = useState(!!props.initialReview)
  const [share, setShare] = useState(false)
  const [meeting, setMeeting] = useState('')
  const { state, confirm, canRetry, query } = useAcceptance(shift)
  const pending = state.kind === 'saving' || state.kind === 'checking'
  const result = state.kind === 'success' ?
    bookings.data?.find(b => b.id === state.booking.id) ?? state.booking : mine
  const taken = state.kind === 'taken' || shift.status === 'BOOKED'
  const expired = state.kind === 'expired' || !!unavailable(shift, t)
  const reviewTitle = t('Review shift', 'வேலையைச் சரிபார்')
  let title = review ? reviewTitle : t('Shift details', 'வேலை விவரங்கள்')
  let content: ReactNode
  let footer: ReactNode
  let stage = state.kind + String(review)

  if (result && !pending) {
    const s = result.shift
    title = t('Booking details', 'முன்பதிவு விவரங்கள்')
    stage = 'success'
    content = <>
      <div className="w-booked" role="status">
        <CircleCheck size={32} />
        <h2>{bookingStatus(result) === 'REQUESTED' ? t('Request sent','கோரிக்கை அனுப்பப்பட்டது') : bookingStatus(result) === 'CONFIRMED' ? t('You’re booked for ', 'உறுதி செய்யப்பட்ட நேரம் ') + schedule(s) :
          t('This booking has ended', 'இந்த முன்பதிவு முடிந்தது')}</h2>
        {result.status === 'REQUESTED' && <p>{t('Wait for owner approval before travelling. You can withdraw until then.', 'உரிமையாளர் ஏற்ற பின் பயணிக்கவும். அதுவரை திரும்பப் பெறலாம்.')}</p>}
        <p>{t('Reference', 'குறிப்பு எண்')} · {result.id}</p>
      </div>
      <Terms shift={s} />
      <Schedule shift={s} booked={booked} />
    </>
    footer = <Link className="btn primary w-full" to={'/booking/' + result.id}>
      {t('View my shift', 'என் வேலையைக் காட்டு')}<ArrowRight size={18} />
    </Link>
  } else if (taken || expired) {
    title = t('Shift unavailable', 'வேலை கிடைக்கவில்லை')
    content = <>
      <div className="w-lost" role="status">
        <h2>{taken ? t('Another worker already requested this shift', 'மற்றொருவர் இந்த வேலையை முன்பதிவு செய்துவிட்டார்') :
          t('This shift is no longer open', 'இந்த வேலை இப்போது கிடைக்கவில்லை')}</h2>
        <p>{shift.role} · {money(shift.total)}</p>
      </div>
      <Alternatives {...props} />
    </>
    footer = <button type="button" className="btn w-full" onClick={close}>{t('Back to results', 'பட்டியலுக்குத் திரும்பு')}</button>
  } else if (state.kind === 'changed') {
    title = t('Updated terms', 'புதிய விவரங்கள்')
    content = <ChangedTerms {...props} locationChanged={state.locationChanged} />
  } else if (state.kind === 'busy' && !conflict) {
    const time = (date: string) => new Intl.DateTimeFormat(ta ? 'ta-IN' : 'en-IN',
      { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }).format(new Date(date))
    content = <>
      <h3 role="alert">{t('You already have a shift from ' + time(state.startAt) + ' to ' + time(state.endAt),
        'ஏற்கெனவே ' + time(state.startAt) + '–' + time(state.endAt) + ' வேலை உள்ளது')}</h3>
      <Link className="btn" to={'/booking/' + state.bookingId}>{t('View my shift', 'என் வேலையைக் காட்டு')}</Link>
    </>
  } else {
    content = <>
      <Terms shift={shift} compact={review} />
      {review && <section className="w-duties w-sharing">
        <h3><LockKeyhole size={17} /> {t('What the owner will see', 'உரிமையாளர் பார்க்கும் விவரங்கள்')}</h3>
        <p>{t('The owner sees your name, area and ratings. Phone numbers and meeting details are shared only after approval. Your GPS location stays private.',
          'உங்கள் பெயர், பகுதி, மதிப்பீடு உரிமையாளருக்குத் தெரியும். ஒப்புதலுக்குப் பின்பே எண்களும் சந்திப்பு விவரங்களும் பகிரப்படும். GPS பகிரப்படாது.')}</p>
        <p><b>{t('Once accepted, only the owner can cancel.', 'ஏற்ற பின் உரிமையாளர் மட்டுமே ரத்து செய்யலாம்.')}</b></p>
        <label className="w-check">
          <input type="checkbox" checked={share} disabled={pending} onChange={e => setShare(e.target.checked)} />
          {t('Share a meeting point for this booking only (optional)', 'இந்த வேலைக்கு மட்டும் சந்திப்பு இடத்தைப் பகிரவும் (விருப்பம்)')}
        </label>
        {share && <>
          <label className="field">{t('Meeting point', 'சந்திப்பு இடம்')}
            <input type="text" required maxLength={240} value={meeting} onChange={e => setMeeting(e.target.value)} disabled={pending} />
          </label>
          {meeting.trim() && <p>{t('You will share ', 'நீங்கள் பகிர்வது ')}“{meeting.trim()}”</p>}
        </>}
        <p className="w-warning">{t('Your request holds this time slot. You can withdraw until the owner accepts.',
          'கோரிக்கை இந்த நேரத்தை ஒதுக்கும். உரிமையாளர் ஏற்கும் வரை திரும்பப் பெறலாம்.')}</p>
      </section>}
      {bookings.isError ? <Retry retry={bookings.refetch} /> : bookings.data ?
        <Schedule shift={shift} booked={booked} /> :
        <p>{t('Checking your schedule…', 'வேலை நேரத்தைச் சரிபார்க்கிறது…')}</p>}
      <section className="w-duties">
        <h3>{t('What you’ll do', 'உங்கள் பணிகள்')}</h3>
        <p>{shift.duties}</p>
        {shift.skills && <p><strong>{t('Skills', 'திறன்கள்')} · </strong>{shift.skills}</p>}
        {shift.languages && <p><strong>{t('Languages', 'மொழிகள்')} · </strong>{shift.languages}</p>}
      </section>
      {!review && <p className="w-privacy"><LockKeyhole size={16} />
        {t('Get the address and phone number after owner approval.', 'ஒப்புதலுக்குப் பின் முகவரியும் உரிமையாளரின் தொலைபேசி எண்ணும் கிடைக்கும்.')}
      </p>}
    </>

    const blocked = bookings.isError || !bookings.data || !!conflict
    const submit = () => confirm(share ? meeting.trim() : undefined)
    if (state.kind === 'checking') {
      footer = <div className="stack">
        <p role="status">{canRetry ? t('No booking found. You can retry safely.', 'முன்பதிவு இல்லை. மீண்டும் முயலலாம்.') :
          t('Checking whether your request was sent', 'கோரிக்கை அனுப்பப்பட்டதா எனச் சரிபார்க்கிறது')}</p>
        {canRetry && <button type="button" className="btn primary" onClick={submit}>{t('Retry request', 'மீண்டும் கோரு')}</button>}
        {(query.isError || query.isPaused) && <button type="button" className="btn" onClick={() => query.refetch()}>
          <RefreshCw size={18} />{t('Check again', 'மீண்டும் சரிபார்')}</button>}
      </div>
    } else if (review) {
      footer = <>
        {state.kind === 'invalid' && <p role="alert">{t('Please check your details.', 'விவரங்களைச் சரிபார்க்கவும்.')}</p>}
        <div className="w-actions">
          <button className="btn" type="button" disabled={pending} aria-label={t('Back', 'திரும்பு')} onClick={() => setReview(false)}>
            <ArrowLeft size={18} />
          </button>
          <button className="btn primary" type="button" disabled={blocked || pending || (share && !meeting.trim())}
            onClick={submit} aria-busy={pending}>
            {pending ? t('Sending request…', 'கோரிக்கை அனுப்பப்படுகிறது…') :
              t('Request shift · ', 'வேலை கோரு · ') + money(shift.total)}
          </button>
        </div>
      </>
    } else {
      footer = <button type="button" className="btn primary w-full" disabled={blocked} onClick={() => {
        if (!selected) select(shift, true)
        else setReview(true)
      }}>{reviewTitle}<ArrowRight size={18} /></button>
    }
  }

  return <OpenDetails title={title} desktop={props.desktop} close={close} selected={selected} stage={stage} footer={footer}>
    {content}
  </OpenDetails>
}
