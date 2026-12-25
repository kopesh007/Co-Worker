import { useState } from 'react'
import { ArrowRight, CalendarDays, Check, ChevronDown, Clock3, MapPin, Pencil, Store, Wallet } from 'lucide-react'
import { areas, categories, day, type Profile, type ShiftInput } from '../../shared/model'
import { Worksite } from '../Worksite'
import { addDays, categoryName, clock, money, useApp } from '../core'
import { amountInPaise, checkTime, defaultDue, preview, suggestedStart } from './draft'
import { duration, hours, shortDate, when } from './format'

type Fields = {
  draft: ShiftInput
  update: (fields: Partial<ShiftInput>) => void
  profile: Profile
}

function areaCentre({ area, point }: ShiftInput) {
  return areas.some(a => a.name === area && a.point[0] === point[0] && a.point[1] === point[1])
}

export function Work({ draft, update, profile }: Fields) {
  const { t, ta } = useApp()
  const [override, setOverride] = useState(() =>
    draft.area !== profile.area || draft.address !== profile.address || String(draft.point) !== String(profile.point))
  return <>
    <div className="own-pair">
      <label className="field">{t('Role', 'வேலைப் பெயர்')}
        <input required type="text" maxLength={80} value={draft.role}
          placeholder={t('Counter assistant', 'விற்பனை உதவியாளர்')}
          onChange={e => update({ role: e.target.value })} />
      </label>
      <label className="field">{t('Category', 'வகை')}
        <select value={draft.category} onChange={e => update({ category: e.target.value as ShiftInput['category'] })}>
          {categories.map(c => <option key={c} value={c}>{categoryName(c, ta)}</option>)}
        </select>
      </label>
    </div>
    <label className="field">{t('Duties', 'பொறுப்புகள்')}
      <textarea required rows={3} maxLength={500} value={draft.duties}
        placeholder={t('Fold sarees, organise shelves and help customers find sizes.',
          'புடவைகளை மடித்தல், அலமாரிகளை அடுக்குதல், வாடிக்கையாளருக்கு உதவுதல்.')}
        onChange={e => update({ duties: e.target.value })} />
    </label>
    <section className="own-stack sm">
      <div className="own-row between">
        <h3 className="own-row"><MapPin size={18} />{t('Work location', 'வேலை இடம்')}</h3>
        <button type="button" className="own-link" onClick={() => {
          if (override) update({ area: profile.area, point: profile.point, address: profile.address })
          setOverride(!override)
        }}>
          {override ? <><Store size={16} />{t('Use saved shop', 'சேமித்த கடை')}</>
            : <><Pencil size={16} />{t('Change location', 'இடத்தை மாற்றுக')}</>}
        </button>
      </div>
      {override ? <>
        <Worksite area={draft.area} point={draft.point} onChange={(area, point) => update({ area, point })} />
        <label className="field">{t('Exact work address', 'முழு வேலை முகவரி')}
          <textarea required rows={2} maxLength={300} value={draft.address}
            onChange={e => update({ address: e.target.value })} />
        </label>
      </> : <div className="own-worksite own-stack xs">
        <strong>{profile.shopName} · {draft.area}</strong>
        <p>{draft.address}</p>
        {areaCentre(draft) && <p className="own-caption">
          {t('Distance estimated from the area centre.', 'தூரம் இப்பகுதியின் மையத்திலிருந்து கணக்கிடப்படும்.')}
        </p>}
      </div>}
    </section>
    <details className="own-extras" open={!!(draft.skills || draft.languages || draft.instructions) || undefined}>
      <summary className="own-row between">
        <span>{t('Skills, languages & instructions', 'திறன்கள், மொழிகள், வழிமுறைகள்')}
          <span className="own-caption"> · {t('Optional', 'விருப்பம்')}</span>
        </span>
        <ChevronDown size={18} />
      </summary>
      <div className="own-stack sm">
        <div className="own-pair">
          <label className="field">{t('Skills', 'திறன்கள்')}
            <input value={draft.skills} maxLength={160} placeholder={t('Sales, billing', 'விற்பனை, பில் போடுதல்')}
              onChange={e => update({ skills: e.target.value })} />
          </label>
          <label className="field">{t('Languages', 'மொழிகள்')}
            <input value={draft.languages} maxLength={160} placeholder={t('Tamil, English', 'தமிழ், ஆங்கிலம்')}
              onChange={e => update({ languages: e.target.value })} />
          </label>
        </div>
        <label className="field">{t('Instructions for the confirmed worker', 'உறுதியான பணியாளருக்கான வழிமுறைகள்')}
          <textarea rows={2} maxLength={400} value={draft.instructions}
            placeholder={t('Meet the manager at the entrance.', 'வாசலில் மேலாளரைச் சந்திக்கவும்.')}
            onChange={e => update({ instructions: e.target.value })} />
        </label>
      </div>
    </details>
  </>
}

