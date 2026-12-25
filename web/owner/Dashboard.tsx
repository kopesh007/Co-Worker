import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight, CalendarDays, CheckCircle2, CircleAlert, Clock3, CopyPlus,
  MapPin, Pencil, Phone, Plus, Store, UserRound, UsersRound
} from 'lucide-react'
import { bookingStatus, day, type Booking, type Shift } from '../../shared/model'
import { api, money, Sheet, useApp } from '../core'
import {Liquid} from '../Liquid'
import { duration, hours, isEnded, paymentText, shortDate, when } from './format'

type Entry = { shift: Shift, booking?: Booking }
const similar = (id: string) => '/owner/post?similar=' + encodeURIComponent(id)

function Withdraw({ shift, close }: { shift: Shift, close: () => void }) {
  const { t, now, ta, toast } = useApp()
  const query = useQueryClient()
  const withdraw = useMutation({
    networkMode: 'always',
    mutationFn: () => api<Shift>('/shifts/' + shift.id + '/withdraw', 'POST', { version: shift.version }),
    onSettled: () => query.invalidateQueries({ queryKey: ['shifts'] }),
    onSuccess: () => {
      toast(t('Shift withdrawn', 'வேலை திரும்பப் பெறப்பட்டது'))
      close()
    }
  })
  return <Sheet title={t('Withdraw this shift?', 'இந்த வேலையைத் திரும்பப் பெறவா?')}
    onClose={() => { if (!withdraw.isPending) close() }}
    footer={<>
      <button className="btn" disabled={withdraw.isPending} onClick={close}>{t('Keep open', 'திறந்தே வைக்கவும்')}</button>
      <button className="btn danger" disabled={withdraw.isPending} onClick={() => withdraw.mutate()}>
        {withdraw.isPending ? t('Withdrawing…', 'திரும்பப் பெறுகிறது…') : t('Withdraw shift', 'திரும்பப் பெறுக')}
      </button>
    </>}>
    <div className="own own-stack">
      <div className="own-card own-stack xs">
        <h3>{shift.role} · {money(shift.total)}</h3>
        <p>{when(shift.date, now, ta)} · {hours(shift)}</p>
        <span className="own-caption">{shift.shopName} · {shift.area}</span>
      </div>
      <p>{t('Workers will no longer be able to book it. You can post a similar shift from History.',
        'பணியாளர்கள் இனி இந்த வேலையை எடுக்க முடியாது. வரலாற்றில் இருந்து இதேபோல் மீண்டும் பதிவிடலாம்.')}</p>
      {withdraw.isError && <p role="alert" className="own-problem">
        {t('Couldn’t withdraw this shift. Check your connection and the latest shift status.',
          'வேலையைத் திரும்பப் பெற முடியவில்லை. இணைப்பையும் தற்போதைய நிலையையும் சரிபார்க்கவும்.')}
      </p>}
    </div>
  </Sheet>
}

function Status({ shift, booking }: Entry) {
  const { t, now } = useApp()
  const bStatus = booking ? bookingStatus(booking) : undefined
  let text = t('Closed', 'மூடப்பட்டது'), color = ''
  if (bStatus === 'CANCELLED' || shift.status === 'CANCELLED') {
    text = t('Cancelled', 'ரத்து செய்யப்பட்டது')
  } else if (bStatus === 'NO_SHOW') {
    text = t('No-show reported', 'வரவில்லை எனப் புகார்'); color = 'orange'
  } else if (bStatus === 'COMPLETED' || shift.status === 'COMPLETED') {
    text = t('Completed', 'முடிந்தது'); color = 'green'
  } else if (bStatus === 'REQUESTED') {
    text = t('Needs approval','ஒப்புதல் தேவை'); color = 'orange'
  } else if (bStatus === 'EXPIRED') {
    text = t('Request expired','கோரிக்கை காலாவதியானது')
  } else if (bStatus === 'CONFIRMED' || shift.status === 'BOOKED') {
    const ended = isEnded(shift, now)
    text = ended ? t('Shift time ended', 'வேலை நேரம் முடிந்தது') : t('Confirmed', 'உறுதியானது')
    color = ended ? 'orange' : 'green'
  } else if (shift.status === 'OPEN' && Date.parse(shift.startAt) > Date.parse(now)) {
    text = t('Open', 'காலியாக உள்ளது'); color = 'blue'
  } else if (shift.status === 'WITHDRAWN') {
    text = t('Withdrawn', 'திரும்பப் பெறப்பட்டது')
  } else if (shift.status === 'EXPIRED' || shift.status === 'OPEN') {
    text = t('Expired', 'காலாவதியானது')
  }
  return <span className={'own-status ' + color}>{text}</span>
}

