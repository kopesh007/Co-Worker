import {Liquid} from '../Liquid'
import { useRef, useState, type FormEvent } from 'react'
import { CalendarDays, Check, ChevronDown, Crosshair, MapPin, Radius, Search, SlidersHorizontal, X } from 'lucide-react'
import { areas, categories, day, type Point } from '../../shared/model'
import { categoryName, money, Sheet, useApp } from '../core'
import { dated } from './shared'
import { maxRadius, nextDay, radii, type Filters, type Origin } from './filters'

type Tools = {
  filters: Filters
  apply: (filters: Filters, location?: Origin) => void
}

function AreaPicker({ filters, apply, close }: Tools & { close: () => void }) {
  const { t } = useApp()
  const [text, setText] = useState('')
  const [requesting, setRequesting] = useState(false)
  const [message, setMessage] = useState('')
  const active = useRef(true)

  function pickArea(name: string, point: Point) {
    active.current = false
    apply({ ...filters, gps: false, area: name, point })
  }

  function locate() {
    setRequesting(true)
    setMessage('')
    const failed = () => {
      if (!active.current) return
      setRequesting(false)
      setMessage(t('Location unavailable. Check your permissions or choose an area below.',
        'இருப்பிடம் கிடைக்கவில்லை. அனுமதிகளைச் சரிபார்க்கவும் அல்லது கீழே பகுதியைத் தேர்ந்தெடுக்கவும்.'))
    }
    if (!navigator.geolocation) return failed()
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (!active.current) return
      const point: Point = [coords.longitude, coords.latitude]
      apply({ ...filters, point, gps: true }, { point, key: crypto.randomUUID() })
    }, failed, { timeout: 10000, maximumAge: 60000 })
  }

  const clean = (s: string) => s.toLowerCase().replace(/[ .-]/g, '')
  const matches = areas.filter(a => clean(a.name).includes(clean(text)))
  return <Sheet title={t('Choose an area', 'பகுதியைத் தேர்ந்தெடுக்கவும்')}
    onClose={() => { active.current = false; close() }}>
    <div className="w-scope stack">
      <button className="btn w-location" onClick={locate} disabled={requesting}>
        <Crosshair size={19} />{requesting ? t('Finding your location…', 'இருப்பிடத்தைத் தேடுகிறது…') : t('Use my location', 'என் இருப்பிடத்தைப் பயன்படுத்து')}
      </button>
      <p className="muted w-small">{t('We use your location for this search only. It stays private.',
        'இந்தத் தேடலுக்கு மட்டும் உங்கள் இருப்பிடத்தைப் பயன்படுத்துகிறோம். அது பகிரப்படாது.')}</p>
      {message && <p role="alert" className="w-warning">{message}</p>}
      <label className="w-search">
        <Search size={18} />
        <input type="search" value={text} onChange={e => setText(e.target.value)}
          aria-label={t('Search areas', 'பகுதிகளைத் தேடு')} placeholder={t('Search Chennai areas', 'சென்னை பகுதிகளைத் தேடு')} />
      </label>
      <div className="w-areas">
        {matches.map(a => <button key={a.name} className="w-choose" onClick={() => pickArea(a.name, a.point)}
          aria-pressed={!filters.gps && filters.area === a.name}>
          <MapPin size={18} />{a.name}
          {!filters.gps && filters.area === a.name && <Check size={18} />}
        </button>)}
        {!matches.length && <p>{t('No areas found. Try another name.', 'பகுதி கிடைக்கவில்லை. வேறு பெயரை முயலவும்.')}</p>}
      </div>
    </div>
  </Sheet>
}

type Mode = 'area' | 'radius' | 'date' | 'filters'

