import { useEffect, useRef, useState } from 'react'
import { Check, FileText, ImagePlus, Images, Trash2 } from 'lucide-react'
import { api } from './api.js'
import { CloseButton, Dialog, Empty, Loading, PageHead, usePopup } from './ui.jsx'

const size = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
const IMAGES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const PDF = 'application/pdf'
const isPdf = (x) => x.mime === PDF
const Thumb = ({ x }) => (isPdf(x) ? <span className="thumb-pdf"><FileText size={44} aria-hidden="true" />PDF</span> : <img src={x.url} alt="" loading="lazy" />)

/** types: the kinds of file that can be uploaded here */
function useMedia(types) {
  const popup = usePopup()
  const [items, setItems] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { api('GET', 'admin/media').then(setItems, (e) => { setItems([]); if (e.status !== 401) popup.error('Files could not be loaded', e.message) }) }, [popup])
  async function upload(file) {
    if (!file) return
    if (!types.includes(file.type)) return popup.error('This file cannot be used', types.length === 1 ? 'Choose a PDF file.' : `Choose a JPG, PNG, WebP or GIF image${types.includes(PDF) ? ', or a PDF' : ''}.`)
    if (file.size > 5 * 1024 * 1024) return popup.error('This file is too large', 'Choose a file of 5 MB or smaller.')
    const body = new FormData()
    body.append('file', file)
    setBusy(true)
    try {
      const m = await api('POST', 'admin/media', body)
      setItems((x) => [m, ...x])
      setBusy(false)
      return m
    } catch (e) { setBusy(false); await popup.error('File not uploaded', e.message) }
  }
  return { items, setItems, busy, upload, popup }
}
function UploadButton({ busy, onFile, types, label }) {
  const input = useRef(null)
  return <><input ref={input} type="file" accept={types.join()} className="sr" tabIndex={-1} aria-label={label} onChange={(e) => { onFile(e.target.files[0]); e.target.value = '' }} /><button type="button" className="abtn" disabled={busy} onClick={() => input.current.click()}><ImagePlus size={20} aria-hidden="true" />{busy ? 'Uploading…' : label}</button></>
}

export function MediaPicker({ value, onPick, onClose, pdf }) {
  const types = pdf ? [PDF] : IMAGES
  const m = useMedia(types)
  const title = pdf ? 'Choose a PDF' : 'Choose an image'
  const items = m.items?.filter((x) => isPdf(x) === !!pdf)
  return (
    <Dialog className="wide" label={title} onClose={onClose}>
      <CloseButton onClick={onClose} />
      <div className="picker-head"><h2>{title}</h2><UploadButton types={types} label={pdf ? 'Upload PDF' : 'Upload image'} busy={m.busy} onFile={async (f) => { const x = await m.upload(f); if (x) onPick(x.url) }} /></div>
      {!items ? <Loading /> : !items.length ? <Empty icon={pdf ? FileText : Images}>Nothing here yet. Upload your first one.</Empty> : <ul className="media-grid">{items.map((x) => <li key={x.id}><button type="button" className={`thumb ${x.url === value ? 'on' : ''}`} aria-pressed={x.url === value} onClick={() => onPick(x.url)}><Thumb x={x} /><span className="thumb-name">{x.url === value && <Check size={16} aria-hidden="true" />}{x.name}</span></button></li>)}</ul>}
    </Dialog>
  )
}

export function MediaPage() {
  const types = [...IMAGES, PDF]
  const m = useMedia(types)
  async function remove(x) {
    if (!(await m.popup.confirm({ title: 'Delete this file?', text: `"${x.name}" will be removed permanently.`, action: 'Delete file', danger: true }))) return
    try {
      await api('DELETE', `admin/media/${x.id}`)
      m.setItems((all) => all.filter((y) => y.id !== x.id))
      m.popup.success('File deleted')
    } catch (e) { m.popup.error('File not deleted', e.message) }
  }
  return (
    <>
      <PageHead icon={Images} title="Media library" text="Images and PDFs you can use on the website. JPG, PNG, WebP, GIF or PDF, up to 5 MB."><UploadButton types={types} label="Upload file" busy={m.busy} onFile={async (f) => { if (await m.upload(f)) m.popup.success('File uploaded', 'You can now choose it on the page where you need it.') }} /></PageHead>
      {!m.items ? <Loading /> : !m.items.length ? <Empty icon={Images}>No files yet. Upload your first one.</Empty> : (
        <ul className="media-grid card pad">{m.items.map((x) => (
          <li key={x.id} className="thumb"><Thumb x={x} /><div className="thumb-foot"><span className="thumb-name">{x.name}<small>{!isPdf(x) && `${x.width} × ${x.height}, `}{size(x.size_bytes)}</small></span><button type="button" className="icon-btn red" aria-label={`Delete ${x.name}`} onClick={() => remove(x)}><Trash2 size={18} aria-hidden="true" /></button></div></li>
        ))}</ul>
      )}
    </>
  )
}
