let csrf = ''

/** Calls the PHP API. Throws an Error with .status and .errors (field path -> message). */
export async function api(method, path, body) {
  const options = { method, headers: {} }
  if (method !== 'GET') options.headers['X-CSRF-Token'] = csrf
  if (body instanceof FormData) options.body = body
  else if (body) { options.headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(body) }
  let r
  try { r = await fetch(`/api/${path}`, options) } catch { throw Object.assign(new Error('The server could not be reached. Check your connection and try again.'), { status: 0, errors: {} }) }
  const data = await r.json().catch(() => ({}))
  if (data.csrf) csrf = data.csrf
  if (!r.ok) {
    if (r.status === 401 && path.startsWith('admin/')) window.dispatchEvent(new Event('admin-signed-out'))
    throw Object.assign(new Error(data.message || 'Something went wrong. Please try again.'), { status: r.status, errors: data.errors || {} })
  }
  return data
}
export const when = (s) => (s ? new Date(s.replace(' ', 'T')).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')
