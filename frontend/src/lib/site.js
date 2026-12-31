import { createContext, useContext } from 'react'

/** The saved header, footer and site text (admin panel > Header, Footer & Site Text), for every part of the page. */
export const SiteText = createContext({})
export const useSite = () => useContext(SiteText)
/** Reads the content that PHP puts in the page. */
export const embedded = (id) => { const el = document.getElementById(id); return el ? JSON.parse(el.textContent) : null }