function ShiftCard({ shift, booking, history = false }: Entry & { history?: boolean }) {
  const { t, now, ta } = useApp()
  const [withdrawing, setWithdrawing] = useState(false)
  const bStatus = booking ? bookingStatus(booking) : undefined
  const open = !booking && shift.status === 'OPEN' && Date.parse(shift.startAt) > Date.parse(now)
  const needsCompletion = bStatus === 'CONFIRMED' && isEnded(shift, now)
  const terms = shift.basis === 'hourly' ? money(shift.amount) + t('/hour', '/மணி') : t('Fixed', 'நிலையான ஊதியம்')
  return <article className="own-card own-stack sm">
    <div className="own-row between">
      <div className="own-row strong"><CalendarDays size={17} />
        {history ? shortDate(shift.date, ta) : when(shift.date, now, ta)} · {hours(shift)}
      </div>
      <Status shift={shift} booking={booking} />
    </div>
    <div className="own-row between">
      <div className="own-stack xs">
        <h3>{shift.role}</h3>
        <p className="own-caption">{shift.area} · {duration(shift.minutes, t)}</p>
      </div>
      <div className="own-price"><strong className="own-amount">{money(shift.total)}</strong>
        <span className="own-caption">{terms} · {shift.method === 'Cash' ? t('Cash', 'ரொக்கம்') : 'UPI'}</span>
      </div>
    </div>
    {booking?.applicant && bStatus === 'REQUESTED' && <div className="own-row strong"><UserRound size={17}/>{booking.applicant.name}</div>}
    {booking && bStatus && !['CANCELLED','EXPIRED','REQUESTED'].includes(bStatus) && <div className="own-row between">
      {bStatus === 'CONFIRMED' && booking.contact?.name && <div className="own-row strong">
        <UserRound size={17} /> {booking.contact.name}
      </div>}
      <span className="own-caption">{paymentText(booking.payment, t)}</span>
    </div>}
    <div className="own-row between own-bottom own-actions">
      {booking && <Link className={'btn' + (needsCompletion || bStatus === 'REQUESTED' ? ' primary' : '')} to={'/booking/' + booking.id}>
        {bStatus === 'REQUESTED' ? t('Review request','கோரிக்கையைப் பார்') : needsCompletion ? t('Review attendance', 'வருகையைப் பார்க்க') : t('View booking', 'பதிவைப் பார்க்க')}
        <ArrowRight size={17} />
      </Link>}
      {open && <Link className="own-link" to={'/owner/post?edit=' + shift.id}>
        <Pencil size={16} />{t('Edit', 'திருத்துக')}
      </Link>}
      <Link className="own-link" to={similar(shift.id)}>
        <CopyPlus size={17} />{t('Post similar', 'இதேபோல் பதிவிடுக')}
      </Link>
      {open && <button className="own-link danger" onClick={() => setWithdrawing(true)}>
        {t('Withdraw', 'திரும்பப் பெறுக')}
      </button>}
    </div>
    {withdrawing && <Withdraw shift={shift} close={() => setWithdrawing(false)} />}
  </article>
}

function NextWorker({ booking }: { booking?: Booking }) {
  const { t, now, ta } = useApp()
  if (!booking) return <section className="own-card own-stack sm">
    <span className="own-mark"><UsersRound size={23} /></span>
    <h2>{t('No confirmed workers yet', 'இன்னும் யாரும் உறுதி செய்யவில்லை')}</h2>
    <p className="own-caption">{t('Accept a request to see the worker’s contact details here.',
      'கோரிக்கையை ஏற்றதும் பணியாளரின் தொடர்பு விவரங்கள் இங்கே தோன்றும்.')}</p>
  </section>
  const { contact, shift } = booking
  const until = (Date.parse(shift.startAt) - Date.parse(now)) / 60000
  const label = booking.payment === 'PAID' ? t('Awaiting receipt', 'ரசீது எதிர்பார்க்கப்படுகிறது')
    : booking.payment === 'DISPUTED' ? t('Payment issue', 'ஊதியத்தில் சிக்கல்')
    : until <= 0 ? t('In progress', 'நடந்து கொண்டிருக்கிறது')
    : until <= 60 ? t('Starting soon', 'விரைவில் தொடங்கும்')
    : t('Next confirmed worker', 'அடுத்த உறுதியான பணியாளர்')
  return <section className="own-ticket own-stack">
    <div className="own-row own-eyebrow"><span className="own-light" />{label}</div>
    <div className="own-row">
      <span className="own-mark"><UserRound size={24} /></span>
      <div className="own-stack xs">
        <h3>{contact?.name || t('Confirmed worker', 'உறுதியான பணியாளர்')}</h3>
        <p className="own-caption">{shift.role}</p>
      </div>
    </div>
    <hr className="own-rule" />
    <div className="own-stack sm">
      <p className="own-row strong"><CalendarDays size={18} />
        {when(shift.date, now, ta)} · {hours(shift)}
      </p>
      <p className="own-row"><MapPin size={18} />{shift.area}</p>
      <div className="own-row"><strong className="own-amount">{money(shift.total)}</strong>
        <span className="own-caption">{duration(shift.minutes, t)} · {shift.method === 'Cash' ? t('Cash', 'ரொக்கம்') : 'UPI'}</span>
      </div>
      {booking.payment !== 'PENDING' && <p className="own-caption">{paymentText(booking.payment, t)}</p>}
    </div>
    <div className="own-row between">
      <Link className="btn" to={'/booking/' + booking.id}>
        {t('View booking', 'பதிவைப் பார்க்க')} <ArrowRight size={17} />
      </Link>
      {contact?.phone && <a className="own-link" href={'tel:' + contact.phone}><Phone size={17} />
        {t('Call', 'அழைக்க')}
      </a>}
    </div>
  </section>
}

