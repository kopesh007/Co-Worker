import { day, type Booking, type Shift } from '../../shared/model'
import { addDays, clock, type Translate } from '../core'

export function shortDate(date: string, ta: boolean) {
  const parsed = new Date(date + 'T12:00:00+05:30')
  if (Number.isNaN(parsed.getTime())) return ''
  return new Intl.DateTimeFormat(ta ? 'ta-IN' : 'en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata'
  }).format(parsed)
}

export function when(date: string, now: string, ta: boolean) {
  if (date === day(now)) return ta ? 'இன்று' : 'Today'
  if (date === addDays(day(now), 1)) return ta ? 'நாளை' : 'Tomorrow'
  return shortDate(date, ta)
}

export function hours({ start, end }: Pick<Shift, 'start' | 'end'>) {
  return clock(start) + '–' + clock(end)
}

export function duration(minutes: number, t: Translate) {
  const h = Math.floor(minutes / 60), m = minutes % 60
  if (!m) return t(h + (h === 1 ? ' paid hour' : ' paid hours'), h + ' மணி நேர ஊதியம்')
  return t((h ? h + ' hr ' : '') + m + ' min paid', (h ? h + ' மணி ' : '') + m + ' நிமிட ஊதியம்')
}

export function paymentText(status: Booking['payment'], t: Translate) {
  switch (status) {
    case 'PAID': return t('You marked paid', 'நீங்கள் பணம் கொடுத்ததாகக் குறித்தீர்கள்')
    case 'RECEIVED': return t('Worker confirmed receipt', 'பணியாளர் பணம் பெற்றதை உறுதி செய்தார்')
    case 'DISPUTED': return t('Payment disputed', 'ஊதியத்தில் சிக்கல்')
    default: return t('Payment pending', 'ஊதியம் நிலுவையில் உள்ளது')
  }
}

export function isEnded(shift: Shift, now: string) {
  return Date.parse(shift.endAt) <= Date.parse(now)
}
