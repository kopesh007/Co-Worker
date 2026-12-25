import { calculate, day, iso, shiftSchema, type Profile, type Shift, type ShiftInput } from '../../shared/model'
import { addDays, type Translate } from '../core'

export const defaultDue = 'End of shift'

/** Use the server clock and the first future quarter hour in the shop's time zone. */
export function suggestedStart(now: string) {
  const quarter = 15 * 60_000
  const next = new Date((Math.floor(Date.parse(now) / quarter) + 1) * quarter)
  if (day(next) !== day(now)) return ''
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).format(next)
}

export function draftFrom(profile: Profile, now: string, source?: Shift, editing = false): ShiftInput {
  const today = day(now)
  const start = source?.start || profile.opens || ''
  const end = source?.end || profile.closes || ''
  const past = start && Date.parse(iso(today, start)) <= Date.parse(now)
  const suggestion = suggestedStart(now)
  const canShorten = !source && suggestion && end && suggestion < end
  const candidate = past && !canShorten ? addDays(today, 1) : today
  const date = editing && source ? source.date
    : source?.date === candidate ? addDays(candidate, 1) : candidate
  return {
    role: source?.role || '', duties: source?.duties || '',
    category: source?.category || profile.category || 'Other',
    area: source?.area || profile.area,
    address: source?.address || profile.address || '',
    point: source?.point || profile.point,
    skills: source?.skills || '', languages: source?.languages || '',
    instructions: source?.instructions || '',
    date, start, end,
    basis: source?.basis || 'hourly', amount: source?.amount || 0,
    method: source?.method || 'UPI', due: source?.due || defaultDue
  }
}

export function preview(draft: ShiftInput) {
  if (!draft.date || !draft.start || !draft.end || draft.end <= draft.start) return null
  const { total, minutes } = calculate(draft)
  return { total, minutes }
}

export function amountInPaise(rupees: string) {
  if (!/^\d+(?:\.\d{0,2})?$/.test(rupees)) return 0
  const [whole, fraction = ''] = rupees.split('.')
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(amount) ? amount : 0
}

export function checkTime(draft: ShiftInput, now: string, t: Translate) {
  if (!draft.date || !draft.start || !draft.end) return t('Set the date and both times.', 'தேதி மற்றும் இரு நேரங்களையும் தேர்ந்தெடுக்கவும்.')
  if (!shiftSchema.shape.date.safeParse(draft.date).success)
    return t('Choose a valid date.', 'சரியான தேதியைத் தேர்ந்தெடுக்கவும்.')
  if (draft.end <= draft.start) return t('Choose an end time later on the same day.', 'அதே நாளில் தொடக்க நேரத்திற்குப் பிறகான முடிவு நேரத்தைத் தேர்ந்தெடுக்கவும்.')
  if (draft.date < day(now) || Date.parse(iso(draft.date, draft.start)) <= Date.parse(now))
    return t('Choose a future start time.', 'இனிமேல் தொடங்கும் நேரத்தைத் தேர்ந்தெடுக்கவும்.')
  return ''
}

export function checkStep(step: number, draft: ShiftInput, now: string, verified: boolean, t: Translate) {
  const result = shiftSchema.safeParse(draft)
  const invalid = new Set(result.success ? [] : result.error.issues.map(issue => issue.path[0]))
  if (step === 0) {
    if (invalid.has('role')) return t('Enter a short role title.', 'சுருக்கமான வேலைப் பெயரை உள்ளிடவும்.')
    if (invalid.has('duties')) return t('Add a short description of the duties.', 'வேலைப் பொறுப்புகளைச் சுருக்கமாகக் குறிப்பிடவும்.')
    if (invalid.has('area') || invalid.has('point') || invalid.has('address'))
      return t('Check the work area, location and full address.', 'வேலைப் பகுதி, இடம் மற்றும் முழு முகவரியைச் சரிபார்க்கவும்.')
    if (invalid.has('skills') || invalid.has('languages') || invalid.has('instructions'))
      return t('Shorten your optional details.', 'விருப்ப விவரங்களைச் சுருக்கவும்.')
  }
  if (step === 1) {
    const problem = checkTime(draft, now, t)
    if (problem) return problem
    if (invalid.has('date') || invalid.has('start') || invalid.has('end')) return t('Check the date and duration.', 'தேதியையும் நேர அளவையும் சரிபார்க்கவும்.')
  }
  if (step === 2) {
    if (draft.amount > 100_000_000) return t('The largest amount is ₹10,00,000.', 'அதிகபட்சத் தொகை ₹10,00,000.')
    if (!draft.amount || invalid.has('amount') || !preview(draft)?.total)
      return t('Enter a valid positive amount with up to two decimals.', 'இரண்டு தசமங்கள் வரை உள்ள சரியான நேர்மறைத் தொகையை உள்ளிடவும்.')
    if (invalid.has('due')) return t('Specify when payment is due.', 'பணம் கொடுக்கும் நேரத்தைக் குறிப்பிடவும்.')
  }
  if (step === 3) {
    const problem = checkTime(draft, now, t)
    if (problem) return problem
    if (!result.success) return t('Check the shift details before publishing.', 'பதிவிடுவதற்கு முன் வேலை விவரங்களைச் சரிபார்க்கவும்.')
    if (!verified) return t('Confirm the work area to continue.', 'தொடர வேலைப் பகுதியை உறுதி செய்யவும்.')
  }
  return ''
}
