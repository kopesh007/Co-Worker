import { Bookmark, CakeSlice, PenLine, ShoppingBasket, Shirt, Store, Utensils, type LucideIcon } from 'lucide-react'
import { day, type Booking, type Category, type Shift } from '../../shared/model'
import { api, clock, money, useApp } from '../core'
import { useQuery } from '@tanstack/react-query'

type Lang = ReturnType<typeof useApp>['t']
export type Page = { shifts: Shift[]; more: boolean }

export function useBookings() {
  return useQuery({ queryKey: ['bookings'], queryFn: () => api<Booking[]>('/bookings') })
}

const icons: Record<Category, LucideIcon> = {
  Textiles: Shirt, Bakery: CakeSlice, Grocery: ShoppingBasket, Stationery: PenLine, Restaurant: Utensils, Other: Store,
}

export function ShopIcon({ category }: { category: Category }) {
  const Icon = icons[category] || Store
  return <span aria-hidden className={'w-icon w-' + category}><Icon size={24} strokeWidth={1.8} /></span>
}

export function schedule(s: Shift) {
  return clock(s.start) + '–' + clock(s.end)
}

export function dated(date: string, now: string, t: Lang) {
  const today = day(now)
  if (today === date) return t('Today', 'இன்று')
  if (day(new Date(Date.parse(today + 'T00:00Z') + 86_400_000)) === date) return t('Tomorrow', 'நாளை')
  return new Intl.DateTimeFormat(t('en-IN', 'ta-IN'), {
    day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata',
    ...(today.slice(0, 4) !== date.slice(0, 4) ? { year: 'numeric' } : {}),
  }).format(new Date(date + 'T00:00Z'))
}

export function duration(mins: number, t: Lang) {
  const hours = Math.floor(mins / 60)
  const rest = mins % 60
  if (!rest) return t(hours + (hours === 1 ? ' paid hour' : ' paid hours'), hours + ' மணி நேர ஊதியம்')
  const time = (hours ? hours + t(' hr ', ' மணி ') : '') + rest + t(' min', ' நிமிடம்')
  return t(time + ' paid', time + ' ஊதியம்')
}

export function rate(s: Shift, t: Lang) {
  return s.basis === 'hourly' ? money(s.amount) + t('/hour', '/மணி') : t('Fixed pay', 'நிலையான ஊதியம்')
}

export function method(s: Shift, t: Lang) {
  return s.method === 'UPI' ? 'UPI' : t('Cash', 'ரொக்கம்')
}

export function settlement(s: Shift, t: Lang) {
  return method(s, t) + ' · ' + (s.due === 'End of shift' ? t('End of shift', 'வேலை முடிவில்') : s.due)
}

export function unavailable(s: Shift, t: Lang) {
  switch (s.status) {
    case 'OPEN': return ''
    case 'EXPIRED': return t('Expired', 'காலாவதியானது')
    case 'BOOKED': return t('Filled', 'நிரப்பப்பட்டது')
    case 'COMPLETED': return t('Completed', 'முடிந்தது')
    default: return t('Closed', 'மூடப்பட்டது')
  }
}

export function SaveButton({ shift, save, busy }: { shift: Shift; save: (s: Shift) => void; busy: boolean }) {
  const { t } = useApp()
  const title = shift.saved ? t('Unsave', 'சேமிப்பை நீக்கு') : t('Save', 'சேமி')
  return <button type="button" className={'icon-btn w-bookmark' + (shift.saved ? ' is-saved' : '')}
    aria-label={title + ' · ' + shift.role} aria-pressed={!!shift.saved} title={title}
    onClick={() => save(shift)} disabled={busy}>
    <Bookmark size={21} fill={shift.saved ? 'currentColor' : 'none'} />
  </button>
}

export function Retry({ retry }: { retry: () => void }) {
  const { t } = useApp()
  return <div role="alert" className="w-retry">
    {t('Couldn’t load this information. Check your connection.', 'தகவல் கிடைக்கவில்லை. இணைய இணைப்பைச் சரிபார்க்கவும்.')}
    <button type="button" className="btn" onClick={retry}>{t('Try again', 'மீண்டும் முயல்க')}</button>
  </div>
}
