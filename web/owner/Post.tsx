import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, CircleAlert, Plus, UserRound } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { type Profile, type Shift, type ShiftInput, shiftSchema } from '../../shared/model'
import { api, ApiError, money, type Translate, useApp } from '../core'
import { motionTokens } from '../lib/motion-tokens'
import { checkStep, draftFrom, preview } from './draft'
import { Pay, Preview, Review, Time, Work } from './FormSteps'

function problemText(error: Error, t: Translate) {
  const code = error instanceof ApiError ? error.code : 'UNKNOWN'
  switch (code) {
    case 'SHIFT_TAKEN': return t('A worker requested this shift. Its terms are locked.',
      'பணியாளர் ஏற்கெனவே உறுதி செய்ததால் விவரங்களை மாற்ற முடியாது.')
    case 'SHIFT_EXPIRED': return t('The start time has passed. Choose a future time or post a new shift.',
      'தொடக்க நேரம் கடந்துவிட்டது. புதிய நேரத்தைத் தேர்ந்தெடுக்கவும் அல்லது புதிய வேலையைப் பதிவிடவும்.')
    case 'TERMS_CHANGED': return t('This shift changed in another window. Reopen the latest version from Today.',
      'வேறு சாளரத்தில் இந்த வேலை மாற்றப்பட்டது. இன்றைய பகுதியிலிருந்து மீண்டும் திறக்கவும்.')
    case 'PRIVATE_TEXT': return t('Keep phone numbers, links and precise addresses out of public fields. Put private instructions in the instructions field.',
      'பொது விவரங்களில் தொலைபேசி எண், இணைப்பு, முழு முகவரி தவிர்க்கவும். தனிப்பட்ட விவரங்களை வழிமுறைகளில் மட்டும் எழுதவும்.')
    case 'NETWORK': return t('We couldn’t check whether this was saved. Reconnect and retry here, or check Today.',
      'சேமிக்கப்பட்டதா என்று தெரியவில்லை. மீண்டும் இணைந்து இங்கே முயலவும் அல்லது இன்றைய பட்டியலைப் பார்க்கவும்.')
    default: return t('Couldn’t save the shift. Check your details and try again.',
      'சேமிக்க முடியவில்லை. விவரங்களைச் சரிபார்த்து மீண்டும் முயல்க.')
  }
}

