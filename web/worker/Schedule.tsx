import { CircleCheck, TriangleAlert } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { Link } from 'react-router-dom'
import type { Booking, Shift } from '../../shared/model'
import { clock, useApp } from '../core'
import { motionTokens } from '../lib/motion-tokens'
import { minutes } from './filters'
import { schedule } from './shared'

export function clashes(s: Shift, b: Shift) {
  return s.startAt < b.endAt && b.startAt < s.endAt
}

function Timeline({ shift, booked }: { shift: Shift; booked: Booking[] }) {
  const reduced = useReducedMotion()
  const all = [shift, ...booked.map(b => b.shift)]
  const lo = Math.floor(Math.min(480, ...all.map(s => minutes(s.start))) / 120) * 120
  const hi = Math.ceil(Math.max(1200, ...all.map(s => minutes(s.end))) / 120) * 120
  const scale = (value: number) => (100 * value / (hi - lo)) + '%'
  const style = (s: Shift) => ({
    left: scale(minutes(s.start) - lo),
    width: scale(minutes(s.end) - minutes(s.start)),
  })
  return <div aria-hidden className="w-timeline">
    <div className="w-track">
      <motion.div className="w-selected" style={style(shift)}
        initial={reduced === false ? { scaleX: 0.5 } : false} animate={{ scaleX: 1 }}
        transition={motionTokens.spring} />
      {booked.map(b => <span key={b.id} className="w-other" style={style(b.shift)} />)}
    </div>
    <div className="w-scale">{[0, 1, 2, 3, 4].map(n => {
      const tick = lo + (hi - lo) * n / 4
      return <span key={n}>{clock(String(Math.floor(tick / 60) % 24).padStart(2, '0') + (tick % 60 ? ':30' : ':00'))}</span>
    })}</div>
  </div>
}

export function Schedule({ shift, booked }: { shift: Shift; booked: Booking[] }) {
  const { t } = useApp()
  const conflict = booked.find(b => clashes(shift, b.shift))
  const tight = booked.some(({ shift: b }) => !clashes(shift, b) &&
    Math.max(minutes(b.start) - minutes(shift.end), minutes(shift.start) - minutes(b.end)) < 30)
  return <section className="w-schedule">
    <h3>{t('Will this shift fit?', 'இந்த வேலை நேரம் பொருந்துமா?')}</h3>
    <Timeline shift={shift} booked={booked} />
    <div className="w-current"><i />{schedule(shift)} · {t('This shift', 'இந்த வேலை')}</div>
    {booked.map(b => <Link key={b.id} to={'/booking/' + b.id} className="w-current">
      <i />{schedule(b.shift)} · {b.shift.role}
    </Link>)}
    {conflict ? <Link className="w-warning" to={'/booking/' + conflict.id}>
      <TriangleAlert size={16} />{t('You already have a shift from ' + clock(conflict.shift.start) + ' to ' + clock(conflict.shift.end),
        'ஏற்கெனவே ' + schedule(conflict.shift) + ' வேலை உள்ளது')}
    </Link> : tight ? <p className="w-warning">
      <TriangleAlert size={16} />{t('Less than 30 minutes between shifts. Allow for travel.', 'வேலைகளுக்கு இடையே 30 நிமிடங்களுக்கும் குறைவு. பயண நேரத்தைக் கணக்கிடுங்கள்.')}
    </p> : <p className="w-ok"><CircleCheck size={16} />
      {booked.length ? t('No overlap with your other shifts', 'மற்ற வேலையுடன் நேரம் மோதவில்லை') :
        t('No other shifts booked this day', 'அன்று வேறு வேலை எதுவும் இல்லை')}
    </p>}
  </section>
}