export function Time({ draft, update, profile }: Fields) {
  const { t, ta, now } = useApp()
  const today = day(now)
  const tomorrow = addDays(today, 1)
  const next = suggestedStart(now)
  const canShorten = next && draft.date === today && draft.start < next && draft.end > next
  const hasFullDay = !!(profile.opens && profile.closes)
  const [full, setFull] = useState(hasFullDay && draft.start === profile.opens && draft.end === profile.closes)
  const problem = checkTime(draft, now, t)
  const totals = preview(draft)
  return <>
    <fieldset className="own-stack sm">
      <legend>{t('Date', 'தேதி')}</legend>
      <div className="own-options own-option-fill">
        <button className="own-choice" type="button" aria-pressed={draft.date === today}
          onClick={() => update({ date: today })}>{t('Today', 'இன்று')}</button>
        <button className="own-choice" type="button" aria-pressed={draft.date === tomorrow}
          onClick={() => update({ date: tomorrow })}>{t('Tomorrow', 'நாளை')}</button>
        <label className="own-calendar">
          <input aria-label={t('Calendar date', 'நாள்காட்டியில் தேதி')} type="date" value={draft.date}
            min={today} max="9999-12-31" required onChange={e => update({ date: e.target.value })} />
        </label>
      </div>
      {draft.date && <p className="own-caption">{shortDate(draft.date, ta)} · {t('India time', 'இந்திய நேரம்')}</p>}
    </fieldset>
    <fieldset className="own-stack sm">
      <legend>{t('Hours', 'வேலை நேரம்')}</legend>
      <div className="own-options own-option-fill">
        <button className="own-choice" type="button" aria-pressed={full} disabled={!hasFullDay}
          onClick={() => { setFull(true); update({ start: profile.opens, end: profile.closes }) }}>
          {t('Full shop day', 'முழு கடை நேரம்')}
        </button>
        <button className="own-choice" type="button" aria-pressed={!full} onClick={() => setFull(false)}>
          {t('Custom hours', 'வேறு நேரம்')}
        </button>
      </div>
      {!hasFullDay && <p className="own-caption">{t('Enter both times or save your shop hours in Profile.',
        'இரு நேரங்களையும் உள்ளிடவும் அல்லது கடை நேரத்தைச் சுயவிவரத்தில் சேமிக்கவும்.')}</p>}
      {full ? <p className="own-row strong"><Clock3 size={17} /> {hours(draft)}</p> :
        <div className="own-pair">
          <label className="field">{t('Start time', 'தொடக்க நேரம்')}
            <input type="time" required value={draft.start} onChange={e => update({ start: e.target.value })} />
          </label>
          <label className="field">{t('End time', 'முடிவு நேரம்')}
            <input type="time" required value={draft.end} onChange={e => update({ end: e.target.value })} />
          </label>
        </div>}
    </fieldset>
    {problem && draft.start && draft.end && <div className="own-hint">
      <div className="own-stack xs">
        {problem}
        {canShorten && <button type="button" className="own-link" onClick={() => {
          setFull(false)
          update({ start: next })
        }}>{t('Start at ', 'தொடக்க நேரம் ')}{clock(next)} <ArrowRight size={16} /></button>}
      </div>
    </div>}
    {totals && !problem && <p className="own-success">
      <Check size={17} />{duration(totals.minutes, t)} · {t('The entire shift is paid.', 'முழு நேரத்திற்கும் ஊதியம்.')}
    </p>}
  </>
}

