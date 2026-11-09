import { previewRoute } from '@/utils/uatAccess'
import { uatMode } from '@/api/uat'
import { sharedMode, sharedRequest } from '@/api/shared'

async function uploadSharedMedia(file: File, purpose = ''): Promise<string> {
  if (file.size > 4 * 1024 * 1024) throw new Error('单个文件不能超过 4MB')
  const result = await sharedRequest<{url:string}>('/media' + (purpose ? '?purpose=' + encodeURIComponent(purpose) : ''), { method: 'POST', headers: { 'Content-Type': file.type }, body: file })
  if (!result.url) throw new Error('上传未返回有效文件地址，请重试')
  return result.url
}

const localPreview = () => uatMode && previewRoute(window.location?.hash.slice(1).split('?')[0] || '')
const PREFIX = 'local-image:'
const VIDEO_PREFIX = 'local-video:'
const DOCUMENT_PREFIX = 'local-document:'
const DB_NAME = 'gysd-demo-media'
const STORE_NAME = 'images'
const urlCache = new Map<string, string>()

/** Sources produced by image uploads, plus existing demo/public images. */
export function isDemoImageSource(source: string): boolean {
  return /^(local-image:|data:image\/|blob:|https?:\/|\/(?!\/))/.test(source)
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function saveDemoFile(file: File, prefix: string): Promise<string> {
  const db = await openDb()
  const key = `${prefix}${crypto.randomUUID()}`
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).put(file, key)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  db.close()
  return key
}

export function saveDemoDocument(file: File): Promise<string> { return uatMode && !localPreview() ? uploadSharedMedia(file, 'application') : saveDemoFile(file, DOCUMENT_PREFIX) }

export function saveUatAvatar(file: File): Promise<string> { return uploadSharedMedia(file, 'avatar') }

export function saveDemoImage(file: File): Promise<string> { return sharedMode && !localPreview() ? uploadSharedMedia(file) : saveDemoFile(file, PREFIX) }
export function saveDemoVideo(file: File): Promise<string> { return sharedMode && !localPreview() ? uploadSharedMedia(file) : saveDemoFile(file, VIDEO_PREFIX) }

export async function resolveDemoImage(source: string): Promise<string> {
  if (!source) return ''
  if (!source.startsWith(PREFIX) && !source.startsWith(VIDEO_PREFIX) && !source.startsWith(DOCUMENT_PREFIX)) return /^(data:image\/|blob:|https?:\/|\/(?!\/))/.test(source) ? source : ''
  const cached = urlCache.get(source)
  if (cached) return cached
  const db = await openDb()
  const blob = await new Promise<Blob | undefined>((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(source)
    request.onsuccess = () => resolve(request.result as Blob | undefined)
    request.onerror = () => reject(request.error)
  })
  db.close()
  if (!blob) return ''
  const url = URL.createObjectURL(blob)
  urlCache.set(source, url)
  return url
}
