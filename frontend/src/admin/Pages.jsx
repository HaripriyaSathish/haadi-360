import { useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, Pencil, Save, Search, Undo2 } from 'lucide-react'
import { api, when } from './api.js'
import { Fields, FormContext } from './Fields.jsx'
import { sectionIcon } from './icons.jsx'
import { Input, PageHead, Switch, useSimpleForm, useUnsaved, usePopup } from './ui.jsx'
import { validateFields } from './validate.js'

const liveUrl = (page, section) => (page.path || '/') + (section && page.path ? `#${section.key}` : '')
const ViewLink = ({ page, section, label = 'View on website' }) => <a className="abtn ghost" href={liveUrl(page, section)} target="_blank" rel="noopener"><ExternalLink size={18} aria-hidden="true" />{label}<span className="sr"> (opens in a new tab)</span></a>

function VisibleSwitch({ page, section, update }) {
  const popup = usePopup()
  const [busy, setBusy] = useState(false)
  async function change(visible) {
    setBusy(true)
    try {
      await api('PATCH', `admin/sections/${section.id}`, { visible })
      update(page.slug, section.id, { visible })
      popup.success(visible ? 'Section is now on the website' : 'Section is now hidden', visible ? `"${section.name}" is showing on ${page.path ? `the ${page.title} page` : 'every page'}.` : `Visitors can no longer see "${section.name}". Turn it on again at any time.`)
    } catch (e) { popup.error('Not changed', e.message) }
    setBusy(false)
  }
  return <Switch checked={section.visible} disabled={busy} onChange={change} label="Show on website" hint={section.name} />
}

export function PageOverview({ pages, update }) {
  const page = pages.find((p) => p.slug === useParams().slug)
  if (!page) return <Navigate to="/admin" replace />
  return (
    <>
      <PageHead icon={sectionIcon(page.icon)} title={page.title} text={page.path ? `${page.sections.length} ${page.sections.length === 1 ? 'section' : 'sections'} in the order they appear on the page.` : 'These parts appear on every page.'}><ViewLink page={page} label={page.path ? 'View page' : 'View website'} /></PageHead>
      <ul className="section-list">
        {page.sections.map((s) => {
          const Icon = sectionIcon(s.icon)
          return (
            <li key={s.id} className={`card section-card ${s.visible ? '' : 'off'}`}>
              <span className="page-icon"><Icon size={24} aria-hidden="true" /></span>
              <div className="grow"><h2><Link to={`/admin/page/${page.slug}/${s.key}`}>{s.name}</Link></h2><p>{s.visible ? '' : 'Hidden. '}Last saved {when(s.updated)}</p></div>
              {!s.always && <VisibleSwitch page={page} section={s} update={update} />}
              <Link className="abtn" to={`/admin/page/${page.slug}/${s.key}`}><Pencil size={18} aria-hidden="true" />Edit<span className="sr"> {s.name}</span></Link>
            </li>
          )
        })}
      </ul>
      {page.path && <Seo key={page.slug} page={page} update={update} />}
    </>
  )
}

function Seo({ page, update }) {
  const popup = usePopup()
  const start = { meta_title: page.meta_title, meta_description: page.meta_description }
  const size = (v, min, max) => (!v.trim() ? 'This is required.' : v.trim().length < min ? `Enter at least ${min} characters.` : v.trim().length > max ? `Use at most ${max} characters.` : '')
  const f = useSimpleForm(start, (v) => ({ meta_title: size(v.meta_title, 10, 120), meta_description: size(v.meta_description, 50, 320) }), async (v) => {
    await api('PUT', `admin/seo/${page.slug}`, v)
    update(page.slug, null, v)
    popup.success('Search details saved', 'Search engines will pick up the change on their next visit.')
  })
  const dirty = JSON.stringify(f.values) !== JSON.stringify(start)
  useUnsaved(dirty)
  return (
    <form ref={f.form} className="card pad" noValidate onSubmit={f.submit}>
      <h2 className="card-title"><Search size={22} aria-hidden="true" />Search engine details</h2>
      <p className="card-text">This is what Google and AI assistants show for the {page.title} page.</p>
      <div className="grid one">
        <Input label="Page title" required maxLength={120} help={`${f.values.meta_title.length} characters. Around 60 works best.`} {...f.bind('meta_title')} />
        <Input label="Page description" required as="textarea" rows={3} maxLength={320} help={`${f.values.meta_description.length} characters. Around 150 works best.`} {...f.bind('meta_description')} />
      </div>
      <button className="abtn" disabled={f.busy}><Save size={18} aria-hidden="true" />{f.busy ? 'Saving…' : 'Save search details'}</button>
    </form>
  )
}