function History({ entries }: { entries: Entry[] }) {
  const { t, now } = useApp()
  const [filter, setFilter] = useState('all')
  const scheduled = (entry: Entry) => entry.booking ? ['CONFIRMED','REQUESTED'].includes(bookingStatus(entry.booking))
    : entry.shift.status === 'OPEN' && Date.parse(entry.shift.startAt) > Date.parse(now)
  const options = [
    { key: 'all', label: t('All shifts', 'அனைத்தும்'), accepts: () => true },
    { key: 'scheduled', label: t('Active', 'செயலில்'), accepts: scheduled },
    { key: 'complete', label: t('Completed', 'முடிந்தவை'), accepts: (entry: Entry) => !!entry.booking && bookingStatus(entry.booking) === 'COMPLETED' },
    { key: 'closed', label: t('Other closed', 'மற்ற மூடியவை'),
      accepts: (entry: Entry) => !scheduled(entry) && (!entry.booking || bookingStatus(entry.booking) !== 'COMPLETED') }
  ]
  const results = entries.filter(options.find(option => option.key === filter)!.accepts)
    .sort((a,b) => b.shift.startAt.localeCompare(a.shift.startAt))
  const booked = results.filter(({booking}) => booking && ['CONFIRMED','COMPLETED'].includes(bookingStatus(booking)))
  const amount = booked.reduce((total, row) => total + row.shift.total, 0)
  const receipts = booked.reduce((total, row) => total + (row.booking?.payment === 'RECEIVED' ? row.shift.total : 0), 0)
  return <div className="own-stack">
    <div className="own-options own-history-filters" role="group" aria-label={t('Filter shifts', 'வேலைகளை வடிகட்டுக')}>
      {options.map(({ key, label }) => <button key={key} className="own-choice" aria-pressed={key === filter}
        onClick={() => setFilter(key)}>{key===filter&&<Liquid group="history"/>}{label}</button>)}
    </div>
    {booked.length > 0 && <p className="own-caption">
      {t('Booked pay', 'உறுதியான ஊதியம்')} <strong>{money(amount)}</strong> · {t('Receipt confirmed by workers', 'பணியாளர்கள் பெற்றதாக உறுதி செய்தது')} <strong>{money(receipts)}</strong>
    </p>}
    {results.length ? <div className="own-history">
      {results.map(entry => <ShiftCard key={entry.booking?.id ?? entry.shift.id} {...entry} history />)}
    </div> : <p className="own-empty own-card">{t('No shifts in this group.', 'இந்தப் பிரிவில் வேலைகள் இல்லை.')}</p>}
  </div>
}

