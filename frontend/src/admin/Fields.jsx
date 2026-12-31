import { createContext, useContext, useId, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, FileText, ImageOff, Plus, Trash2 } from 'lucide-react'
import { ContentIcon, contentIcons } from '../lib/icons.jsx'
import { MediaPicker } from './Media.jsx'
import { CloseButton, Dialog, Input, Switch, usePopup } from './ui.jsx'

/** { errors, touch(path) } for the form being edited */
export const FormContext = createContext(null)
const ICON_NAMES = { graduation: 'Graduation cap', handshake: 'Handshake', trending: 'Growth', users: 'People', star: 'Star', award: 'Award', presentation: 'Presentation', engineer: 'Engineer', institution: 'Institution', location: 'Location', mail: 'Email', phone: 'Phone', globe: 'Globe', briefcase: 'Briefcase', target: 'Target', heart: 'Heart', shield: 'Shield', clock: 'Clock', book: 'Book', lightbulb: 'Idea' }

export const Fields = ({ fields, value, onChange, path = '' }) => fields.map((f) => <Field key={f.key} f={f} at={path + f.key} value={value[f.key]} onChange={(v) => onChange({ ...value, [f.key]: v })} />)

function Field({ f, at, value, onChange }) {
  const { errors, touch } = useContext(FormContext)
  const error = errors[at]
  const common = { label: f.label, required: f.required, help: f.help, error, onBlur: () => touch(at) }
  if (f.type === 'bool') return <div className="f"><Switch checked={!!value} onChange={onChange} label={f.label} /></div>
  if (f.type === 'image') return <ImageField f={f} value={value} onChange={onChange} error={error} />
  if (f.type === 'pdf') return <PdfField f={f} value={value} onChange={onChange} error={error} />
  if (f.type === 'icon') return <IconField f={f} value={value} onChange={onChange} error={error} />
  if (f.type === 'list' || f.type === 'strings') return <Rows f={f} at={at} value={value || []} onChange={onChange} error={error} />
  const set = (e) => onChange(e.target.value)
  if (f.type === 'select') return <Input {...common} as="select" value={value ?? ''} onChange={set}><option value="">Choose…</option>{f.options.map((o) => <option key={o}>{o}</option>)}</Input>
  if (f.type === 'textarea') return <Input {...common} as="textarea" className="full" rows={Math.min(12, Math.max(3, Math.ceil((value || '').length / 90) + (value || '').split('\n').length))} value={value ?? ''} onChange={set} />
  if (f.type === 'url') return <Input {...common} help={f.help || 'A page like /contact, or a full address starting with https://'} list="site-links" value={value ?? ''} onChange={set} />
  return <Input {...common} type={f.type === 'date' ? 'date' : f.type === 'phone' ? 'tel' : 'text'} value={value ?? ''} onChange={set} />
}

function ImageField({ f, value, onChange, error }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="f" role="group" aria-label={f.label}>
      <span className="f-label">{f.label}{f.required && <span aria-hidden="true"> *</span>}</span>
      <div className="image-field">{value ? <img src={value} alt="" /> : <span className="no-image"><ImageOff aria-hidden="true" /></span>}<button type="button" className="abtn ghost" aria-invalid={!!error} onClick={() => setOpen(true)}>{value ? 'Change image' : 'Choose image'}</button></div>
      {error && <p className="f-error">{error}</p>}
      {open && <MediaPicker value={value} onPick={(u) => { onChange(u); setOpen(false) }} onClose={() => setOpen(false)} />}
    </div>
  )
}
function PdfField({ f, value, onChange, error }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="f full" role="group" aria-label={f.label}>
      <span className="f-label">{f.label}</span>
      {f.help && <p className="f-help">{f.help}</p>}
      <div className="pdf-field">{value && <a href={value} target="_blank" rel="noopener noreferrer"><FileText size={20} aria-hidden="true" />{value.split('/').pop()}</a>}<button type="button" className="abtn ghost" aria-invalid={!!error} onClick={() => setOpen(true)}>{value ? 'Change PDF' : 'Choose PDF'}</button>{value && <button type="button" className="abtn ghost" onClick={() => onChange('')}>Remove PDF</button>}</div>
      {error && <p className="f-error">{error}</p>}
      {open && <MediaPicker pdf value={value} onPick={(u) => { onChange(u); setOpen(false) }} onClose={() => setOpen(false)} />}
    </div>
  )
}
function IconField({ f, value, onChange, error }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="f" role="group" aria-label={f.label}>
      <span className="f-label">{f.label}{f.required && <span aria-hidden="true"> *</span>}</span>
      <div className="icon-field"><span className="icon-now">{value && <ContentIcon name={value} />}</span><button type="button" className="abtn ghost" aria-invalid={!!error} onClick={() => setOpen(true)}>{value ? 'Change icon' : 'Choose icon'}</button></div>
      {error && <p className="f-error">{error}</p>}
      {open && (
        <Dialog label="Choose an icon" onClose={() => setOpen(false)}>
          <CloseButton onClick={() => setOpen(false)} /><h2>Choose an icon</h2>
          <ul className="icon-grid">{Object.keys(contentIcons).map((k) => <li key={k}><button type="button" aria-pressed={k === value} onClick={() => { onChange(k); setOpen(false) }}><ContentIcon name={k} size={28} /><span>{ICON_NAMES[k]}</span></button></li>)}</ul>
        </Dialog>
      )}
    </div>
  )
}

