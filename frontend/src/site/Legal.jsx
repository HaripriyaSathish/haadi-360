import { useSite } from '../lib/site.js'
import { Button, Paragraphs } from './ui.jsx'

export const Legal = ({ s }) => (s.content ? (
  <article id="content" className="legal">
    <h1>{s.content.title}</h1>
    <p className="muted">{s.content.updated_label} {new Date(s.content.updated + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
    {s.content.intro && <Paragraphs text={s.content.intro} />}
    {s.content.blocks.map((b, i) => <section key={i}><h2>{b.heading}</h2><Paragraphs text={b.text} /></section>)}
  </article>
) : <NotFound />)
export function NotFound() {
  const { notfound: c } = useSite()
  return <div className="notfound"><h1>{c.title}</h1>{c.text && <p>{c.text}</p>}<Button href={c.button_url}>{c.button_label}</Button></div>
}
