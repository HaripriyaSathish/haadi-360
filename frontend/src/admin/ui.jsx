import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { CircleAlert, CircleCheck, CircleHelp, Eye, EyeOff, X } from 'lucide-react'

export function Dialog({ children, onClose, className = '', label }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return <dialog ref={ref} className={`dialog ${className}`} aria-label={label} onCancel={(e) => { e.preventDefault(); e.stopPropagation(); onClose() }}>{children}</dialog>
}
export const CloseButton = ({ onClick }) => <button type="button" className="icon-btn close" aria-label="Close" onClick={onClick}><X size={20} aria-hidden="true" /></button>

/* ---------- the centred popup shown after every change ---------- */
const PopupContext = createContext(null)
export const usePopup = () => useContext(PopupContext)
const LOOK = { success: CircleCheck, error: CircleAlert, confirm: CircleHelp }
export function PopupProvider({ children }) {
  const [p, setP] = useState(null)
  const open = useCallback((kind, o) => new Promise((resolve) => setP({ id: Math.random(), kind, resolve, ...o })), [])
  const [popup] = useState(() => ({
    success: (title, text) => open('success', { title, text }),
    error: (title, text) => open('error', { title, text }),
    confirm: (o) => open('confirm', o),
  }))
  const answer = (v) => { setP(null); p.resolve(v) }
  const Icon = p && LOOK[p.kind]
  return (
    <PopupContext.Provider value={popup}>
      {children}
      {p && (
        <Dialog key={p.id} className={`popup ${p.kind}`} label={p.title} onClose={() => answer(false)}>
          <span className="popup-icon"><Icon size={34} aria-hidden="true" /></span>
          <h2>{p.title}</h2>
          {p.text && <p>{p.text}</p>}
          <div className="popup-actions">
            {p.kind === 'confirm' && <button type="button" className="abtn ghost" onClick={() => answer(false)}>{p.cancel || 'Cancel'}</button>}
            <button type="button" autoFocus className={`abtn ${p.danger ? 'danger' : ''}`} onClick={() => answer(true)}>{p.action || 'OK'}</button>
          </div>
        </Dialog>
      )}
    </PopupContext.Provider>
  )
}

/** Asks before leaving a page that has unsaved changes. */
export function useUnsaved(dirty) {
  const popup = usePopup()
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (blocker.state === 'blocked') popup.confirm({ title: 'Leave without saving?', text: 'Your changes on this page have not been saved yet.', action: 'Leave without saving', cancel: 'Stay on this page', danger: true }).then((ok) => (ok ? blocker.proceed() : blocker.reset()))
  }, [blocker.state]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!dirty) return
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
}

/* ---------- small building blocks ---------- */
export function Input({ label, error, help, as: Tag = 'input', children, className = '', ...rest }) {
  const id = useId()
  const [show, setShow] = useState(false)
  const secret = rest.type === 'password'
  const Eyeball = show ? EyeOff : Eye
  const p = { id, 'aria-invalid': !!error, 'aria-describedby': [error && `${id}-e`, help && `${id}-h`].filter(Boolean).join(' ') || undefined, 'aria-required': rest.required || undefined, ...rest, required: undefined }
  if (secret && show) p.type = 'text'
  return (
    <div className={`f ${className}`}>
      <label htmlFor={id}>{label}{rest.required && <span aria-hidden="true"> *</span>}</label>
      <div className={secret ? 'secret' : undefined}>
        {children ? <Tag {...p}>{children}</Tag> : <Tag {...p} />}
        {secret && <button type="button" className="icon-btn" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}><Eyeball size={20} aria-hidden="true" /></button>}
      </div>
      {error && <p className="f-error" id={`${id}-e`}>{error}</p>}
      {help && <p className="f-help" id={`${id}-h`}>{help}</p>}
    </div>
  )
}
export const Switch = ({ checked, onChange, label, hint, disabled }) => (
  <label className="switch"><input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><i aria-hidden="true" /><span>{label}{hint && <span className="sr"> {hint}</span>}</span></label>
)
export const PageHead = ({ icon: Icon, title, text, children }) => (
  <div className="page-head"><div className="page-title">{Icon && <span className="page-icon"><Icon size={26} aria-hidden="true" /></span>}<div><h1>{title}</h1>{text && <p>{text}</p>}</div></div>{children && <div className="page-tools">{children}</div>}</div>
)
export const Loading = () => <p className="loading" role="status">Loading…</p>
export const Empty = ({ icon: Icon, children }) => <div className="empty"><Icon size={40} aria-hidden="true" /><p>{children}</p></div>

/** Simple forms: values, errors, saving. `send` receives the values. */
export function useSimpleForm(start, check, send) {
  const popup = usePopup()
  const [values, setValues] = useState(start)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const form = useRef(null)
  const run = (v, only) => { const e = check(v); setErrors((old) => (only ? { ...old, [only]: e[only] || '' } : e)); return e }
  const fail = () => requestAnimationFrame(() => form.current?.querySelector('[aria-invalid=true]')?.focus())
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    if (Object.values(run(values)).some(Boolean)) return fail()
    setBusy(true)
    try { await send(values) } catch (err) {
      setErrors(err.errors || {})
      if (Object.keys(err.errors || {}).length) fail()
      else if (err.status !== 401 || err.stay) await popup.error('Not saved', err.message)
    }
    setBusy(false)
  }
  const bind = (k) => ({ value: values[k], error: errors[k], name: k, onChange: (e) => { const v = { ...values, [k]: e.target.value }; setValues(v); if (errors[k]) run(v, k) }, onBlur: () => values[k] !== '' && run(values, k) })
  return { values, setValues, errors, setErrors, busy, submit, bind, form }
}
