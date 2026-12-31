import { useSearchParams } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Spark, SymbolIcon } from '../lib/icons.jsx'
import { useSite } from '../lib/site.js'
import { makeRules } from '../lib/validate.js'
import { A, Compass, Lines, Orbits } from './ui.jsx'
import { Consent, Thanks, Field, Trap, useForm } from './forms.jsx'

const makeSchema = (rules, c) => ({ name: rules.name, organization: rules.organization, email: rules.email, mobile: rules.mobile, service: rules.choice(c.service_error), subject: rules.words(3, 150, c.subject_error), message: rules.words(10, 2000, c.message_error) })
function Enquiry({ c }) {
  const [q] = useSearchParams()
  const { forms: say } = useSite()
  const start = { name: '', organization: '', email: '', mobile: '', service: c.service_options[(+q.get('service') || 1) - 1] || c.service_options[0], subject: '', message: '', website: '' }
  const f = useForm(makeSchema(makeRules(say), c), start, (v) => fetch('/api/enquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) }))
  return (
    <section id="enquiry" className="enquiry">
      <h2 className="sr">{c.heading}</h2>
      {f.status === 'done' && <Thanks text={c.success_message} close={f.again} />}
        <form ref={f.form} onSubmit={f.submit} noValidate aria-label={c.heading}>
          <Trap f={f} />
          <Field f={f} name="name" label={c.name_label} required placeholder={c.name_placeholder} autoComplete="name" maxLength={80} />
          <Field f={f} name="organization" label={c.organization_label} placeholder={c.organization_placeholder} autoComplete="organization" maxLength={120} />
          <Field f={f} name="email" label={c.email_label} required inputMode="email" autoCapitalize="none" spellCheck={false} placeholder={c.email_placeholder} autoComplete="email" maxLength={190} />
          <Field f={f} name="mobile" label={c.mobile_label} required type="tel" placeholder={c.mobile_placeholder} autoComplete="tel" maxLength={20} />
          <Field f={f} name="service" label={c.service_label} required as="select" options={c.service_options} placeholderOption={c.service_placeholder} wide />
          <Field f={f} name="subject" label={c.subject_label} required placeholder={c.subject_placeholder} maxLength={150} wide />
          <Field f={f} name="message" label={c.message_label} required as="textarea" placeholder={c.message_placeholder} maxLength={2000} wide />
          <div className="submit"><button className="btn" disabled={f.status === 'sending'}>{f.status === 'sending' ? say.sending : c.button_label}<ArrowRight size={18} aria-hidden="true" /></button><Consent /><p className="error" role="alert">{f.message}</p></div>
        </form>
    </section>
  )
}
export function Contact({ s, name }) {
  return (
    <>
      {s.hero ? (
        <section id="hero" className="contact-hero">
          <Compass className="side-compass" />
          <Spark size={32} /><h1><Lines text={s.hero.title} /></h1><p>{s.hero.text}</p>
        </section>
      ) : <h1 className="sr">{name}</h1>}
      {s.info && <section id="info" className="wrap info"><h2>{s.info.title}</h2><p className="eyebrow">{s.info.subtitle}</p><dl>{s.info.items.map((x, i) => <div key={i}><dt><SymbolIcon name={x.icon} size={22} />{x.label}</dt><dd>{x.url ? <A href={x.url}>{x.value}</A> : x.value}</dd></div>)}</dl></section>}
      {(s.enquiry || s.map) && <div className="contact-band"><div className="wrap">{s.enquiry && <Enquiry c={s.enquiry} />}{s.map && <section id="map" className="map" aria-label={s.map.place}><iframe title={s.map.place} loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={mapUrl(s.map)} /></section>}</div></div>}
      {s.closing && <section id="closing" className="wrap cta center"><Orbits /><div><Spark /><h2>{s.closing.title}</h2>{s.closing.text && <p>{s.closing.text}</p>}</div></section>}
    </>
  )
}

/** The exact location from the admin panel (coordinates, or a Google Maps search link), otherwise the place name. */
function mapUrl({ place, location }) {
  if (location?.startsWith('https://')) return `${location}&output=embed`
  return `https://www.google.com/maps?q=${encodeURIComponent(location || place)}${location ? '&z=16' : ''}&output=embed`
}