function FieldPicker({ filters, mode, apply, close }: Tools & { mode: Mode; close: () => void }) {
  const { t, ta, now, user } = useApp()
  const [draft, set] = useState(filters)
  const [radius, setRadius] = useState(String(draft.radius))
  const [minimum, setMinimum] = useState(draft.minimum ? String(draft.minimum / 100) : '')
  const today = day(now)
  const invalidHours = !!(draft.from && draft.to && draft.from >= draft.to)
  const all = mode === 'filters'
  const title = mode === 'radius' ? t('Search radius', 'தேடல் தொலைவு') :
    mode === 'date' ? t('Choose a date', 'நாளைத் தேர்ந்தெடுக்கவும்') : t('Filters', 'வடிகட்டிகள்')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (invalidHours) return
    apply({ ...draft, radius: Number(radius), minimum: minimum ? Math.round(Number(minimum) * 100) : undefined })
  }
  function reset() {
    set({ ...draft, category: undefined, basis: undefined, minimum: undefined, from: undefined, to: undefined, date: today })
    setRadius(String(user.profile?.radius ?? 5))
    setMinimum('')
  }

  return <Sheet title={title} onClose={close} footer={<div className="w-actions">
    {all && <button type="button" className="btn" onClick={reset}>{t('Reset', 'மீட்டமை')}</button>}
    <button className="btn primary" form="search-filters" type="submit" disabled={invalidHours}>
      {t('Show shifts', 'வேலைகளைக் காட்டு')}
    </button>
  </div>}>
    <form id="search-filters" className="stack w-scope" onSubmit={submit}>
      {(all || mode === 'date') && <label className="field">{t('Date', 'தேதி')}
        <input type="date" required min={today} value={draft.date} onChange={e => set({ ...draft, date: e.target.value })} />
      </label>}
      {(all || mode === 'radius') && <>
        <div className="w-presets" role="group" aria-label={t('Radius in km', 'தேடல் தொலைவு கி.மீ.')}>
          {radii.map(r => <button className="btn" type="button" key={r} aria-pressed={Number(radius) === r}
            onClick={() => setRadius(String(r))}>{r} km</button>)}
        </div>
        <label className="field">{t('Custom radius (km)', 'விரும்பிய தொலைவு (கி.மீ.)')}
          <input required type="number" min="0.1" max={maxRadius} step="0.1" inputMode="decimal" value={radius}
            onChange={e => setRadius(e.target.value)} />
        </label>
      </>}
      {all && <>
        <div className="w-two">
          <label className="field">{t('Available from', 'தொடக்க நேரம்')}
            <input type="time" value={draft.from ?? ''} onChange={e => set({ ...draft, from: e.target.value || undefined })} />
          </label>
          <label className="field">{t('Until', 'முடிவு நேரம்')}
            <input type="time" value={draft.to ?? ''} onChange={e => set({ ...draft, to: e.target.value || undefined })} />
          </label>
        </div>
        {invalidHours && <p className="w-warning" role="alert">
          {t('The end must be later than the start.', 'முடிவு நேரம் தொடக்க நேரத்திற்குப் பின் இருக்க வேண்டும்.')}
        </p>}
        <label className="field">{t('Category', 'வகை')}
          <select value={draft.category ?? ''} onChange={e => set({ ...draft, category: categories.find(c => c === e.target.value) })}>
            <option value="">{t('All categories', 'அனைத்து வகைகளும்')}</option>
            {categories.map(c => <option value={c} key={c}>{categoryName(c, ta)}</option>)}
          </select>
        </label>
        <label className="field">{t('Pay basis', 'ஊதிய வகை')}
          <select value={draft.basis ?? ''} onChange={e => set({ ...draft, basis: e.target.value as Filters['basis'] || undefined })}>
            <option value="">{t('Any pay basis', 'அனைத்து வகைகளும்')}</option>
            <option value="hourly">{t('Per hour', 'மணிநேரம்')}</option>
            <option value="fixed">{t('Fixed for this shift', 'நிலையான ஊதியம்')}</option>
          </select>
        </label>
        <label className="field">{t('Minimum total (₹)', 'குறைந்தபட்ச ஊதியம் (₹)')}
          <input type="number" min="0" max="24000000" step="0.01" inputMode="decimal" value={minimum} placeholder="0"
            onChange={e => setMinimum(e.target.value)} />
        </label>
      </>}
    </form>
  </Sheet>
}

