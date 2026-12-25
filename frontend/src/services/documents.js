import { getUploadedFile } from './fileStore'
import { recordLearningActivity } from '../utils/learningActivity'
import { recordCourseResourceProgress } from '../utils/userData'
import { API_BASE_URL } from './api'

const pdfError = (message, status) => {
 const error = new Error(message)
 if (status) error.status = status
 return error
}

async function validatePdf(blob) {
 if (!(blob instanceof Blob)) throw pdfError('The PDF file could not be read.')
 const contentType = blob.type.split(';')[0].trim().toLowerCase()
 if (contentType && contentType !== 'application/pdf' && contentType !== 'application/octet-stream') {
  throw pdfError('The stored file is not marked as a PDF. Ask an administrator to upload it again.')
 }
 const signature = new Uint8Array(await blob.slice(0, 5).arrayBuffer())
 if (signature.length !== 5 || String.fromCharCode(...signature) !== '%PDF-') {
  throw pdfError('The PDF is invalid or corrupted. Ask an administrator to upload it again.')
 }
 return new Blob([blob], { type: 'application/pdf' })
}

async function responseError(response) {
 let detail = ''
 try {
  const body = await response.json()
  detail = typeof body.detail === 'string' ? body.detail : ''
 } catch {}
 if (response.status === 404) return pdfError(detail || 'PDF or resource not found.', 404)
 if (response.status === 403) return pdfError('Access denied to this PDF. Sign in or ask an administrator to check access.', 403)
 if (response.status === 503) return pdfError(detail || 'PDF storage is temporarily unavailable. Please try again later.', 503)
 return pdfError(detail || `Could not load the PDF (HTTP ${response.status}).`, response.status)
}

export async function getMaterialFile(material, { download = false } = {}) {
 if (!material?.uploaded) {
  throw pdfError('PDF or resource not found. This resource has no uploaded PDF.', 404)
 }
 if (material.apiBacked) {
  let response
  try {
   const suffix = download ? '?download=true' : ''
   response = await fetch(`${API_BASE_URL}/api/resources/${encodeURIComponent(material.id)}/file${suffix}`)
  } catch (error) {
   if (error instanceof TypeError) {
    throw pdfError('Network failure while loading the PDF. Check your connection and try again.')
   }
   throw error
  }
  if (!response.ok) throw await responseError(response)
  const contentType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (contentType !== 'application/pdf') {
   throw pdfError('The server returned an invalid PDF response. Ask an administrator to check the uploaded file.')
  }
  try {
   return await validatePdf(await response.blob())
  } catch (error) {
   if (error instanceof TypeError) {
    throw pdfError('Network failure while reading the PDF. Check your connection and try again.')
   }
   throw error
  }
 }
 if (!material.storageKey) throw pdfError('PDF or resource not found.', 404)
 let file
 try {
  file = await getUploadedFile(material.storageKey)
 } catch {
  throw pdfError('The saved PDF could not be read from this device.')
 }
 if (!file) throw pdfError('PDF or resource not found on this device.', 404)
 if (!file.type) file = new Blob([file], { type: 'application/pdf' })
 return validatePdf(file)
}

export async function downloadMaterial(material, user, totalResources = 1) {
 const content = await getMaterialFile(material, { download: true })
 const url = URL.createObjectURL(content)
 const anchor = document.createElement('a')
 anchor.href = url
 anchor.download = `${material.code}-${material.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`
 document.body.appendChild(anchor)
 anchor.click()
 anchor.remove()
 recordLearningActivity(new Date(), user)
 recordCourseResourceProgress(user, material.code, material.id, totalResources)
 setTimeout(() => URL.revokeObjectURL(url), 60000)
}
