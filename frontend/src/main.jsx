import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import playfair from '@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2?url'
import montserrat from '@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2?url'
import SiteApp from './site/SiteApp.jsx'
import './base.css'

// Load both fonts before the first paint so text does not shift when they arrive (gives up after 1.5s).
const faces = [new FontFace('Playfair Display', `url(${playfair})`, { weight: '400 900' }), new FontFace('Montserrat', `url(${montserrat})`, { weight: '100 900' })]
faces.forEach((f) => document.fonts.add(f))
await Promise.race([Promise.allSettled(faces.map((f) => f.load())), new Promise((r) => setTimeout(r, 1500))])

const AdminApp = lazy(() => import('./admin/AdminApp.jsx'))
const errorElement = <main className="crash"><h1><a href="/">Please refresh the page</a></h1></main>
const router = createBrowserRouter([
  { path: '/admin/*', element: <Suspense fallback={null}><AdminApp /></Suspense>, errorElement },
  { path: '*', element: <SiteApp />, errorElement },
])
createRoot(document.getElementById('root')).render(<StrictMode><RouterProvider router={router} /></StrictMode>)
