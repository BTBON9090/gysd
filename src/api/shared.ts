import { uatMode, csrfHeaders, supplierHeaders } from './uat'
export class SharedApiError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}
export const clientUrl = import.meta.env.VITE_CLIENT_URL || '/customer-demo'
export const sharedMode = uatMode || import.meta.env.VITE_SHARED_API === '1'

export async function sharedRequest<T>(path: string, init?: RequestInit): Promise<T> {
  if (!sharedMode) return (await import("../dev/reviewedUiApi")).demoRequest<T>(path, init);
  let response: Response
  try {
    response = await fetch('/api/shared' + path, {
      ...init,
      credentials: 'same-origin',
      signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000),
      headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...supplierHeaders(path), ...init?.headers, ...csrfHeaders(init?.method) },
    })
  } catch {
    throw new Error('共享服务连接超时或网络不可用，请稍后重试')
  }
  if (!response.ok) {
    if (uatMode && response.status === 401) window.dispatchEvent(new Event('uat-session-expired'))
    if (uatMode && response.status === 403) window.dispatchEvent(new Event('uat-permission-changed'))
    let message = `请求失败（${response.status}）`
    try {
      const body = await response.json()
      if (typeof body.error === 'string') message = body.error
      else if (typeof body.message === 'string') message = body.message
      if (uatMode && response.status === 409 && /供应商|工作身份|身份.*变化/.test(message)) window.dispatchEvent(new Event('uat-permission-changed'))
    } catch { /* use status */ }
    throw new SharedApiError(message, response.status)
  }
  return response.status === 204 ? undefined as T : await response.json() as T
}
