import { useEffect, useRef, useState } from 'react'
import { Check, ImagePlus, Images, Trash2 } from 'lucide-react'
import { api } from './api.js'
import { CloseButton, Dialog, Empty, Loading, PageHead, usePopup } from './ui.jsx'

const size = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

function useMedia() {
  const popup = usePopup()
  const [items, setItems] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { api('GET', 'admin/media').then(setItems, (e) => { setItems([]); if (e.status !== 401) popup.error('Images could not be loaded', e.message) }) }, [popup])
  async function upload(file) {
    if (!file) return
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return popup.error('This file cannot be used', 'Choose a JPG, PNG, WebP or GIF image.')
    if (file.size > 5 * 1024 * 1024) return popup.error('This image is too large', 'Choose an image of 5 MB or smaller.')
    const body = new FormData()
    body.append('file', file)
    setBusy(true)
    try {
      const m = await api('POST', 'admin/media', body)
      setItems((x) => [m, ...x])
      setBusy(false)
      return m
    } catch (e) { setBusy(false); await popup.error('Image not uploaded', e.message) }
  }
  return { items, setItems, busy, upload, popup }
}
function UploadButton({ busy, onFile }) {
  const input = useRef(null)
  return <><input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr" tabIndex={-1} aria-label="Image file" onChange={(e) => { onFile(e.target.files[0]); e.target.value = '' }} /><button type="button" className="abtn" disabled={busy} onClick={() => input.current.click()}><ImagePlus size={20} aria-hidden="true" />{busy ? 'Uploading…' : 'Upload image'}</button></>
}

export function MediaPicker({ value, onPick, onClose }) {
  const m = useMedia()
  return (
    <Dialog className="wide" label="Choose an image" onClose={onClose}>
      <CloseButton onClick={onClose} />
      <div className="picker-head"><h2>Choose an image</h2><UploadButton busy={m.busy} onFile={async (f) => { const x = await m.upload(f); if (x) onPick(x.url) }} /></div>
      {!m.items ? <Loading /> : <ul className="media-grid">{m.items.map((x) => <li key={x.id}><button type="button" className={`thumb ${x.url === value ? 'on' : ''}`} aria-pressed={x.url === value} onClick={() => onPick(x.url)}><img src={x.url} alt="" loading="lazy" /><span className="thumb-name">{x.url === value && <Check size={16} aria-hidden="true" />}{x.name}</span></button></li>)}</ul>}
    </Dialog>
  )
}

export function MediaPage() {
  const m = useMedia()
  async function remove(x) {
    if (!(await m.popup.confirm({ title: 'Delete this image?', text: `"${x.name}" will be removed permanently.`, action: 'Delete image', danger: true }))) return
    try {
      await api('DELETE', `admin/media/${x.id}`)
      m.setItems((all) => all.filter((y) => y.id !== x.id))
      m.popup.success('Image deleted')
    } catch (e) { m.popup.error('Image not deleted', e.message) }
  }
  return (
    <>
      <PageHead icon={Images} title="Media library" text="Images you can use in any section. JPG, PNG, WebP or GIF, up to 5 MB."><UploadButton busy={m.busy} onFile={async (f) => { if (await m.upload(f)) m.popup.success('Image uploaded', 'You can now choose it in any section.') }} /></PageHead>
      {!m.items ? <Loading /> : !m.items.length ? <Empty icon={Images}>No images yet. Upload your first one.</Empty> : (
        <ul className="media-grid card pad">{m.items.map((x) => (
          <li key={x.id} className="thumb"><img src={x.url} alt="" loading="lazy" /><div className="thumb-foot"><span className="thumb-name">{x.name}<small>{x.width} × {x.height}, {size(x.size_bytes)}</small></span><button type="button" className="icon-btn red" aria-label={`Delete ${x.name}`} onClick={() => remove(x)}><Trash2 size={18} aria-hidden="true" /></button></div></li>
        ))}</ul>
      )}
    </>
  )
}
