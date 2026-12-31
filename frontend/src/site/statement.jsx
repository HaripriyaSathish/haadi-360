import { useEffect, useRef, useState } from 'react'

/** Globe and binoculars: the plane flies through the lens, a light circles the ring, a glint crosses both lenses. */
const VisionArt = ({ alt, base, move }) => (
  <svg className="art vision-art" viewBox="0 0 900 600" role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
    <defs>
      <clipPath id="lens-l"><ellipse cx="268" cy="424" rx="95" ry="98" /></clipPath>
      <clipPath id="lens-r"><ellipse cx="625" cy="426" rx="94" ry="97" /></clipPath>
      <linearGradient id="glint"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      <radialGradient id="spark"><stop offset="0" stopColor="#fff" /><stop offset=".3" stopColor="#e9ff9a" /><stop offset="1" stopColor="#8bdc1f" stopOpacity="0" /></radialGradient>
    </defs>
    <circle className="pulse" cx="463" cy="250" r="252" /><circle className="pulse two" cx="463" cy="250" r="252" />
    <g className="float">
      <image href={base} width="900" height="600" />
      <g clipPath="url(#lens-r)"><image className="plane" href={move} x="530" y="365" width="182" height="95" /></g>
      <g clipPath="url(#lens-l)"><rect className="glint" x="110" y="310" width="60" height="230" fill="url(#glint)" /></g>
      <g clipPath="url(#lens-r)"><rect className="glint" x="467" y="310" width="60" height="230" fill="url(#glint)" /></g>
      <g transform="translate(463 229) rotate(-18)">
        <circle className="satellite" r="22" fill="url(#spark)">
          <animateMotion dur="7s" repeatCount="indefinite" path="M380 0A380 58 0 0 0 -380 0 380 58 0 0 0 380 0Z" />
          <animate attributeName="opacity" dur="7s" repeatCount="indefinite" keyTimes="0;.08;.1;.4;.42;.5;.52;.76;.79;1" values="1;1;0;0;1;1;0;0;1;1" />
        </circle>
      </g>
    </g>
  </svg>
)

/** Target: the dart flies in and sticks in the centre, then the throw repeats. */
const MissionArt = ({ alt, base, move }) => (
  <svg className="art mission-art" viewBox="0 0 800 731" role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
    <g className="board">
      <image href={base} width="800" height="731" />
      <g transform="translate(461 407) rotate(-42) scale(1 .84)"><circle className="ripple" r="48" /><circle className="ripple two" r="48" /></g>
    </g>
    <g className="throw"><image className="dart" href={move} width="800" height="731" /></g>
  </svg>
)
const ART = { vision: VisionArt, mission: MissionArt }

/** Vision and Mission cards: they wait half off-screen like the design, then slide in; the text and picture follow. */
export function Statement({ id, c }) {
  const ref = useRef(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect() } }, { threshold: .3 })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [])
  const Art = c.animated && c.art_base && c.art_move && ART[id] // otherwise the plain image
  return (
    <section id={id} ref={ref} className={`statement-wrap ${on ? 'in' : ''}`}>
      <div className={`statement ${id}`}>
        <div className="words"><h2>{c.title}</h2><p>{c.text}</p></div>
        <div className="frame">{Art ? <Art alt={c.image_alt} base={c.art_base} move={c.art_move} /> : <img src={c.image} alt={c.image_alt} width="900" height="600" />}</div>
      </div>
    </section>
  )
}
