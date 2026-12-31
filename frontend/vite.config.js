import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const PHP = 'http://127.0.0.1:8000'
const NONCE = '__CSP_NONCE__'

/** In development, asks PHP for each page's title, text and status so the HTML is complete before React runs. */
function phpPages() {
  return {
    name: 'php-pages',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://x')
        res.setHeader('X-Content-Type-Options', 'nosniff')
        const isPage = req.method === 'GET' && (req.headers.accept || '').includes('text/html') && !/^\/(api|uploads|src|node_modules|@|\.well-known)/.test(url.pathname) && !/^\/(robots\.txt|sitemap\.xml|llms\.txt)$/.test(url.pathname)
        const unknownFile = req.method === 'GET' && /^\/[\w./-]+$/.test(url.pathname) && !(req.headers.accept || '').includes('text/html') && !/^\/(api|uploads|src|node_modules|@|\.well-known|robots\.txt|sitemap\.xml|llms\.txt)/.test(url.pathname) && !req.headers['sec-fetch-dest']
        if (!isPage && !unknownFile) return next()
        try {
          const r = await fetch(`${PHP}/api/render?path=${encodeURIComponent(url.pathname)}&host=${encodeURIComponent(req.headers.host || '')}`)
          const page = await r.json()
          if (!r.ok) throw new Error(page.message)
          const nonce = randomBytes(16).toString('base64')
          let html = await server.transformIndexHtml(url.pathname, readFileSync(new URL('index.html', import.meta.url), 'utf8'))
          html = html.replace('<!--app-head-->', () => page.head).replace('<!--app-body-->', () => page.body).replace('<!--app-data-->', () => page.data || '').replaceAll(NONCE, nonce)
          for (const [k, v] of Object.entries(page.headers)) res.setHeader(k, k === 'Content-Security-Policy' ? v.replace("script-src 'self'", `script-src 'self' 'nonce-${nonce}'`) : v)
          res.statusCode = page.status
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(html)
        } catch (e) {
          res.statusCode = 503
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end('<!doctype html><html lang="en"><title>PHP is not running</title><h1>The PHP server is not running</h1><p>Open a second terminal in the frontend folder and run: npm run php</p>')
        }
      })
    },
  }
}

export default defineConfig(({ command }) => ({
  plugins: [phpPages(), react()],
  html: command === 'serve' ? { cspNonce: NONCE } : {},
  server: {
    port: 5173,
    strictPort: true,
    proxy: Object.fromEntries(['/api', '/uploads', '/robots.txt', '/sitemap.xml', '/llms.txt', '/.well-known'].map((p) => [p, { target: PHP, changeOrigin: false }])),
  },
  build: { outDir: '../backend/public', emptyOutDir: false, assetsInlineLimit: 0 },
}))