export function Pay({ draft, update, rupees, setRupees }: Fields & { rupees: string, setRupees: (value: string) => void }) {
  const { t } = useApp()
  const totals = preview(draft)
  const hourly = draft.basis === 'hourly'
  return <>
    <div className="own-pay-split">
      <fieldset className="own-stack sm">
        <legend>{t('Pay basis', 'ஊதிய முறை')}</legend>
        <div className="own-options own-option-fill">
          <button className="own-choice" type="button" aria-pressed={hourly} onClick={() => update({ basis: 'hourly' })}>
            {t('Per hour', 'மணிநேரத்திற்கு')}
          </button>
          <button className="own-choice" type="button" aria-pressed={!hourly} onClick={() => update({ basis: 'fixed' })}>
            {t('Fixed for this shift', 'இந்த வேலைக்கு நிலையான தொகை')}
          </button>
        </div>
      </fieldset>
      <label className="field">{t('Amount (₹)', 'தொகை (₹)')}
        <input inputMode="decimal" required maxLength={10} placeholder={hourly ? '100' : '750'} value={rupees}
          onChange={e => { setRupees(e.target.value); update({ amount: amountInPaise(e.target.value) }) }} />
      </label>
    </div>
    <div className="own-pay own-row between">
      <div className="own-stack xs">
        <strong>{t('Total pay', 'மொத்த ஊதியம்')}</strong>
        {totals && <span>{duration(totals.minutes, t)}
          {hourly && !!draft.amount && ' × ' + money(draft.amount) + t('/hour', '/மணி')}
        </span>}
      </div>
      <strong className="own-amount" role="status">{totals?.total ? money(totals.total) : '—'}</strong>
    </div>
    <div className="own-pay-split">
      <fieldset className="own-stack sm">
        <legend>{t('Payment method', 'பணம் கொடுக்கும் முறை')}</legend>
        <div className="own-options own-option-fill">
          <button className="own-choice" type="button" aria-pressed={draft.method === 'Cash'} onClick={() => update({ method: 'Cash' })}>
            {t('Cash', 'ரொக்கம்')}
          </button>
          <button className="own-choice" type="button" aria-pressed={draft.method === 'UPI'} onClick={() => update({ method: 'UPI' })}>
            UPI
          </button>
        </div>
      </fieldset>
      <label className="field">{t('Payment due', 'ஊதியம் வழங்கும் நேரம்')}
        <select value={draft.due === defaultDue ? 'end' : 'other'} onChange={e => update({ due: e.target.value === 'end' ? defaultDue : '' })}>
          <option value="end">{t('End of shift', 'வேலை முடிந்ததும்')}</option>
          <option value="other">{t('Another time', 'வேறு நேரம்')}</option>
        </select>
      </label>
    </div>
    {draft.due !== defaultDue && <label className="field">{t('Specify when', 'எப்போது என்று குறிப்பிடவும்')}
      <input required value={draft.due} maxLength={120} placeholder={t('By 5 PM the next day', 'மறுநாள் மாலை 5 மணிக்குள்')}
        onChange={e => update({ due: e.target.value })} />
    </label>}
  </>
}

