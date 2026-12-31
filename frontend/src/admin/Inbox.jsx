import { useEffect, useState } from 'react'
import { Download, Inbox as InboxIcon, Mail, MailOpen, Trash2, UserRoundCheck } from 'lucide-react'
import { api, when } from './api.js'
import { CloseButton, Dialog, Empty, Loading, PageHead, usePopup } from './ui.jsx'

const KINDS = {
  enquiries: { title: 'Enquiries', text: 'Messages sent from the Contact Us page.', icon: InboxIcon, one: 'enquiry', line: (r) => r.subject,
    rows: [['Organization', 'organization'], ['Service', 'service'], ['Subject', 'subject'], ['Message', 'message']] },
  applications: { title: 'Interest forms', text: 'Professional interest forms sent from the Careers page.', icon: UserRoundCheck, one: 'interest form', line: (r) => r.area,
    rows: [['Location', 'location'], ['Area of interest', 'area'], ['Employment type', 'employment_type'], ['Qualification', 'qualification'], ['Experience (years)', 'experience'], ['Additional information', 'message']] },
}
const MAIL = { sent: 'Email notification sent', failed: 'Email notification failed. Check the email settings.', pending: 'Email notification pending', 'not configured': 'No email was sent because email is turned off' }

export function Inbox({ kind, onRead }) {
  const k = KINDS[kind]
  const popup = usePopup()
  const [rows, setRows] = useState(null)
  const [open, setOpen] = useState(null)
  useEffect(() => { api('GET', `admin/${kind}`).then(setRows, (e) => { setRows([]); if (e.status !== 401) popup.error('Could not be loaded', e.message) }) }, [kind, popup])
  const mark = async (r, is_read) => {
    try {
      await api('PATCH', `admin/${kind}/${r.id}`, { is_read })
      setRows((all) => all.map((x) => (x.id === r.id ? { ...x, is_read: +is_read } : x)))
      onRead()
      return true
    } catch (e) { popup.error('Not changed', e.message) }
  }
  const show = (r) => { setOpen(r); if (!r.is_read) mark(r, true) }
  const remove = async (r) => {
    if (!(await popup.confirm({ title: `Delete this ${k.one}?`, text: `The details from ${r.name}${r.resume_file ? ' and the attached resume' : ''} will be deleted permanently.`, action: 'Delete', danger: true }))) return
    try {
      await api('DELETE', `admin/${kind}/${r.id}`)
      setOpen(null)
      setRows((all) => all.filter((x) => x.id !== r.id))
      onRead()
      popup.success(`${k.one[0].toUpperCase()}${k.one.slice(1)} deleted`)
    } catch (e) { popup.error('Not deleted', e.message) }
  }
  return (
    <>
      <PageHead icon={k.icon} title={k.title} text={k.text} />
      {!rows ? <Loading /> : !rows.length ? <Empty icon={k.icon}>Nothing here yet. New entries from the website will appear here.</Empty> : (
        <ul className="card inbox">{rows.map((r) => (
          <li key={r.id} className={r.is_read ? '' : 'new-row'}>
            <button type="button" className="inbox-open" onClick={() => show(r)}>{r.is_read ? <MailOpen size={20} aria-hidden="true" /> : <Mail size={20} aria-hidden="true" />}<b>{r.name}{!r.is_read && <span className="badge">New</span>}</b><span className="inbox-line">{k.line(r)}</span><time>{when(r.created_at)}</time></button>
            <button type="button" className="icon-btn red" aria-label={`Delete ${k.one} from ${r.name}`} onClick={() => remove(r)}><Trash2 size={18} aria-hidden="true" /></button>
          </li>
        ))}</ul>
      )}
      {open && (
        <Dialog label={`${k.one} from ${open.name}`} onClose={() => setOpen(null)}>
          <CloseButton onClick={() => setOpen(null)} />
          <h2>{open.name}</h2><p className="muted-text">{when(open.created_at)}</p>
          <dl className="details">
            <div><dt>Email</dt><dd><a href={`mailto:${open.email}`}>{open.email}</a></dd></div>
            <div><dt>Mobile</dt><dd><a href={`tel:${open.mobile}`}>{open.mobile}</a></dd></div>
            {k.rows.map(([l, f]) => open[f] !== null && open[f] !== '' && <div key={f}><dt>{l}</dt><dd>{open[f]}</dd></div>)}
          </dl>
          <p className="muted-text">{MAIL[open.mail_status] || ''}</p>
          <div className="popup-actions left">
            {open.resume_file && <a className="abtn" href={`/api/admin/applications/${open.id}/resume`} download={open.resume_name}><Download size={18} aria-hidden="true" />Download resume</a>}
            <button type="button" className="abtn ghost" onClick={async () => { if (await mark(open, false)) { setOpen(null); popup.success('Marked as new') } }}>Mark as new</button>
            <button type="button" className="abtn danger" onClick={() => remove(open)}><Trash2 size={18} aria-hidden="true" />Delete</button>
          </div>
        </Dialog>
      )}
    </>
  )
}
