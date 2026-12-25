import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom'
import {
  ArrowRight, CalendarDays, ChevronDown, ChevronRight, Clock3, Compass, MapPin, Undo2, X,
} from 'lucide-react'
import { bookingStatus, day, type Booking, type Shift } from '../../shared/model'
import { api, money, Sheet, useApp } from '../core'
import { EmptyArt } from './EmptyArt'
import { Details } from './Details'
import { aboutKm, filterParams, readFilters, searchBody, type Filters, type Origin } from './filters'
import { SearchTools, WidenSearch } from './SearchTools'
import { dated, duration, method, rate, Retry, SaveButton, schedule, ShopIcon, unavailable, useBookings, type Page } from './shared'

function useDesktop() {
  const [desktop, set] = useState(() => window.matchMedia('(min-width: 960px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 960px)')
    const change = () => set(mq.matches)
    mq.addEventListener('change', change)
    return () => mq.removeEventListener('change', change)
  }, [])
  return desktop
}

type CardProps = {
  shift: Shift
  current: boolean
  select: (shift: Shift) => void
  save: (shift: Shift) => void
  skip?: (shift: Shift) => void
  busy: boolean
}

function Result({ shift: s, current, select, save, skip, busy }: CardProps) {
  const { t, now } = useApp()
  const label = unavailable(s, t)
  return <article className={'w-card' + (current ? ' is-current' : '')}>
    <div className="w-card-top">
      <ShopIcon category={s.category} />
      <div className="w-grow">
        <h2>{s.role}</h2>
        <p className="muted">{s.shopName}</p>
      </div>
      <SaveButton shift={s} save={save} busy={busy} />
    </div>
    <div className="w-row-wrap">
      <span><MapPin size={16} />{s.area}{s.distance != null && ' · ' + aboutKm(s.distance) + ' km'}</span>
      <span><Clock3 size={16} />{dated(s.date, now, t)} · {schedule(s)}</span>
    </div>
    <div className="w-card-bottom">
      <div className="w-amount">
        <strong>{money(s.total)}</strong> {t('total', 'மொத்தம்')}
        <p>{rate(s, t)} · {method(s, t)} · {duration(s.minutes, t)}</p>
      </div>
      <div className="w-card-tools">
        {skip && <button type="button" className="btn plain" onClick={() => skip(s)} disabled={busy}>
          {t('Skip', 'தவிர்')}
        </button>}
        {label ? <span className="w-status">{label}</span> :
          <button type="button" className="btn w-open" onClick={() => select(s)} aria-current={current || undefined}>
            {t('View shift', 'வேலை விவரம்')} <ArrowRight size={16} />
          </button>}
      </div>
    </div>
  </article>
}

function NextBooking({ items }: { items: Booking[] }) {
  const { t, now } = useApp()
  const next = items.filter(b => ['REQUESTED', 'CONFIRMED'].includes(bookingStatus(b)) && b.shift.endAt > now)
    .sort((a, b) => a.shift.startAt.localeCompare(b.shift.startAt))[0]
  if (!next) return null
  const s = next.shift
  const bStatus = bookingStatus(next)
  return <Link to={'/booking/' + next.id} className="w-next">
    <CalendarDays size={23} />
    <div className="w-grow">
      <strong>{bStatus === 'REQUESTED' ? t('Awaiting approval','ஒப்புதலுக்காகக் காத்திருக்கிறது') : next.payment === 'PAID' ? t('Confirm receipt', 'ரசீதை உறுதி செய்') : next.payment === 'DISPUTED' ? t('Payment issue', 'ஊதியத்தில் சிக்கல்') : s.startAt <= now ? t('In progress', 'நடைபெறுகிறது') : t('Your next shift', 'அடுத்த வேலை')} · {s.role}</strong>
      <span>{dated(s.date, now, t)} · {schedule(s)} · {money(s.total)} · {s.shopName}</span>
    </div>
    <ChevronRight size={21} />
  </Link>
}

type Mark = { id: string; action: 'skip' | 'save'; value: boolean }

type Props = { saved?: boolean; gps?: Origin; setGps: (origin: Origin) => void }

// History entries may be restored after the list unmounts, e.g. after viewing
// a booking. Store scroll positions only and never the sensitive search point.
const positions = new Map<string, number>()