export function Preview({ draft, profile }: Pick<Fields, 'draft' | 'profile'>) {
  const { t, now, ta } = useApp()
  const totals = preview(draft)
  return <div className="own-stack sm own-preview">
    <p className="own-eyebrow">{t('Worker preview', 'பணியாளர் பார்வை')}</p>
    <div className="own-card own-stack">
      <header className="own-stack sm">
        <div className="own-row between"><span className="own-status blue">{categoryName(draft.category, ta)}</span>
          <p className="own-caption">{t('1 opening', '1 காலியிடம்')}</p>
        </div>
        <div className="own-stack xs">
          <h2>{draft.role.trim() || t('Your shift', 'உங்கள் வேலை')}</h2>
          <p className="own-caption">{profile.shopName} · {draft.area}</p>
        </div>
        <div className="own-stack xs">
          <div className="own-row"><strong className="own-amount">{totals?.total ? money(totals.total) : '—'}</strong>
            {t('total', 'மொத்தம்')}
          </div>
          <p className="own-caption">{draft.basis === 'hourly'
            ? (draft.amount ? money(draft.amount) + t('/hour', '/மணி') : t('Per hour', 'மணி நேரத்திற்கு'))
            : t('Fixed pay', 'நிலையான ஊதியம்')}</p>
        </div>
      </header>
      <hr className="own-rule" />
      <div className="own-stack sm">
        {draft.date && <p className="own-row"><CalendarDays size={17} />{when(draft.date, now, ta)}
          {(when(draft.date, now, ta) !== shortDate(draft.date, ta)) && ' · ' + shortDate(draft.date, ta)}
        </p>}
        {totals && <p className="own-row"><Clock3 size={17} />{hours(draft)} · {duration(totals.minutes, t)}</p>}
        <p className="own-row"><Wallet size={17} />{draft.method === 'UPI' ? 'UPI' : t('Cash', 'ரொக்கம்')} · {draft.due === defaultDue
          ? t('End of shift', 'வேலை முடிந்ததும்') : draft.due}</p>
      </div>
      {draft.duties && <p className="own-prose">{draft.duties}</p>}
      {draft.skills && <p><strong>{t('Skills', 'திறன்கள்')}</strong> · {draft.skills}</p>}
      {draft.languages && <p><strong>{t('Languages', 'மொழிகள்')}</strong> · {draft.languages}</p>}
    </div>
  </div>
}

export function Review({ draft, verified, setVerified }: {
  draft: ShiftInput, verified: boolean, setVerified: (value: boolean) => void
}) {
  const { t } = useApp()
  return <>
    <div className="own-worksite own-stack sm">
      <h3 className="own-row"><MapPin size={18} />{draft.area}</h3>
      <p>{draft.address}</p>
      {draft.instructions && <p className="own-prose">{draft.instructions}</p>}
      <p className="own-caption">{areaCentre(draft)
        ? t('Distance estimated from the area centre.', 'தூரம் இப்பகுதியின் மையத்திலிருந்து கணக்கிடப்படும்.')
        : t('Distance estimated from your selected point.', 'தூரம் நீங்கள் தேர்ந்தெடுத்த இடத்திலிருந்து கணக்கிடப்படும்.')}</p>
    </div>
    <p>{t('Everyone sees the area. Only the confirmed worker will get your full address, instructions and phone number.',
      'அனைவருக்கும் பகுதி தெரியும். உறுதி செய்த பணியாளருக்கு மட்டுமே முழு முகவரி, வழிமுறைகள், கைபேசி எண் கிடைக்கும்.')}</p>
    <p>{t('Review the first request and accept before the start time. You pay the worker directly.',
      'தொடக்க நேரத்திற்கு முன் முதல் கோரிக்கையைப் பார்த்து ஏற்கவும். அவருக்கு நேரடியாகப் பணம் கொடுக்க வேண்டும்.')}</p>
    <label className="own-check">
      <input type="checkbox" checked={verified} required onChange={e => setVerified(e.target.checked)} />
      <span>{t('I confirm this work area and address', 'வேலைப் பகுதியையும் முகவரியையும் உறுதி செய்கிறேன்')} · {draft.area}</span>
    </label>
  </>
}