function Editor({ profile, source, edit }: { profile: Profile, source?: Shift, edit: boolean }) {
  const { t, now, toast } = useApp()
  const navigate = useNavigate()
  const query = useQueryClient()
  const reduce = useReducedMotion() !== false
  // Freeze the original version alongside the draft, even if the query receives live updates.
  const [version] = useState(source?.version)
  const [draft, setDraft] = useState(() => draftFrom(profile, now, source, edit))
  const [rupees, setRupees] = useState(draft.amount ? String(draft.amount / 100) : '')
  const [verified, setVerified] = useState(false)
  const [step, setStep] = useState(0)
  const [furthest, setFurthest] = useState(0)
  const [problem, setProblem] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const alert = useRef<HTMLDivElement>(null)
  const intendedPost = useRef<{ input: string, key: string } | null>(null)
  const stages = [t('Work', 'வேலை'), t('Time', 'நேரம்'), t('Pay', 'ஊதியம்'), t('Review', 'சரிபார்ப்பு')]
  const titles = [t('Work & location', 'வேலையும் இடமும்'), t('Date & hours', 'தேதியும் நேரமும்'),
    t('Pay & settlement', 'ஊதியமும் வழங்கும் முறையும்'), t('Review your shift', 'வேலையைச் சரிபார்க்கவும்')]
  const final = step === 3
  const total = preview(draft)?.total
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: async (post: ShiftInput) => {
      if (edit && source) return api<Shift>('/shifts/' + source.id, 'PUT', { ...post, version })
      const input = JSON.stringify(post)
      if (intendedPost.current?.input !== input) intendedPost.current = { input, key: crypto.randomUUID() }
      return api<Shift>('/shifts', 'POST', post, intendedPost.current.key)
    },
    onSuccess: shift => {
      query.setQueryData<Shift[]>(['shifts'], list => list ? [shift, ...list.filter(s => s.id !== shift.id)] : undefined)
      query.setQueryData(['shift', shift.id], shift)
      void query.invalidateQueries({ queryKey: ['shifts'] })
      toast(edit ? t('Shift updated', 'வேலை புதுப்பிக்கப்பட்டது') : t('Shift published', 'வேலை பதிவிடப்பட்டது'))
      navigate('/owner', { replace: true })
    },
    onError: () => {
      void query.invalidateQueries({ queryKey: ['shifts'] })
      requestAnimationFrame(() => alert.current?.focus())
    }
  })
  const error = problem || (mutation.error && problemText(mutation.error, t))
  const busy = mutation.isPending
  function update(fields: Partial<ShiftInput>) {
    setDraft(previous => ({ ...previous, ...fields }))
    if ('area' in fields || 'point' in fields || 'address' in fields) setVerified(false)
    if (problem) setProblem('')
    if (mutation.error) mutation.reset()
  }
  function changeStep(next: number) {
    if (busy) return
    if (next > step) {
      for (let i = step; i < next; i++) {
        const why = checkStep(i, draft, now, verified, t)
        if (why) {
          setStep(i)
          setProblem(why)
          requestAnimationFrame(() => alert.current?.focus())
          return
        }
      }
    }
    setStep(next)
    setFurthest(Math.max(furthest, next))
    setProblem('')
    mutation.reset()
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true })
      window.scrollTo({ top: 0, behavior: 'instant' })
    })
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!final) return changeStep(step + 1)
    const why = checkStep(step, draft, now, verified, t)
    if (why) {
      setProblem(why)
      requestAnimationFrame(() => alert.current?.focus())
      return
    }
    setProblem('')
    mutation.mutate(shiftSchema.parse(draft))
  }
  const fields = { draft, profile, update }
  return <div className="own">
    <header className="own-header">
      <h1>{edit ? t('Edit shift', 'வேலையைத் திருத்துக') : source
        ? t('Post similar', 'இதேபோல் பதிவிடுக') : t('Post shift', 'வேலை பதிவிடுக')}</h1>
      <div className="own-row strong"><UserRound size={18} />{t('1 opening', '1 காலியிடம்')}
        {total ? <span className="own-status blue">{money(total)} {t('total', 'மொத்தம்')}</span> : null}
      </div>
    </header>
    <div className="own-grid">
      <aside className={'own-aside own-paper' + (final ? ' review' : '')}>
        <Preview draft={draft} profile={profile} />
      </aside>
      <form className="own-card own-stack own-form" onSubmit={submit}>
        <ol className="own-progress">
          {stages.map((label, i) => <li key={i}>
            <button type="button" aria-current={step === i ? 'step' : undefined}
              className={step === i ? 'is-now' : i <= furthest ? 'is-done' : ''}
              disabled={i > furthest || busy} onClick={() => changeStep(i)}>
              <span>{i < step ? <Check size={16} /> : i + 1}</span>{label}
            </button>
          </li>)}
        </ol>
        <fieldset className="own-stack" disabled={busy}>
          <motion.div key={step} className="own-stack"
            initial={reduce ? false : { opacity: 0, y: motionTokens.travel }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: motionTokens.panel / 1000, ease: 'easeOut' }}>
            <h2 ref={heading} tabIndex={-1}>{titles[step]}</h2>
            {step === 0 && <Work {...fields} />}
            {step === 1 && <Time {...fields} />}
            {step === 2 && <Pay {...fields} rupees={rupees} setRupees={setRupees} />}
            {final && <Review draft={draft} verified={verified} setVerified={setVerified} />}
          </motion.div>
        </fieldset>
        {error && <div className="own-stack sm" tabIndex={-1} ref={alert}>
          <p role="alert" className="own-problem"><CircleAlert size={18} />{error}</p>
          {mutation.isError && <Link className="own-link" to="/owner">{t('Check Today', 'இன்றைய பட்டியலைப் பார்க்க')}</Link>}
        </div>}
        <div className="own-footer own-row between">
          {step > 0 ? <button type="button" className="own-link" disabled={busy} onClick={() => changeStep(step - 1)}>
            <ArrowLeft size={17} />{t('Back', 'பின்')}
          </button> : <Link className="own-link" to="/owner">{t('Cancel', 'ரத்து செய்க')}</Link>}
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? t('Saving…', 'சேமிக்கிறது…') : final ?
              (edit ? t('Save changes', 'மாற்றங்களைச் சேமிக்க') : t('Publish shift', 'வேலை பதிவிடுக'))
              : t('Continue', 'தொடர்க')}
            {final ? <Check size={18} /> : <ArrowRight size={18} />}
          </button>
        </div>
      </form>
    </div>
  </div>
}

export default function Post() {
  const { user, t } = useApp()
  const [params] = useSearchParams()
  const edit = params.has('edit')
  const id = params.get('edit') || params.get('similar')
  const source = useQuery({
    queryKey: ['shift', id],
    queryFn: () => api<Shift>('/shifts/' + encodeURIComponent(id!)),
    enabled: !!id
  })
  if (!user.profile?.shopName || !user.profile.address) return <section className="own own-empty own-card">
    <h2>{t('Add your shop first', 'முதலில் உங்கள் கடையைச் சேர்க்கவும்')}</h2>
    <p>{t('Save the shop address and usual hours to reuse them on each shift.',
      'ஒவ்வொரு வேலைக்கும் பயன்படுத்த கடை முகவரியையும் வழக்கமான நேரத்தையும் சேமிக்கவும்.')}</p>
    <Link className="btn primary" to="/owner/profile"><Plus size={18} />{t('Add shop', 'கடையைச் சேர்க்க')}</Link>
  </section>
  if (id && !source.data) return <div className="own own-stack">
    {source.isError ? <>
      <p className="own-problem" role="alert">{t('Couldn’t open this shift.', 'இந்த வேலையைத் திறக்க முடியவில்லை.')}</p>
      <button className="btn" onClick={() => void source.refetch()}>{t('Try again', 'மீண்டும் முயல்க')}</button>
    </> : <p role="status">{t('Loading shift…', 'வேலை ஏற்றப்படுகிறது…')}</p>}
  </div>
  if (edit && source.data?.status !== 'OPEN') return <div className="own own-empty own-card">
    <h2>{t('This shift is no longer open.', 'இந்த வேலை இனி காலியாக இல்லை.')}</h2>
    <Link className="btn" to="/owner">{t('Back to Today', 'இன்றைய பட்டியல்')}</Link>
  </div>
  return <Editor key={String(edit) + id} profile={user.profile} source={source.data} edit={edit} />
}