export function SearchTools({ filters, apply }: Tools) {
  const { t, ta, now } = useApp()
  const [mode, setMode] = useState<Mode>()
  const today = day(now)
  const tomorrow = nextDay(today)
  const customDate = filters.date !== today && filters.date !== tomorrow
  const extra = [
    { label: filters.category && categoryName(filters.category, ta), unset: { category: undefined } },
    { label: filters.basis && (filters.basis === 'fixed' ? t('Fixed pay', 'நிலையான ஊதியம்') : t('Per hour', 'மணிநேரம்')), unset: { basis: undefined } },
    { label: filters.minimum && money(filters.minimum) + '+', unset: { minimum: undefined } },
    { label: (filters.from || filters.to) && (filters.from ?? '00:00') + '–' + (filters.to ?? '23:59'), unset: { from: undefined, to: undefined } },
  ].filter(x => x.label)
  const close = () => setMode(undefined)
  const change: Tools['apply'] = (next, location) => { close(); apply(next, location) }

  return <>
    <div className="w-head">
      <h1>{t('Nearby shifts', 'அருகிலுள்ள வேலைகள்')}</h1>
      <div className="w-place">
        <button className="btn" onClick={() => setMode('area')} title={t('Choose an area', 'பகுதியைத் தேர்ந்தெடுக்கவும்')}>
          <MapPin size={18} />{filters.gps ? t('My location', 'என் இருப்பிடம்') : filters.area}<ChevronDown size={16} />
        </button>
        <button className="btn" onClick={() => setMode('radius')} title={t('Search radius', 'தேடல் தொலைவு')}>
          <Radius size={18} />{filters.radius} km<ChevronDown size={16} />
        </button>
      </div>
    </div>
    <div className="w-bar">
      <div className="w-date" role="group" aria-label={t('Choose a date', 'நாளைத் தேர்ந்தெடுக்கவும்')}>
        <button aria-pressed={filters.date === today} onClick={() => apply({ ...filters, date: today })}>{filters.date===today&&<Liquid group="date"/>}{t('Today', 'இன்று')}</button>
        <button aria-pressed={filters.date === tomorrow} onClick={() => apply({ ...filters, date: tomorrow })}>{filters.date===tomorrow&&<Liquid group="date"/>}{t('Tomorrow', 'நாளை')}</button>
        <button aria-pressed={customDate} aria-label={t('Choose a date', 'நாளைத் தேர்ந்தெடுக்கவும்')} onClick={() => setMode('date')}>{customDate&&<Liquid group="date"/>}
          <CalendarDays size={17} />
          {customDate ? dated(filters.date, now, t) : <span>{t('Pick date', 'நாள் தேர்வு')}</span>}
        </button>
      </div>
      <button className="btn w-filter" onClick={() => setMode('filters')}>
        <SlidersHorizontal size={18} />{t('Filters', 'வடிகட்டிகள்')}{!!extra.length && ' (' + extra.length + ')'}
      </button>
    </div>
    {!!extra.length && <div className="w-tags">
      {extra.map(({ label, unset }) => <button key={label} onClick={() => change({ ...filters, ...unset })}>
        {label}<X size={16} />
      </button>)}
    </div>}
    {mode === 'area' ? <AreaPicker filters={filters} apply={change} close={close} /> :
      mode && <FieldPicker filters={filters} mode={mode} apply={change} close={close} />}
  </>
}

export function WidenSearch({ filters, apply }: Tools) {
  const { t, now } = useApp()
  const radius = [...radii, maxRadius].find(r => r > filters.radius)
  const tomorrow = nextDay(day(now))
  return <div className="w-actions">
    {radius && <button className="btn" onClick={() => apply({ ...filters, radius })}>{t('Try ', 'தேடுக ')}{radius} km</button>}
    {filters.date !== tomorrow && <button className="btn" onClick={() => apply({ ...filters, date: tomorrow })}>{t('Try tomorrow', 'நாளை முயல்க')}</button>}
    {!radius && filters.date === tomorrow && <button className="btn" onClick={() => apply({ ...filters, category: undefined, basis: undefined, from: undefined, to: undefined, minimum: undefined, date: day(now) })}>
      {t('Reset filters', 'வடிகட்டிகளை மீட்டமை')}
    </button>}
  </div>
}
