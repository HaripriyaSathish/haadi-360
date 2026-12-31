import { useEffect, useId, useRef, useState } from 'react'
import { FileUp, X } from 'lucide-react'
import { useSite } from '../lib/site.js'
import { validateAll } from '../lib/validate.js'
import { A } from './ui.jsx'

/** Characters a field never accepts: they are left out while typing or pasting, and the field's message is shown. */
const BLOCK = {
  name: [(v) => v.replace(/[^\p{L}\p{M} ]/gu, ''), 'name_letters'],
  // a pasted "Name <a@b.com>" keeps only the address; one @ is allowed
  email: [(v) => (v.match(/<([^<>\s]+@[^<>\s]+)>/)?.[1] || v).replace(/[^\w.%+'@-]/g, '').replace(/(@.*)@/g, '$1'), 'email_wrong'],
  mobile: [(v) => v.replace(/[^\d+() -]/g, '').replace(/(?!^)\+/g, ''), 'mobile_wrong'],
  location: [(v) => v.replace(/[^\p{L}\p{M} ,.'-]/gu, ''), 'location_wrong'],
  experience: [(v) => v.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1'), 'experience_wrong'],
}

export function useForm(rules, start, send) {
  const [values, setValues] = useState(start)
  const [errors, setErrors] = useState({})
  const [touched, setTouched] = useState({})
  const [status, setStatus] = useState('idle')
  const [message, setMessage] = useState('')
  const form = useRef(null)
  const { forms: say } = useSite()
  const check = (k, v) => setErrors((e) => ({ ...e, [k]: validateAll({ [k]: rules[k] }, { [k]: v })[k] || '' }))
  const set = (k, v) => { setMessage(''); setValues((x) => ({ ...x, [k]: v })); if (touched[k] && rules[k]) check(k, v) }
  const type = (k, input) => {
    const [block, text] = BLOCK[k] || []
    const v = input.value
    const kept = block ? block(v) : v
    set(k, kept)
    if (kept === v) { if (block && !touched[k]) setErrors((e) => ({ ...e, [k]: '' })); return }
    const at = block(v.slice(0, input.selectionStart)).length
    setErrors((e) => ({ ...e, [k]: say[text] }))
    requestAnimationFrame(() => input.setSelectionRange(at, at)) // keeps the cursor in place
  }
  const blur = (k) => { setTouched((t) => ({ ...t, [k]: true })); if (rules[k]) check(k, values[k]) }
  const fail = (errs) => { setErrors(errs); setTouched(Object.fromEntries(Object.keys(rules).map((k) => [k, true]))); requestAnimationFrame(() => form.current?.querySelector('[aria-invalid=true]')?.focus()) }
  async function submit(e) {
    e.preventDefault()
    if (status === 'sending') return
    setMessage('')
    const errs = validateAll(rules, values)
    if (Object.keys(errs).length) { setMessage(say.check); return fail(errs) }
    setStatus('sending')
    try {
      const r = await send(values)
      const data = await r.json().catch(() => ({}))
      if (r.ok) { setValues(start); setErrors({}); setTouched({}); setStatus('done'); return }
      setMessage((r.status < 500 && data.message) || say.failed)
      if (data.errors) fail(data.errors)
    } catch { setMessage(say.offline) }
    setStatus('idle')
  }
  return { values, errors, status, message, set, type, blur, check, submit, form, again: () => setStatus('idle') }
}

export function Field({ f, name, label, required, as = "input", options, wide, placeholderOption, ...rest }) {
  const id = `${useId()}-${name}`
  const error = f.errors[name]
  const p = { id, name, value: f.values[name], onChange: (e) => f.type(name, e.target), onBlur: (e) => e.relatedTarget?.type === 'submit' || f.blur(name), 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-e` : undefined, 'aria-required': required || undefined, ...rest }
  return (
    <div className={`field ${wide ? 'wide' : ''}`}>
      <label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      {as === 'select' ? <select {...p}><option value="" hidden={required}>{placeholderOption}</option>{options.map((o) => <option key={o}>{o}</option>)}</select> : as === 'textarea' ? <textarea rows={4} {...p} /> : <input {...p} />}
      {error && <p className="error" id={`${id}-e`}>{error}</p>}
    </div>
  )
}
export function FileField({ f, name, label, placeholder }) {
  const { forms: say } = useSite()
  const id = `${useId()}-${name}`
  const [over, setOver] = useState(false)
  const file = f.values[name]
  const error = f.errors[name]
  const pick = (x) => { f.set(name, x || null); f.check(name, x || null) }
  return (
    <div className="field wide">
      <span className="label" id={`${id}-l`}>{label}</span>
      <div className={`drop ${over ? 'over' : ''} ${error ? 'bad' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]) }}>
        <input id={id} type="file" accept=".pdf,.doc,.docx" aria-labelledby={`${id}-l ${id}-t`} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} onChange={(e) => { pick(e.target.files[0]); e.target.value = '' }} />
        <FileUp aria-hidden="true" /><span id={`${id}-t`}>{file ? file.name : placeholder}</span>
      </div>
      {file && <button type="button" className="textbtn" onClick={() => pick(null)}>{say.remove_file}</button>}
      {error && <p className="error" id={`${id}-e`}>{error}</p>}
    </div>
  )
}
/** Hidden from people; bots that fill it in are ignored by the server. */
export const Trap = ({ f }) => <div className="trap" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" value={f.values.website} onChange={(e) => f.set('website', e.target.value)} /></label></div>
export function Consent() {
  const { forms: say } = useSite()
  return <p className="consent">{say.consent_text} <A href={say.consent_url}>{say.consent_label}</A>.</p>
}
/** The thank-you popup from the design, shown over the page after a form is sent. */
export function Thanks({ text, close }) {
  const dialog = useRef(null)
  const { forms: say } = useSite()
  useEffect(() => { dialog.current.showModal(); dialog.current.querySelector('.btn').focus() }, [])
  const shut = () => dialog.current.close()
  return (
    <dialog ref={dialog} className="modal thanks" aria-labelledby="thanks-text" onClose={close} onClick={(e) => e.target === dialog.current && shut()}>
      <div>
        <button type="button" className="close" onClick={shut}><X aria-hidden="true" /><span className="sr">{say.close}</span></button>
        <svg viewBox="0 0 78 78" width="78" height="78" aria-hidden="true">
          <circle cx="39" cy="39" r="38" fill="none" stroke="var(--gold)" strokeWidth="1.500" />
          <path className="points" fill="var(--gold)" d="M39 7 44 34 71 39 44 44 39 71 34 44 7 39 34 34Z" />
          <circle cx="39" cy="39" r="14" fill="#fff" stroke="#e9d9a6" />
          <path className="tick" pathLength="1" fill="none" stroke="var(--green)" strokeWidth="3" d="m32 39.500 5 5 9.500-10.500" />
        </svg>
        <p id="thanks-text" role="status">{text}</p>
        <button type="button" className="btn" onClick={shut}>{say.done}</button>
      </div>
    </dialog>
  )
}
