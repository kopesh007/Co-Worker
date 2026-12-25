import { areas, categories, day, type Point, type Profile, type Search } from '../../shared/model'

export const radii = [1, 3, 5, 10, 20]
export const maxRadius = 100
export type Origin = { point: Point; key: string }
export type Filters = Search & { area: string; gps: boolean }

export function nextDay(date: string) {
  return day(new Date(Date.parse(date + 'T00:00:00Z') + 86_400_000))
}

function validTime(value: string | null) {
  return value && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined
}

// Coordinates only live in memory. After a reload, fall back to the named area
// until the worker explicitly grants a fresh location.
export function readFilters(params: URLSearchParams, profile: Profile, today: string, location?: Origin): Filters {
  const area = areas.find(a => a.name === params.get('area'))
  const gps = !!location && params.get('origin') === location.key
  const rawDate = params.get('date') ?? ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && rawDate >= today &&
    !isNaN(Date.parse(rawDate)) && day(rawDate + 'T00:00:00Z') === rawDate ? rawDate : today
  const from = validTime(params.get('from'))
  const to = validTime(params.get('to'))
  const category = categories.find(c => c === params.get('category'))
  const basis = params.get('basis')
  const minimum = Math.round(Number(params.get('minimum')) * 100)
  const radius = Number(params.get('radius'))
  return {
    area: area?.name ?? profile.area, gps,
    point: gps ? location.point : (area?.point ?? profile.point),
    radius: radius >= 0.1 && radius <= maxRadius ? radius : profile.radius ?? 5,
    date, from, to: from && to && from >= to ? undefined : to,
    category, basis: basis === 'hourly' || basis === 'fixed' ? basis : undefined,
    minimum: Number.isSafeInteger(minimum) && minimum > 0 && minimum <= 2400000000 ? minimum : undefined,
  }
}

export function filterParams(filters: Filters, location?: Origin) {
  const { area, date, radius, category, basis, from, to, minimum, gps } = filters
  const params = new URLSearchParams({ area, date, radius: String(radius) })
  if (category) params.set('category', category)
  if (basis) params.set('basis', basis)
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  if (minimum) params.set('minimum', String(minimum / 100))
  if (gps && location) params.set('origin', location.key)
  return params
}

export function searchBody(filters: Filters): Search {
  const { date, point, radius, category, basis, from, to, minimum } = filters
  return { date, point, radius, category, basis, from, to, minimum }
}

export function minutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

export function aboutKm(metres: number) {
  return metres < 100 ? '< 0.1' : '≈ ' + Math.round(metres / 100) / 10
}
