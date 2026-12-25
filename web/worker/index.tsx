import { Link, Route, Routes } from 'react-router-dom'
import { EmptyArt } from './EmptyArt'
import { ChevronRight } from 'lucide-react'
import { bookingStatus, type Booking } from '../../shared/model'
import { eventName, money, useApp } from '../core'
import { Feed } from './Feed'
import { dated, Retry, schedule, ShopIcon, useBookings } from './shared'
import './worker.css'

function BookingsGroup({ items, title }: { items: Booking[]; title: string }) {
  const { now, t } = useApp()
  if (!items.length) return null
  return <section className="w-group">
    <h2>{title}</h2>
    {items.map(b => {
      const s = b.shift
      const ms = Date.parse(s.startAt) - Date.parse(now)
      const bStatus = bookingStatus(b)
      const active = bStatus === 'CONFIRMED'
      const status = !active ? eventName(bStatus, t) :
        b.payment === 'PAID' ? t('Confirm receipt', 'ரசீதை உறுதி செய்') :
          b.payment === 'DISPUTED' ? t('Payment issue', 'ஊதியத்தில் சிக்கல்') :
            s.endAt <= now ? t('Shift time ended', 'வேலை நேரம் முடிந்தது') :
              ms <= 0 ? t('In progress', 'நடைபெறுகிறது') :
                ms < 3_600_000 ? t('Starting soon', 'விரைவில் தொடங்கும்') : t('Confirmed', 'உறுதியானது')
      return <Link className="w-booking" key={b.id} to={'/booking/' + b.id}>
        <ShopIcon category={s.category} />
        <div className="w-grow">
          <span className={active ? 'w-active' : 'muted'}>{status} · {dated(s.date, now, t)}</span>
          <h3>{s.role} · {money(s.total)}</h3>
          <p>{s.shopName} · {s.area}</p>
          <p>{schedule(s)}{!['EXPIRED','CANCELLED','REQUESTED'].includes(bStatus) && ' · ' + eventName(b.payment, t)}</p>
        </div>
        <ChevronRight size={20} />
      </Link>
    })}
  </section>
}

function MyShifts() {
  const { t } = useApp()
  const query = useBookings()
  const bookings = [...(query.data ?? [])].sort((a, b) => a.shift.startAt.localeCompare(b.shift.startAt))
  const active = bookings.filter(b => bookingStatus(b) === 'CONFIRMED')
  const requests = bookings.filter(b => bookingStatus(b) === 'REQUESTED')
  const past = bookings.filter(b => bookingStatus(b) !== 'CONFIRMED' && bookingStatus(b) !== 'REQUESTED').reverse()
  const booked = active.reduce((sum, b) => sum + b.shift.total, 0)
  const received = bookings.filter(b => b.payment === 'RECEIVED').reduce((sum, b) => sum + b.shift.total, 0)
  const empty = query.isSuccess && bookings.length === 0
  return <div className={'w-scope w-mine' + (empty ? ' is-empty' : '')}>
    <div className="w-head"><h1>{t('My shifts', 'என் வேலைகள்')}</h1></div>
    {query.isError ? <Retry retry={query.refetch} /> :
      query.isPending ? <p role="status">{t('Loading shifts…', 'வேலைகள் ஏற்றப்படுகின்றன…')}</p> :
        bookings.length ? <>
          <p className="w-totals">
            <span>{t('Active bookings', 'நடப்பு வேலைகள்')} <strong>{money(booked)}</strong></span>
            <span>{t('Confirmed receipts', 'பெற்ற ஊதியம்')} <strong>{money(received)}</strong></span>
          </p>
          <div className="w-groups">
            <BookingsGroup title={t('Awaiting approval', 'ஒப்புதலுக்காகக் காத்திருக்கிறது')} items={requests} />
            <BookingsGroup title={t('Booked', 'முன்பதிவுகள்')} items={active} />
            <BookingsGroup title={t('History', 'வரலாறு')} items={past} />
          </div>
        </> : <div className="w-empty w-placeholder">
          <EmptyArt kind="shifts" />
          <h2>{t('No bookings yet', 'முன்பதிவுகள் இல்லை')}</h2>
          <p>{t('Your requests, confirmed shifts and work history will appear here.', 'உங்கள் கோரிக்கைகள், உறுதியான வேலைகள் மற்றும் பணி வரலாறு இங்கே தெரியும்.')}</p>
          <Link className="btn primary" to="/worker">{t('Find work near me', 'அருகில் வேலை தேடு')}</Link>
        </div>}
  </div>
}

export default function WorkerRoutes() {
  const { gps, setGps } = useApp()
  return <Routes>
    <Route index element={<Feed gps={gps} setGps={setGps} />} />
    <Route path="saved" element={<Feed key="saved" saved gps={gps} setGps={setGps} />} />
    <Route path="shifts" element={<MyShifts />} />
  </Routes>
}
