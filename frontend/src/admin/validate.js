// Same rules as validate_fields() in backend/src/validate.php. The server always checks again.
const URL_OK = /^(\/(?!\/)|#[\w-]+$|https?:\/\/[^/]+|mailto:[^@]+@[^@]+\.[a-z]{2,}|tel:\+?[0-9-]{5,20}$)/i
const checks = {
  url: (v) => (!/[\s"<>\\]/.test(v) && URL_OK.test(v) ? '' : 'Enter a page like /contact or a full address starting with https://'),
  phone: (v) => (/^\+[1-9]\d{9,14}$/.test(v) ? '' : 'Enter the number with its country code, for example +919344681820.'),
}
// The server reads the exact position out of the link
checks.map = (v) => {
  const m = v.match(/^\(?\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/)
  if (m ? Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180 : /https?:\/\/((www\.|maps\.)?google\.[a-z.]+\/|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/i.test(v)) return ''
  return m ? 'Latitude must be between -90 and 90, and longitude between -180 and 180.' : 'Enter latitude and longitude, for example 10.7905, 78.7047, or paste a Google Maps link.'
}
export function validateFields(fields, data, path = '', out = {}) {
  for (const f of fields) {
    const at = path + f.key
    const v = data[f.key]
    if (f.type === 'bool') continue
    if (f.type === 'list' || f.type === 'strings') {
      const rows = v || []
      if (rows.length < (f.min || 0)) out[at] = `${f.label}: add at least ${f.min}.`
      rows.forEach((row, i) => {
        if (f.type === 'list') validateFields(f.fields, row, `${at}.${i}.`, out)
        else if (!row.trim()) out[`${at}.${i}`] = 'This cannot be empty.'
        else if (row.trim().length > 300) out[`${at}.${i}`] = 'Use at most 300 characters.'
      })
      continue
    }
    const s = String(v ?? '').trim()
    const max = f.max || (f.type === 'textarea' ? 2000 : 200)
    const m = !s ? (f.required ? `${f.label} is required.` : '') : s.length > max ? `Use at most ${max} characters.` : checks[f.type]?.(s) || ''
    if (m) out[at] = m
  }
  return out
}
