import { useEffect, useRef, useState } from 'react'
import { ArrowRight, X } from 'lucide-react'
import { Spark, SymbolIcon } from '../lib/icons.jsx'
import { useSite } from '../lib/site.js'
import { makeRules } from '../lib/validate.js'
import { Button, Compass, Lines, Paragraphs, Reveal } from './ui.jsx'
import { Consent, Thanks, Field, FileField, Trap, useForm } from './forms.jsx'

const day = (d) => new Date(d + 'T00:00')
function Updates({ c }) {
  const [open, setOpen] = useState(null)
  const dialog = useRef(null)
  const { forms: say } = useSite()
  useEffect(() => { if (open) dialog.current.showModal() }, [open])
  return (
    <section id="updates" className="wrap updates">
      <h2>{c.title}</h2>
      {c.items.length === 0 && <p>{c.empty_text}</p>}
      <ul>{c.items.map((u, i) => (
        <li key={i}>
          <time dateTime={u.date}><b>{String(day(u.date).getDate()).padStart(2, '0')}</b>{day(u.date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</time>
          <div><h3>{u.title}{u.is_new && <span className="new">{c.new_label}</span>}</h3><p>{u.note}</p></div>
          {u.image ? <img className="poster" src={u.image} alt="" width="56" height="80" loading="lazy" /> : <span className={`poster ${i % 2 ? 'light' : ''}`} aria-hidden="true"><Spark size={12} /></span>}
          <button type="button" className="btn" onClick={() => setOpen(u)}>{c.view_label}<span className="sr"> {u.title}, {day(u.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</span><ArrowRight size={18} aria-hidden="true" /></button>
        </li>))}
      </ul>
      <dialog ref={dialog} className="modal" aria-labelledby="update-title" onClose={() => setOpen(null)} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
        {open && <div><button type="button" className="close" onClick={() => dialog.current.close()}><X aria-hidden="true" /><span className="sr">{say.close}</span></button>
          <p className="eyebrow">{day(open.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p><h2 id="update-title">{open.title}</h2>
          {open.image && <img src={open.image} alt="" />}<Paragraphs text={open.details || open.note} /><Button href={open.link} arrow>{open.link && c.more_label}</Button></div>}
      </dialog>
    </section>
  )
}
const makeSchema = (rules, c) => ({ name: rules.name, email: rules.email, mobile: rules.mobile, location: rules.location, area: rules.choice(c.area_error), qualification: rules.words(2, 120), experience: rules.experience, resume: rules.resume, message: rules.words(5, 2000) })
const START = { name: '', email: '', mobile: '', location: '', area: '', employment_type: '', qualification: '', experience: '', resume: null, message: '', website: '' }
function Interest({ c }) {
  const { forms: say } = useSite()
  const f = useForm(makeSchema(makeRules(say), c), START, (v) => { const d = new FormData(); Object.entries(v).forEach(([k, x]) => x && d.append(k, x)); return fetch('/api/application', { method: 'POST', body: d }) })
  return (
    <section id="interest" className="wrap interest">
      <div className="side"><Spark /><h2>{c.title}</h2><p>{c.text}</p><div className="side-foot"><p className="eyebrow">{c.brand}</p><p>{c.tagline}</p></div><Compass dark /></div>
      {f.status === 'done' && <Thanks text={c.success_message} close={f.again} />}
        <form ref={f.form} onSubmit={f.submit} noValidate aria-label={c.title}>
          <Trap f={f} />
          <Field f={f} name="name" label={c.name_label} required placeholder={c.name_placeholder} autoComplete="name" maxLength={80} />
          <Field f={f} name="email" label={c.email_label} required inputMode="email" autoCapitalize="none" spellCheck={false} placeholder={c.email_placeholder} autoComplete="email" maxLength={190} />
          <Field f={f} name="mobile" label={c.mobile_label} required type="tel" placeholder={c.mobile_placeholder} autoComplete="tel" maxLength={20} />
          <Field f={f} name="location" label={c.location_label} placeholder={c.location_placeholder} maxLength={120} />
          <Field f={f} name="area" label={c.area_label} required as="select" options={c.area_options} placeholderOption={c.area_placeholder} wide />
          <Field f={f} name="employment_type" label={c.employment_type_label} as="select" options={c.employment_options} placeholderOption={c.employment_type_placeholder} wide />
          <Field f={f} name="qualification" label={c.qualification_label} placeholder={c.qualification_placeholder} maxLength={120} />
          <Field f={f} name="experience" label={c.experience_label} placeholder={c.experience_placeholder} inputMode="decimal" maxLength={4} />
          <FileField f={f} name="resume" label={c.resume_label} placeholder={c.resume_placeholder} />
          <Field f={f} name="message" label={c.message_label} as="textarea" placeholder={c.message_placeholder} maxLength={2000} wide />
          <div className="submit end"><Consent /><button className="btn" disabled={f.status === 'sending'}>{f.status === 'sending' ? say.sending : c.button_label}</button><p className="error" role="alert">{f.message}</p></div>
        </form>
    </section>
  )
}
export function Careers({ s, name }) {
  return (
    <>
      {s.hero ? (
        <section id="hero" className="hero careers-hero">
          <div className="scene" aria-hidden="true"><img src={s.hero.background} alt="" width="736" height="412" /></div>
          <svg className="wave" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden="true"><path fill="#ecf3f0" d="M0 58C180 36 330 62 520 90 760 124 950 104 1200 66V160H0Z" /></svg>
          <svg className="arc" viewBox="700 60 400 640" aria-hidden="true"><path fill="var(--gold)" d="M960 66C800 105 700 215 719 366 716 240 800 118 960 66ZM888 632c50 38 110 50 178 43-60-2-108-14-150-43Z" /></svg>
          <img className="person" src={s.hero.image} alt={s.hero.image_alt} width="1000" height="1080" />
          <svg className="lines" viewBox="0 0 1200 230" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="var(--gold)"><path d="M0 205C400 180 800 40 1200 2" /><path strokeDasharray="5 5" d="M0 218C400 190 800 60 1200 20" /></g></svg>
          <div className="hero-text"><span className="bar" aria-hidden="true" /><h1><Lines text={s.hero.title} />{s.hero.highlight && <><br /><span className="gold">{s.hero.highlight}</span></>}</h1><p className="lead ink">{s.hero.text}</p><div className="btns"><Button href={s.hero.button_url}>{s.hero.button_label}</Button></div></div>
        </section>
      ) : <h1 className="sr">{name}</h1>}
      {s.connect && <Reveal as="section" at={.2} id="connect" className="connect"><div className="wrap"><h2>{s.connect.title}</h2><ul>{s.connect.items.map((c, i) => <li key={i} className={i < 2 ? 'half' : ''} style={{ '--d': `${.15 + i * .12}s` }}><i><SymbolIcon name={c.icon} /></i><div><h3>{c.title}</h3><p>{c.text}</p></div></li>)}</ul></div></Reveal>}
      {s.updates && <Updates c={s.updates} />}
      {s.interest && <Interest c={s.interest} />}
    </>
  )
}
