import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Booking, Shift } from '../../shared/model'
import { api, ApiError } from '../core'

type Intent = { version: number; meeting?: string; key: string }
type Outcome =
  | { kind: 'idle' | 'saving' | 'checking' | 'invalid' | 'taken' | 'expired' }
  | { kind: 'busy'; bookingId: string; startAt: string; endAt: string }
  | { kind: 'changed'; locationChanged: boolean }
  | { kind: 'success'; booking: Booking }

// The request key and exact submitted payload stay together. A lost response
// triggers a read-only check before we expose the same operation for retry.
export function useAcceptance(shift: Shift) {
  const client = useQueryClient()
  const [state, setState] = useState<Outcome>({ kind: 'idle' })
  const pending = useRef(false)
  const intent = useRef<Intent | undefined>(undefined)
  const query = useQuery({
    queryKey: ['bookingRequest', shift.id, intent.current?.key],
    queryFn: async () => {
      const result = await api<{ booking: Booking | null }>('/requests/' + intent.current!.key)
      if (result.booking) void client.invalidateQueries({ queryKey: ['bookings'] })
      return result
    },
    enabled: state.kind === 'checking',
    retry: 1, refetchInterval: q => q.state.data?.booking ? false : 4000,
  })

  async function confirm(meeting?: string) {
    if (pending.current) return
    pending.current = true
    if (!intent.current || intent.current.meeting !== meeting || intent.current.version !== shift.version) {
      intent.current = { meeting, version: shift.version, key: crypto.randomUUID() }
    }
    const { key, ...data } = intent.current
    setState({ kind: 'saving' })
    try {
      const booking = await api<Booking>('/shifts/' + shift.id + '/accept', 'POST', data, key)
      setState({ kind: 'success', booking })
    } catch (error) {
      const code = error instanceof ApiError ? error.code : ''
      const info = error instanceof ApiError ? error.data : {}
      if (code === 'SHIFT_TAKEN') setState({ kind: 'taken' })
      else if (code === 'SHIFT_EXPIRED') setState({ kind: 'expired' })
      else if (code === 'TERMS_CHANGED') setState({ kind: 'changed', locationChanged: !!info.locationChanged })
      else if (code === 'WORKER_BUSY') {
        const { bookingId, startAt, endAt } = info
        setState({ kind: 'busy', bookingId, startAt, endAt })
      } else if (code === 'INVALID_INPUT' || code === 'PROFILE_REQUIRED' || code === 'IDEMPOTENCY_MISMATCH') setState({ kind: 'invalid' })
      else setState({ kind: 'checking' })
    } finally {
      pending.current = false
      void client.invalidateQueries()
    }
  }

  const result: Outcome = state.kind === 'checking' && query.data?.booking ?
    { kind: 'success', booking: query.data.booking } : state
  const canRetry = state.kind === 'checking' && query.data?.booking === null && !query.isFetching && !query.isError
  return { state: result, confirm, canRetry, query }
}