function Today({ shifts, bookings }: { shifts: Shift[], bookings: Booking[] }) {
  const { t, now } = useApp()
  const open = shifts.filter(s => s.status === 'OPEN' && Date.parse(s.startAt) > Date.parse(now))
    .sort((a,b) => a.startAt.localeCompare(b.startAt))
  const requests = bookings.filter(b => bookingStatus(b) === 'REQUESTED').reverse()
  const confirmed = bookings.filter(b => bookingStatus(b) === 'CONFIRMED')
    .sort((a,b) => a.shift.startAt.localeCompare(b.shift.startAt))
  const upcoming = confirmed.filter(b => !isEnded(b.shift, now))
  const due = confirmed.filter(b => isEnded(b.shift, now))
  return <div className="own-grid">
    <div className="own-aside own-stack">
      <NextWorker booking={upcoming[0]} />
      {upcoming.length > 1 && <section className="own-stack sm">
        <h2>{t('Also confirmed', 'உறுதியான மற்றவர்கள்')}</h2>
        {upcoming.slice(1).map(b => <ShiftCard key={b.id} booking={b} shift={b.shift} />)}
      </section>}
    </div>
    <div className="own-stack">
      {requests.length > 0 && <section className="own-stack sm">
        <h2>{t('Shift requests','வேலைக் கோரிக்கைகள்')}</h2>
        {requests.map(b => <ShiftCard key={b.id} booking={b} shift={b.shift}/>)}
      </section>}
      {due.length > 0 && <section className="own-stack sm">
        <h2>{t('Awaiting completion', 'முடிவை உறுதி செய்ய வேண்டியவை')}</h2>
        {due.map(b => <ShiftCard key={b.id} booking={b} shift={b.shift} />)}
      </section>}
      <section className="own-stack sm">
        <h2 className="own-row"><Clock3 size={22} />{t('Open shifts', 'காலியான வேலைகள்')}</h2>
        {open.length ? open.map(shift => <ShiftCard key={shift.id} shift={shift} />) :
          <div className="own-empty own-card">
            <span className="own-mark"><CheckCircle2 size={24} /></span>
            <h3>{t('No shifts need cover', 'காலியான வேலைகள் இல்லை')}</h3>
            {shifts[0] && <Link className="own-link" to={similar(shifts[0].id)}>
              <CopyPlus size={18} /> {t('Post similar', 'இதேபோல் பதிவிடுக')} · {shifts[0].role}
            </Link>}
          </div>}
      </section>
    </div>
  </div>
}

export default function Dashboard({ history = false }: { history?: boolean }) {
  const { user, ta, t, now } = useApp()
  const shifts = useQuery({ queryKey: ['shifts'], queryFn: () => api<Shift[]>('/shifts') })
  const bookings = useQuery({ queryKey: ['bookings'], queryFn: () => api<Booking[]>('/bookings') })
  const first = shifts.data?.length === 0 && bookings.data?.length === 0
  const linked = new Map(bookings.data?.map(b => [b.id, b]))
  const entries: Entry[] = (shifts.data || []).map(shift => {
    const booking = shift.bookingId ? linked.get(shift.bookingId) : undefined
    if (booking) linked.delete(booking.id)
    return { shift, booking }
  })
  for (const booking of linked.values()) entries.push({ shift: booking.shift, booking })
  return <div className="own">
    <header className="own-header">
      <div className="own-stack xs">
        <p className="own-row own-eyebrow"><Store size={16} />{user.profile?.shopName}
          {!history && ' · ' + shortDate(day(now), ta)}
        </p>
        <h1>{history ? t('Shift history', 'வேலை வரலாறு') : t('Today', 'இன்று')}</h1>
      </div>
      {!first && <Link className="btn primary" to="/owner/post"><Plus size={19} />{t('Post shift', 'வேலை பதிவிடுக')}</Link>}
    </header>
    {shifts.isError || bookings.isError ? <div className="own-stack">
      <p className="own-problem" role="alert"><CircleAlert size={18} />
        {t('Couldn’t refresh your shifts. Check your connection.', 'வேலைகளைப் புதுப்பிக்க முடியவில்லை. இணைப்பைச் சரிபார்க்கவும்.')}
      </p>
      <button className="btn" onClick={() => { void shifts.refetch(); void bookings.refetch() }}>{t('Retry', 'மீண்டும் முயல்க')}</button>
    </div> : !shifts.data || !bookings.data ? <p role="status">{t('Loading shifts…', 'வேலைகள் ஏற்றப்படுகின்றன…')}</p>
      : first ? <div className="own-empty own-card">
        <span className="own-mark"><CalendarDays size={25} /></span>
        <h2>{t('Your first shift starts here', 'முதல் வேலையை இங்கே தொடங்குங்கள்')}</h2>
        <p className="own-caption">{t('Set your hours and pay. Review the first request to confirm your worker.',
          'நேரத்தையும் ஊதியத்தையும் தீர்மானியுங்கள். முதல் கோரிக்கையைப் பார்த்து பணியாளரை உறுதிசெய்யவும்.')}</p>
        <Link className="btn primary" to="/owner/post"><Plus size={19} />{t('Post your first shift', 'முதல் வேலையைப் பதிவிடுக')}</Link>
      </div> : history ? <History entries={entries} /> : <Today shifts={shifts.data} bookings={bookings.data} />}
  </div>
}