export function SectionPage({ pages, update }) {
  const { slug, key } = useParams()
  const page = pages.find((p) => p.slug === slug)
  const section = page?.sections.find((s) => s.key === key)
  if (!section) return <Navigate to="/admin" replace />
  return <Editor key={section.id} page={page} section={section} update={update} />
}

function Editor({ page, section, update }) {
  const popup = usePopup()
  const [value, setValue] = useState(section.content)
  const [touched, setTouched] = useState({})
  const [all, setAll] = useState(false)
  const [server, setServer] = useState({})
  const [busy, setBusy] = useState(false)
  const [round, setRound] = useState(0)
  const dirty = JSON.stringify(value) !== JSON.stringify(section.content)
  useUnsaved(dirty)
  const errors = useMemo(() => {
    const e = validateFields(section.fields, value)
    return { ...(all ? e : Object.fromEntries(Object.entries(e).filter(([k]) => touched[k]))), ...server }
  }, [section, value, touched, all, server])
  const change = (v) => { setValue(v); setServer({}) }
  const showFirst = () => setTimeout(() => document.querySelector('.editor [aria-invalid=true]')?.focus(), 50)

  async function save(e) {
    e.preventDefault()
    if (busy) return
    if (Object.keys(validateFields(section.fields, value)).length) {
      setAll(true)
      await popup.error('Please check the form', 'Some fields need your attention. They are marked in red.')
      return showFirst()
    }
    setBusy(true)
    try {
      const r = await api('PUT', `admin/sections/${section.id}`, { content: value })
      const now = new Date()
      update(page.slug, section.id, { content: r.content, updated: new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19) })
      setValue(r.content)
      setAll(false)
      setTouched({})
      popup.success('Changes saved', section.visible ? `"${section.name}" is updated on the website.` : `"${section.name}" is saved, but it is hidden on the website.`)
    } catch (err) {
      setServer(err.errors || {})
      if (err.status !== 401) { await popup.error('Changes not saved', err.message); showFirst() }
    }
    setBusy(false)
  }
  async function discard() {
    if (!(await popup.confirm({ title: 'Undo your changes?', text: 'The section goes back to the last saved version.', action: 'Undo changes', danger: true }))) return
    setValue(section.content)
    setAll(false)
    setTouched({})
    setServer({})
    setRound(round + 1)
  }
  return (
    <form className="editor" noValidate onSubmit={save}>
      <Link className="back" to={`/admin/page/${page.slug}`}><ArrowLeft size={18} aria-hidden="true" />{page.title}</Link>
      <PageHead icon={sectionIcon(section.icon)} title={section.name} text={section.visible ? 'Showing on the website.' : 'Hidden on the website.'}>{!section.always && <VisibleSwitch page={page} section={section} update={update} />}<ViewLink page={page} section={section} /></PageHead>
      <FormContext.Provider value={{ errors, touch: (k) => setTouched((t) => (t[k] ? t : { ...t, [k]: true })) }}>
        <div className="card pad"><div className="grid" key={round}><Fields fields={section.fields} value={value} onChange={change} /></div></div>
      </FormContext.Provider>
      <datalist id="site-links">{['/', '/about', '/services', '/services#education', '/services#learning', '/services#talent', '/services#business', '/careers', '/contact', '/privacy-policy', '/terms-and-conditions'].map((x) => <option key={x} value={x} />)}</datalist>
      <div className="save-bar">
        <span role="status">{dirty ? 'You have unsaved changes' : 'All changes saved'}</span>
        {dirty && <button type="button" className="abtn ghost" onClick={discard}><Undo2 size={18} aria-hidden="true" />Undo changes</button>}
        <button className="abtn" disabled={!dirty || busy}><Save size={18} aria-hidden="true" />{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
    </form>
  )
}
