import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Spark } from '../lib/icons.jsx'
import { useSite } from '../lib/site.js'

export function A({ href, children, ...rest }) {
  if (/^(https?:)/.test(href)) return <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>{children}</a>
  if (/^(mailto:|tel:)/.test(href)) return <a href={href} {...rest}>{children}</a>
  return <Link to={href} {...rest}>{children}</Link>
}
/** file: a PDF that downloads instead of opening the link */
export const Button = ({ href, file, children, outline, arrow }) => (file && children ? <a href={file} download className={outline ? 'btn outline' : 'btn'}>{children}</a> : href && children ? <A href={href} className={outline ? 'btn outline' : 'btn'}>{children}{arrow && <ArrowRight size={18} aria-hidden="true" />}</A> : null)
export const Lines = ({ text, highlight }) => <>{text.split('\n').map((l, i) => <span key={i}>{i > 0 && <br />}{l}</span>)}{highlight && <> <span className="gold">{highlight}</span></>}</>
export const Paragraphs = ({ text, className }) => text.split(/\n\s*\n/).filter(Boolean).map((p, i) => <p key={i} className={className}>{p}</p>)

/** The design's slide-in: plays once when the block scrolls into view. Content is always present in the page.
    late: stays hidden until a third of the block is on screen, so the whole movement is seen. */
export function Slide({ from, late, className = '', children, ...rest }) {
  const ref = useRef(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect() } }, { threshold: late ? .3 : 0 })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [late])
  return <div ref={ref} className={className} {...rest}><div className={`slide ${on ? `from-${from}` : late ? 'hold' : ''}`}>{children}</div></div>
}
/** Adds the class "in" once, when enough of the block is on screen; site.css animates its contents. */
export function Reveal({ as: Tag = 'div', at = .3, className = '', children, ...rest }) {
  const ref = useRef(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect() } }, { threshold: at })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [at])
  return <Tag ref={ref} className={`${className} ${on ? 'in' : ''}`.trim()} {...rest}>{children}</Tag>
}
/** Number that rolls into place like the design: every digit starts at 0, the first rolls up, the next rolls down, and so on. */
export function Counter({ value }) {
  const ref = useRef(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect() } }, { threshold: .6 })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [])
  return (
    <span ref={ref} className={`counter ${on ? 'on' : ''}`} role="img" aria-label={value}>
      {[...value].map((ch, i) => {
        if (!/[0-9]/.test(ch)) return <span key={i}>{ch}</span>
        const down = i % 2 === 1
        const steps = Number(ch) || (i ? 10 : 0) // a 0 goes once round through 1 to 9
        const list = Array.from({ length: steps + 1 }, (_, n) => n % 10)
        return <span key={i} className="digit"><span className="size">{ch}</span><span className={down ? 'strip down' : 'strip'} style={{ '--steps': steps }}>{(down ? list.reverse() : list).map((n, k) => <span key={k}>{n}</span>)}</span></span>
      })}
    </span>
  )
}
export const CheckList = ({ items }) => <ul className="ticks">{items.map((t, i) => <li key={i}><ArrowRight size={20} aria-hidden="true" /><span>{t}</span></li>)}</ul>

/** Rotating compass from the design. */
export function Compass({ dark, className = '' }) {
  return (
    <svg className={`compass ${dark ? 'dark' : ''} ${className}`} viewBox="0 0 280 280" aria-hidden="true">
      <circle cx="140" cy="140" r="136" fill="none" stroke="var(--gold)" strokeWidth="1.600" />
      <circle cx="140" cy="140" r="105" fill="none" stroke="var(--green-2)" strokeWidth="1.600" />
      <ellipse className="spin orbit" cx="140" cy="140" rx="60" ry="135" fill="none" stroke="var(--gold)" strokeDasharray="5 5" />
      <path className="spin star" d="M140 40 155 125 240 140 155 155 140 240 125 155 40 140 125 125Z" stroke="var(--gold)" strokeWidth="1.600" />
      <circle className="hub" cx="140" cy="140" r="25" stroke="var(--gold)" strokeWidth="1.600" />
      <text x="140" y="145" textAnchor="middle" fontSize="15" fontWeight="700" fontFamily="var(--serif)" fill="var(--gold)">{useSite().site?.compass_text}</text>
    </svg>
  )
}
export const Orbits = ({ swing }) => <svg className="orbits" viewBox="0 0 300 300" aria-hidden="true"><circle cx="150" cy="150" r="148" />{swing ? <ellipse className="swing" cx="150" cy="150" rx="178" ry="87" /> : <ellipse className="spin turn" cx="150" cy="150" rx="178" ry="87" />}</svg>

export function Cta({ c, spark, center, home }) {
  return (
    <section id="cta" className={`wrap cta ${center ? 'center' : ''} ${home ? 'home-cta' : ''}`}>
      <Orbits swing={home} />
      <div>{spark && <Spark />}<h2>{c.title}</h2>{c.text && <p>{c.text}</p>}</div>
      <Button href={c.button_url} arrow={spark}>{c.button_label}</Button>
    </section>
  )
}