export function Feed({ saved = false, gps, setGps }: Props) {
  const { user, now, t, toast } = useApp()
  const desktop = useDesktop()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const navigation = useNavigationType()
  const requested = params.get('shift')
  const id = requested && /^[\w-]{1,100}$/.test(requested) ? requested : ''
  const filters = readFilters(params, user.profile!, day(now), gps)
  const [snapshot, setSnapshot] = useState<{ shift: Shift; review: boolean }>()
  const [undo, setUndo] = useState('')
  const [hidden, setHidden] = useState('')
  const invoker = useRef<HTMLElement | null>(null)
  const client = useQueryClient()
  const bookings = useBookings()
  const search = useInfiniteQuery({
    queryKey: ['shifts', 'nearby', filters],
    queryFn: ({ pageParam }) => api<Page>('/shifts/search', 'POST', { ...searchBody(filters), page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => last.more ? pages.length + 1 : undefined,
    enabled: !saved,
  })
  const savedList = useQuery({ queryKey: ['saved'], queryFn: () => api<Shift[]>('/saved'), enabled: saved })
  const query = saved ? savedList : search
  const rows = saved ? (savedList.data ?? []) : (search.data?.pages.flatMap(pg => pg.shifts) ?? [])
  const pinned = snapshot?.shift.id === id ? snapshot.shift : undefined
  const detail = useQuery({
    queryKey: ['shifts', 'detail', id],
    queryFn: () => api<Shift>('/shifts/' + id),
    enabled: !!id && !pinned,
  })
  const first = rows.find(s => s.status === 'OPEN')
  const selected = id ? (pinned ?? detail.data) : desktop && first?.id !== hidden ? first : undefined
  // A direct link starts without the feed's local snapshot. Freeze the initial
  // terms here too, so live updates cannot replace them during review.
  useEffect(() => {
    if (id && !pinned && detail.data) setSnapshot({ shift: detail.data, review: false })
  }, [id, pinned, detail.data])
  const mark = useMutation({
    mutationFn: ({ id, action, value }: Mark) =>
      api('/shifts/' + id + '/' + action, 'POST', action === 'save' ? { saved: value } : { skipped: value }),
    onSuccess: async (_, change) => {
      await Promise.all(['shifts', 'saved'].map(key => client.invalidateQueries({ queryKey: [key] })))
      if (change.action === 'skip') setUndo(change.value ? change.id : '')
      if (change.action === 'save') toast(change.value ? t('Shift saved', 'சேமிக்கப்பட்டது') : t('Removed from Saved', 'சேமிப்பிலிருந்து நீக்கப்பட்டது'))
    },
    onError: () => toast(t('Couldn’t save the change. Try again.', 'மாற்றத்தைச் சேமிக்க முடியவில்லை. மீண்டும் முயலவும்.')),
  })

  useLayoutEffect(() => {
    const position = positions.get(location.key)
    if (navigation === 'POP' && position != null) window.scrollTo({ top: position, behavior: 'instant' })
    if (!id && invoker.current) {
      if (invoker.current.isConnected) invoker.current.focus({ preventScroll: true })
      invoker.current = null
    }
    return () => {
      if (positions.size > 80) positions.clear()
      positions.set(location.key, window.scrollY)
    }
  }, [id, location.key, navigation])

  function apply(next: Filters, location?: Origin) {
    if (location) setGps(location)
    setSnapshot(undefined)
    setHidden('')
    invoker.current = null
    const updated = filterParams(next, location ?? gps)
    if (saved) navigate('/worker?' + updated.toString())
    else setParams(updated, { replace: !!id })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  function select(shift: Shift, review = false) {
    if (!id) invoker.current = document.activeElement as HTMLElement | null
    setSnapshot({ shift, review })
    setHidden('')
    const next = new URLSearchParams(params)
    next.set('shift', shift.id)
    setParams(next, { replace: !!id, state: { preview: !id || !!location.state?.preview } })
  }
  function close() {
    if (desktop) setHidden(first?.id ?? '')
    if (!id) return
    if (location.state?.preview) navigate(-1)
    else {
      const next = new URLSearchParams(params)
      next.delete('shift')
      setParams(next, { replace: true })
    }
  }

  const empty = query.isSuccess && rows.length === 0
  const quick = saved && selected ? { ...filters, date: selected.date } : filters
  const loadingDetail = detail.isError ? <Retry retry={detail.refetch} /> :
    <p role="status">{t('Loading shift…', 'வேலை விவரம் ஏற்றப்படுகிறது…')}</p>

  return <div className={'w-scope' + (empty && !selected && !id ? ' is-empty' : '')}>
    <div className={'w-layout' + (selected || id ? ' has-detail' : '')}>
      <section className="w-list" aria-label={saved ? t('Saved shifts', 'சேமித்த வேலைகள்') : t('Nearby shifts', 'அருகிலுள்ள வேலைகள்')}>
        {saved ? <div className="w-head"><h1>{t('Saved shifts', 'சேமித்த வேலைகள்')}</h1></div> :
          <div className="w-search-tools"><SearchTools filters={filters} apply={apply} /></div>}
        {!saved && params.has('origin') && !filters.gps && <p className="w-warning" role="status">
          {t('Your previous location was not stored. Searching from the centre of ', 'முந்தைய இருப்பிடம் சேமிக்கப்படவில்லை. இப்போது தேடும் பகுதி மையம் ')}
          {filters.area}.
        </p>}
        {!saved && bookings.data && <NextBooking items={bookings.data} />}
        {!saved && rows.length > 0 && <div className="w-caption">
          <strong><Compass size={16} />{t('Nearest first', 'அருகாமை வரிசையில்')}</strong>
          <span>{filters.gps ? t('Straight-line estimates from your location', 'உங்கள் இருப்பிடத்திலிருந்து நேர்கோட்டுத் தொலைவு') :
            t('Straight-line estimates from the area centre', 'பகுதி மையத்திலிருந்து நேர்கோட்டுத் தொலைவு')}</span>
        </div>}
        {query.isError && <Retry retry={query.refetch} />}
        {query.isPending && <div role="status" className="w-empty">
          {query.isPaused ? t('Waiting for your connection…', 'இணைய இணைப்புக்காகக் காத்திருக்கிறது…') :
            t('Looking for shifts…', 'வேலைகளைத் தேடுகிறது…')}
        </div>}
        {rows.length > 0 && <div className="w-results">
          {rows.map(s => <Result key={s.id} shift={s} current={s.id === selected?.id} select={select}
            save={shift => mark.mutate({ id: shift.id, action: 'save', value: !shift.saved })}
            skip={saved ? undefined : shift => {
              if (id === shift.id) close()
              mark.mutate({ id: shift.id, action: 'skip', value: true })
            }}
            busy={mark.isPending && mark.variables.id === s.id} />)}
        </div>}
        {!saved && search.hasNextPage && <button className="btn" onClick={() => search.fetchNextPage()} disabled={search.isFetching}>
          {t('Show more shifts', 'மேலும் காட்டு')} <ChevronDown size={18} />
        </button>}
        {empty && <div className="w-empty w-placeholder">
          <EmptyArt kind={saved ? 'saved' : 'nearby'}/>
          {saved ? <>
            <h2>{t('No saved shifts yet', 'சேமித்த வேலைகள் இல்லை')}</h2>
            <p>{t('Tap the bookmark on a nearby shift to keep it here for later.', 'வேலையை இங்கே காண சேமிப்புக் குறியை அழுத்தவும்.')}</p>
            <Link className="btn primary" to="/worker">{t('Find work near me', 'அருகில் வேலை தேடு')}</Link>
          </> : <>
            <h2>{t('No matching shifts', 'பொருத்தமான வேலைகள் இல்லை')}</h2>
            <p>{t('No open shifts fit your schedule and filters within ', 'உங்கள் நேரம் மற்றும் விருப்பத்திற்கு ஏற்ற வேலைகள் இல்லை · ')}{filters.radius} km.</p>
            <WidenSearch filters={filters} apply={apply} />
          </>}
        </div>}
      </section>
      {selected ? <Details key={selected.id + ':' + selected.version + ':' + id} shift={selected} selected={!!id}
        initialReview={!!pinned && !!snapshot?.review} desktop={desktop}
        close={close} select={select} filters={quick} apply={apply} /> :
        id && (desktop ? <aside className="w-empty">{loadingDetail}<button type="button" className="btn" onClick={close}>
          {t('Close', 'மூடு')}</button></aside> :
          <Sheet title={t('Shift details', 'வேலை விவரங்கள்')} onClose={close}>{loadingDetail}</Sheet>)}
    </div>
    {undo && <div className="w-undo">
      <span role="status">{t('Shift skipped', 'வேலை தவிர்க்கப்பட்டது')}</span>
      <button className="btn plain" disabled={mark.isPending}
        onClick={() => mark.mutate({ id: undo, action: 'skip', value: false })}>
        <Undo2 size={17} />{t('Undo', 'மீட்டெடு')}
      </button>
      <button className="icon-btn" aria-label={t('Dismiss', 'மூடு')} onClick={() => setUndo('')}><X size={18} /></button>
    </div>}
  </div>
}