const blank = (fields) => Object.fromEntries(fields.map((f) => [f.key, f.type === 'bool' ? false : f.type === 'list' || f.type === 'strings' ? [] : '']))
let uid = 0
function Rows({ f, at, value, onChange, error }) {
  const popup = usePopup()
  const { errors, touch } = useContext(FormContext)
  const ids = useRef(null)
  ids.current ??= value.map(() => ++uid)
  const [open, setOpen] = useState({})
  const headId = useId()
  const strings = f.type === 'strings'
  const name = f.itemLabel || 'Item'
  const change = (i, v) => onChange(value.map((x, j) => (j === i ? v : x)))
  const move = (i, by) => {
    const swap = (list) => { const c = [...list]; [c[i], c[i + by]] = [c[i + by], c[i]]; return c }
    ids.current = swap(ids.current)
    onChange(swap(value))
  }
  const add = () => {
    const id = ++uid
    ids.current = [...ids.current, id]
    setOpen({ ...open, [id]: true })
    onChange([...value, strings ? '' : blank(f.fields)])
  }
  const remove = async (i) => {
    const title = strings ? value[i] : summary(f.fields, value[i])
    if ((strings ? title : JSON.stringify(value[i]) !== JSON.stringify(blank(f.fields))) && !(await popup.confirm({ title: `Remove this ${name.toLowerCase()}?`, text: `${title ? `"${title}" ` : 'It '}will disappear from the website after you save.`, action: 'Remove', danger: true }))) return
    ids.current = ids.current.filter((_, j) => j !== i)
    onChange(value.filter((_, j) => j !== i))
  }
  const tools = (i) => (
    <div className="row-tools">
      <button type="button" className="icon-btn" disabled={!i} aria-label={`Move ${name} ${i + 1} up`} onClick={() => move(i, -1)}><ArrowUp size={18} aria-hidden="true" /></button>
      <button type="button" className="icon-btn" disabled={i === value.length - 1} aria-label={`Move ${name} ${i + 1} down`} onClick={() => move(i, 1)}><ArrowDown size={18} aria-hidden="true" /></button>
      <button type="button" className="icon-btn red" aria-label={`Remove ${name} ${i + 1}`} onClick={() => remove(i)}><Trash2 size={18} aria-hidden="true" /></button>
    </div>
  )
  return (
    <div className="f full rows" role="group" aria-labelledby={headId}>
      <span className="f-label" id={headId}>{f.label}</span>
      {f.help && <p className="f-help">{f.help}</p>}
      {value.map((row, i) => {
        const id = ids.current[i]
        const e = errors[`${at}.${i}`]
        if (strings) return <div className="row line" key={id}><div className="grow"><input aria-label={`${name} ${i + 1}`} aria-invalid={!!e} value={row} onChange={(x) => change(i, x.target.value)} onBlur={() => touch(`${at}.${i}`)} />{e && <p className="f-error">{e}</p>}</div>{tools(i)}</div>
        const bad = Object.keys(errors).some((k) => errors[k] && k.startsWith(`${at}.${i}.`))
        const isOpen = bad || !!open[id]
        const thumb = f.fields.find((x) => x.type === 'image')
        return (
          <div className={`row box ${bad ? 'bad' : ''}`} key={id}>
            <div className="row-head">
              <button type="button" className="row-title" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [id]: !isOpen }))}><ChevronDown size={20} className={isOpen ? 'flip' : ''} aria-hidden="true" />{thumb && row[thumb.key] && <img src={row[thumb.key]} alt="" />}<span><b>{name} {i + 1}</b> {summary(f.fields, row)}</span></button>
              {tools(i)}
            </div>
            {isOpen && <div className="grid"><Fields fields={f.fields} value={row} onChange={(v) => change(i, v)} path={`${at}.${i}.`} /></div>}
          </div>
        )
      })}
      {error && <p className="f-error">{error}</p>}
      {value.length < (f.maxItems || 30) ? <button type="button" className="abtn ghost add" onClick={add}><Plus size={18} aria-hidden="true" />Add {name.toLowerCase()}</button> : <p className="f-help">You have reached the maximum of {f.maxItems || 30}.</p>}
    </div>
  )
}
function summary(fields, row) {
  const f = fields.find((x) => ['text', 'select', 'textarea'].includes(x.type) && row[x.key])
  const s = f ? row[f.key].replace(/\s+/g, ' ') : ''
  return s.length > 60 ? `${s.slice(0, 57)}…` : s
}
