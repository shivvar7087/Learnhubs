import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Download, FileText, ExternalLink } from './Icons'
import { downloadMaterial, getMaterialFile } from '../services/documents'
import { useAuth } from '../context/AuthContext'
import { useContent } from '../context/ContentContext'

export default function PreviewModal({ item, onClose }) {
  const { user } = useAuth()
  const { materials } = useContent()
  const [fileUrl, setFileUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [downloadError, setDownloadError] = useState('')
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    if (!item) return undefined

    let active = true
    let objectUrl = ''
    setFileUrl('')
    setPreviewError('')
    setDownloadError('')
    setLoading(true)

    async function loadPreview() {
      try {
        const file = await getMaterialFile(item)
        objectUrl = URL.createObjectURL(file)
        if (active) setFileUrl(objectUrl)
        else URL.revokeObjectURL(objectUrl)
      } catch (error) {
        if (active) setPreviewError(error.message || 'The PDF could not be opened.')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadPreview()
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [item])

  if (!item) return null

  const handleDownload = async () => {
    setDownloading(true)
    setDownloadError('')
    try {
      await downloadMaterial(item, user, materials.filter(resource => resource.code === item.code).length)
    } catch (error) {
      setDownloadError(error.message || 'The PDF could not be downloaded.')
    } finally {
      setDownloading(false)
    }
  }

  return createPortal(
    <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <section className="preview-modal" role="dialog" aria-modal="true" aria-label={`Preview ${item.title}`}>
        <header>
          <div className="preview-heading">
            <div className="material-icon"><FileText size={19} /></div>
            <div><b>{item.title}</b><span>{item.course} | {item.pages} pages</span></div>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close preview"><X size={20} /></button>
        </header>

        {fileUrl && <div className="preview-mobile-open">
          <a className="button-primary" href={fileUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> Open PDF on this device</a>
          <span>If the preview below doesn’t load, open the PDF in your browser.</span>
        </div>}

        {fileUrl
          ? <iframe className="uploaded-pdf-preview" src={fileUrl} title={`PDF preview: ${item.title}`} />
          : <div className="preview-load-state" role={previewError ? 'alert' : 'status'}>
              <FileText size={24} />
              <span>{previewError || (loading ? 'Opening PDF...' : 'Preparing PDF preview...')}</span>
            </div>}

        <footer>
          <button type="button" className="button-secondary" onClick={onClose}>Close preview</button>
          {fileUrl && <a className="button-secondary preview-open-link" href={fileUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Open PDF</a>}
          <button type="button" className="button-primary" onClick={handleDownload} disabled={downloading}><Download size={16} /> {downloading ? 'Downloading…' : 'Download PDF'}</button>
          {downloadError && <span className="material-delete-error" role="alert">{downloadError}</span>}
        </footer>
      </section>
    </div>,
    document.body,
  )
}
