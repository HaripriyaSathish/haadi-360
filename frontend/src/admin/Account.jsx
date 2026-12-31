import { useEffect, useState } from 'react'
import { Copy, Download, Globe, KeyRound, Save, ShieldCheck, Smartphone } from 'lucide-react'
import QRCode from 'qrcode'
import { api } from './api.js'
import { Input, Loading, PageHead, usePopup, useSimpleForm, useUnsaved } from './ui.jsx'

export const passwordRule = (v) => (!v ? 'Enter a new password.' : v.length > 72 ? 'Use at most 72 characters.' : v.length < 10 || !/[a-z]/.test(v) || !/[A-Z]/.test(v) || !/\d/.test(v) ? 'Use at least 10 characters with an uppercase letter, a lowercase letter and a number.' : '')

export function RecoveryCodes({ codes }) {
  const popup = usePopup()
  const text = codes.join('\n')
  const copy = () => navigator.clipboard.writeText(text).then(() => popup.success('Recovery codes copied', 'Paste them somewhere safe.'), () => popup.error('Could not copy', 'Write the codes down or use Download.'))
  return (
    <div className="codes">
      <ul>{codes.map((c) => <li key={c}><code>{c}</code></li>)}</ul>
      <div className="popup-actions left"><button type="button" className="abtn ghost" onClick={copy}><Copy size={18} aria-hidden="true" />Copy</button><a className="abtn ghost" download="haadi360-recovery-codes.txt" href={URL.createObjectURL(new Blob([`Haadi 360 admin recovery codes. Each code works once.\r\n\r\n${codes.join('\r\n')}\r\n`], { type: 'text/plain' }))}><Download size={18} aria-hidden="true" />Download</a></div>
    </div>
  )
}

export function AccountPage({ me, onChanged }) {
  const popup = usePopup()
  const pw = useSimpleForm({ current: '', password: '', confirm: '' }, (v) => ({ current: v.current ? '' : 'Enter your current password.', password: passwordRule(v.password), confirm: !v.confirm ? 'Enter the new password again.' : v.confirm !== v.password ? 'The passwords do not match.' : '' }), async (v) => {
    await api('POST', 'admin/password', v)
    pw.setValues({ current: '', password: '', confirm: '' })
    popup.success('Password changed', 'Use the new password the next time you sign in. Other devices were signed out.')
  })
  return (
    <>
      <PageHead icon={ShieldCheck} title="Account & security" text={`Signed in as ${me.username}.`} />
      <form ref={pw.form} className="card pad" noValidate onSubmit={pw.submit}>
        <h2 className="card-title"><KeyRound size={22} aria-hidden="true" />Change password</h2>
        <input type="text" name="username" autoComplete="username" value={me.username} readOnly hidden />
        <div className="grid">
          <Input label="Current password" type="password" required autoComplete="current-password" className="full half" {...pw.bind('current')} />
          <Input label="New password" type="password" required autoComplete="new-password" help="At least 10 characters with uppercase, lowercase and a number." {...pw.bind('password')} />
          <Input label="Confirm new password" type="password" required autoComplete="new-password" {...pw.bind('confirm')} />
        </div>
        <button className="abtn" disabled={pw.busy}><Save size={18} aria-hidden="true" />{pw.busy ? 'Saving…' : 'Change password'}</button>
      </form>
      <TwoStep on={me.two_step} onChanged={onChanged} />
    </>
  )
}

