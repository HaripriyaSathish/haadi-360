import { useEffect, useState } from 'react'
import { AtSign, Mail, Save, Send } from 'lucide-react'
import { makeRules } from '../lib/validate.js'
import { api } from './api.js'
import { Input, Loading, PageHead, Switch, usePopup, useSimpleForm, useUnsaved } from './ui.jsx'

const rules = makeRules({ email_empty: 'Enter the email address.', email_wrong: 'Enter a valid email address, like name@example.com.', too_short: 'Enter at least {number} characters.', too_long: 'Use at most {number} characters.' })

const SECURITY = { ssl: 'SSL', tls: 'STARTTLS', none: 'None' }
export function SmtpPage() {
  const popup = usePopup()
  const [saved, setSaved] = useState(null)
  useEffect(() => { api('GET', 'admin/smtp').then(setSaved, (e) => e.status !== 401 && popup.error('Email settings could not be loaded', e.message)) }, [popup])
  return <><PageHead icon={Mail} title={saved?.brevo ? 'Email (Brevo)' : 'Email (SMTP)'} text="Get an email each time someone sends a form on the website." />{saved ? saved.brevo ? <BrevoForm saved={saved} setSaved={setSaved} /> : <SmtpForm saved={saved} setSaved={setSaved} /> : <Loading />}</>
}
const KEYS = ['enabled', 'provider', 'host', 'port', 'encryption', 'username', 'password', 'from_email', 'from_name', 'notify_email']

function SmtpForm({ saved, setSaved }) {
  const popup = usePopup()
  const start = { ...Object.fromEntries(KEYS.map((k) => [k, saved[k]])), port: String(saved.port) }
  const P = saved.providers
  const sameLogin = (v) => saved.has_password && v.host === saved.host && v.username === saved.username
  const f = useSimpleForm(start, (v) => ({
    provider: v.provider ? '' : 'Choose your email service.',
    host: !v.provider || /^[a-z0-9]([a-z0-9.-]*[a-z0-9])$/i.test(v.host.trim()) ? '' : 'Enter the mail server name, for example smtp.example.com.',
    port: /^\d{1,5}$/.test(v.port.trim()) && +v.port >= 1 && +v.port <= 65535 ? '' : 'Enter a port number, usually 587 or 465.',
    username: v.provider === 'other' ? '' : rules.email(v.username.trim()),
    password: (v.username || v.provider !== 'other') && !v.password && !sameLogin(v) ? 'Enter the mail password.' : '',
    from_email: rules.email(v.from_email.trim()),
    from_name: rules.text(2, 100, 'Enter the sender name.')(v.from_name.trim()),
    notify_email: rules.email(v.notify_email.trim()),
  }), async (v) => {
    await api('PUT', 'admin/smtp', v)
    const next = await api('GET', 'admin/smtp')
    setSaved(next)
    f.setValues({ ...Object.fromEntries(KEYS.map((k) => [k, next[k]])), port: String(next.port) })
    popup.success('Email settings saved', v.enabled ? 'Send a test email below to make sure they work.' : 'Email is turned off. Turn it on to receive notifications.')
  })
  const v = f.values
  useUnsaved(JSON.stringify(v) !== JSON.stringify(start))
  const choose = (key) => {
    const p = P[key]
    f.setValues({ ...v, enabled: saved.host ? v.enabled : true, provider: key, host: key === 'other' ? (saved.provider === 'other' ? saved.host : '') : p.host, port: String(p.port), encryption: p.encryption })
    f.setErrors({})
  }
  // The mailbox address is usually the sender too, so copy it until the sender is edited.
  const setUser = (e) => f.setValues({ ...v, username: e.target.value, from_email: v.from_email === v.username ? e.target.value : v.from_email, notify_email: v.notify_email === v.username ? e.target.value : v.notify_email })
  return (
    <>
      <form ref={f.form} noValidate onSubmit={f.submit} className="stack">
        <div className="card pad">
          <h2 className="card-title">1. Choose your email service</h2>
          <div className="providers" role="radiogroup" aria-label="Email service">
            {Object.entries(P).map(([k, p]) => <label key={k} className={v.provider === k ? 'on' : ''}><input type="radio" name="provider" value={k} checked={v.provider === k} aria-invalid={!!f.errors.provider} onChange={() => choose(k)} /><AtSign size={20} aria-hidden="true" /><span>{p.name}</span></label>)}
          </div>
          {f.errors.provider && <p className="f-error">{f.errors.provider}</p>}
          {v.provider && <p className="note">{P[v.provider].help}</p>}
          {v.provider && v.provider !== 'other' && <p className="f-help">Server details filled in for you: {v.host}, port {v.port}, {SECURITY[v.encryption]}.</p>}
          {v.provider === 'other' && (
            <div className="grid three">
              <Input label="Mail server" required placeholder="smtp.example.com" {...f.bind('host')} />
              <Input label="Port" required inputMode="numeric" {...f.bind('port')} />
              <Input label="Security" as="select" {...f.bind('encryption')}><option value="tls">STARTTLS (usually port 587)</option><option value="ssl">SSL (usually port 465)</option><option value="none">None</option></Input>
            </div>
          )}
        </div>
        <div className="card pad">
          <h2 className="card-title">2. Sign in and sender</h2>
          <div className="grid">
            <Input label={v.provider === 'other' ? 'Username' : 'Email address'} required={v.provider !== 'other'} autoComplete="off" {...f.bind('username')} onChange={setUser} />
            <Input label="Password" type="password" autoComplete="new-password" required={!sameLogin(v)} help={sameLogin(v) ? 'A password is saved. Leave this empty to keep it.' : 'Stored encrypted. It is never shown again.'} {...f.bind('password')} />
            <Input label="Sender name" required {...f.bind('from_name')} />
            <Input label="Sender email" required type="email" help="Most services need this to match the email address above." {...f.bind('from_email')} />
            <Input label="Send notifications to" required type="email" help="Form entries from the website are sent here." {...f.bind('notify_email')} />
          </div>
          <div className="f"><Switch checked={v.enabled} onChange={(x) => f.setValues({ ...v, enabled: x })} label="Send email notifications" /></div>
          <button className="abtn" disabled={f.busy}><Save size={18} aria-hidden="true" />{f.busy ? 'Saving…' : 'Save email settings'}</button>
        </div>
      </form>
      <Test key={saved.notify_email} ready={saved.ready} to={saved.notify_email} />
    </>
  )
}
/** On Render: emails go through Brevo, whose key is saved in Render, so only the addresses are set here. */
function BrevoForm({ saved, setSaved }) {
  const popup = usePopup()
  const pick = (s) => ({ enabled: s.from_email ? s.enabled : true, from_name: s.from_name, from_email: s.from_email, notify_email: s.notify_email })
  const f = useSimpleForm(pick(saved), (v) => ({ from_name: rules.text(2, 100, 'Enter the sender name.')(v.from_name.trim()), from_email: rules.email(v.from_email.trim()), notify_email: rules.email(v.notify_email.trim()) }), async (v) => {
    await api('PUT', 'admin/smtp', v)
    const next = await api('GET', 'admin/smtp')
    setSaved(next)
    f.setValues(pick(next))
    popup.success('Email settings saved', v.enabled ? 'Send a test email below to make sure they work.' : 'Email is turned off. Turn it on to receive notifications.')
  })
  useUnsaved(JSON.stringify(f.values) !== JSON.stringify(pick(saved)))
  return (
    <>
      <form ref={f.form} noValidate onSubmit={f.submit} className="card pad">
        <h2 className="card-title">1. Sender and receiver</h2>
        <p className="note">This website sends its emails through Brevo. The Brevo key is saved in Render, so no password is needed here.</p>
        <div className="grid">
          <Input label="Sender name" required {...f.bind('from_name')} />
          <Input label="Sender email" required type="email" help="This address must be verified in Brevo under Senders." {...f.bind('from_email')} />
          <Input label="Send notifications to" required type="email" help="Form entries from the website are sent here." {...f.bind('notify_email')} />
        </div>
        <div className="f"><Switch checked={f.values.enabled} onChange={(x) => f.setValues({ ...f.values, enabled: x })} label="Send email notifications" /></div>
        <button className="abtn" disabled={f.busy}><Save size={18} aria-hidden="true" />{f.busy ? 'Saving…' : 'Save email settings'}</button>
      </form>
      <Test key={saved.notify_email} step={2} ready={saved.ready} to={saved.notify_email} />
    </>
  )
}
function Test({ ready, to, step = 3 }) {
  const popup = usePopup()
  const f = useSimpleForm({ to }, (v) => ({ to: rules.email(v.to.trim()) }), async (v) => {
    try { await api('POST', 'admin/smtp-test', v) } catch (e) { if (!Object.keys(e.errors).length) { popup.error('Test email not sent', e.message); return } throw e }
    popup.success('Test email sent', `Check the inbox of ${v.to.trim()}. Look in spam too.`)
  })
  return (
    <form ref={f.form} className="card pad" noValidate onSubmit={f.submit}>
      <h2 className="card-title">{step}. Send a test email</h2>
      <p className="card-text">{ready ? 'This uses the saved settings.' : 'Save your email settings first.'}</p>
      <div className="inline-form"><Input label="Send the test to" type="email" required {...f.bind('to')} /><button className="abtn ghost" disabled={!ready || f.busy}><Send size={18} aria-hidden="true" />{f.busy ? 'Sending…' : 'Send test email'}</button></div>
    </form>
  )
}