/** Optional: off until the admin turns it on here. */
function TwoStep({ on, onChanged }) {
  const popup = usePopup()
  const [codes, setCodes] = useState(null)
  const [setup, setSetup] = useState(null)
  const [task, setTask] = useState('')
  const f = useSimpleForm({ current: '' }, (v) => ({ current: v.current ? '' : 'Enter your current password.' }), async (v) => {
    const next = on ? task : 'on'
    if (next === 'off' && !(await popup.confirm({ title: 'Turn off two-step verification?', text: 'Anyone who knows the password can then sign in. Your authenticator and recovery codes stop working.', action: 'Turn off', danger: true }))) return
    const r = await api('POST', 'admin/two-step', { ...v, task: next })
    f.setValues({ current: '' })
    if (next === 'on') { setCodes(null); setSetup(r); return }
    if (next === 'off') { setCodes(null); onChanged({ two_step: false }); popup.success('Two-step verification is off', 'You now sign in with only your password.'); return }
    setCodes(r.recovery_codes)
    popup.success('New recovery codes created', 'Your old codes no longer work. Save the new ones now.')
  })
  const done = (r) => { setSetup(null); setCodes(r.recovery_codes); onChanged({ two_step: true }); popup.success('Two-step verification is on', 'Save your recovery codes now. They are not shown again.') }
  const title = <h2 className="card-title"><Smartphone size={22} aria-hidden="true" />Two-step verification</h2>
  if (setup) return <TwoStepSetup title={title} setup={setup} done={done} cancel={() => setSetup(null)} />
  return (
    <form ref={f.form} className="card pad" noValidate onSubmit={f.submit}>
      {title}
      <p className="card-text">{on ? 'On. You need a code from your authenticator app each time you sign in. To use a new phone, turn it off and on again.' : 'Off. You sign in with only your password. Turn it on to also ask for a code from your phone.'}</p>
      {codes && <><p className="card-text">If you lose your phone, one of these codes lets you sign in. Each works once. They are not shown again.</p><RecoveryCodes codes={codes} /></>}
      <div className="grid"><Input label="Current password" type="password" required autoComplete="current-password" className="full half" {...f.bind('current')} /></div>
      <div className="popup-actions left">
        {on ? <><button className="abtn" disabled={f.busy} onClick={() => setTask('codes')}>Create new recovery codes</button><button className="abtn ghost" disabled={f.busy} onClick={() => setTask('off')}>Turn off</button></> : <button className="abtn" disabled={f.busy}>Turn on</button>}
      </div>
    </form>
  )
}
function TwoStepSetup({ title, setup, done, cancel }) {
  const [qr, setQr] = useState('')
  useEffect(() => { QRCode.toDataURL(setup.uri, { width: 220, margin: 1, color: { dark: '#023c24' } }).then(setQr) }, [setup.uri])
  const f = useSimpleForm({ code: '' }, (v) => ({ code: /^\d{6}$/.test(v.code.replace(/\s/g, '')) ? '' : 'Enter the 6 numbers from your app.' }), async (v) => done(await api('POST', 'admin/two-step-confirm', v)))
  return (
    <form ref={f.form} className="card pad" noValidate onSubmit={f.submit}>
      {title}
      <ol className="steps">
        <li><b>Get an authenticator app.</b> Install Google Authenticator, Microsoft Authenticator or Authy on your phone.</li>
        <li><b>Scan this QR code</b> in the app.
          <div className="qr">{qr && <img src={qr} alt="QR code for your authenticator app" width="220" height="220" />}</div>
          <span className="f-help">Cannot scan? Type this key in the app: <code className="key">{setup.secret.match(/.{1,4}/g).join(' ')}</code></span></li>
        <li><b>Enter the 6-digit security code</b> the app shows.</li>
      </ol>
      <div className="grid"><Input label="Security code" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="full half code-input" {...f.bind('code')} /></div>
      <div className="popup-actions left"><button className="abtn" disabled={f.busy}>{f.busy ? 'Checking…' : 'Turn on'}</button><button type="button" className="abtn ghost" disabled={f.busy} onClick={cancel}>Cancel</button></div>
    </form>
  )
}

export function SettingsPage() {
  const popup = usePopup()
  const [saved, setSaved] = useState(null)
  useEffect(() => { api('GET', 'admin/settings').then(setSaved, (e) => e.status !== 401 && popup.error('Settings could not be loaded', e.message)) }, [popup])
  return <><PageHead icon={Globe} title="Website settings" text="Details used by search engines and AI assistants." />{saved ? <SettingsForm saved={saved} setSaved={setSaved} /> : <Loading />}</>
}
function SettingsForm({ saved, setSaved }) {
  const popup = usePopup()
  const f = useSimpleForm(saved, (v) => ({ url: !v.url.trim() || /^https?:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(v.url.trim()) ? '' : 'Enter only the website address, for example https://www.haadi360.com' }), async (v) => {
    const next = { url: v.url.trim().replace(/\/+$/, '') }
    await api('PUT', 'admin/settings', next)
    setSaved(next)
    f.setValues(next)
    popup.success('Website settings saved')
  })
  useUnsaved(f.values.url !== saved.url)
  return (
    <form ref={f.form} className="card pad" noValidate onSubmit={f.submit}>
      <div className="grid one"><Input label="Website address" type="url" placeholder="https://www.haadi360.com" help="Fill this in when the website goes live. It is used in the sitemap and in links shared on social media." {...f.bind('url')} /></div>
      <button className="abtn" disabled={f.busy}><Save size={18} aria-hidden="true" />{f.busy ? 'Saving…' : 'Save settings'}</button>
    </form>
  )
}
