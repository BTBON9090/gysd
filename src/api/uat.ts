export const uatMode = import.meta.env.VITE_UAT_API === '1'
export interface SupplierContext { id:string; name:string; role:'owner'|'admin'|'operator'; supplierType:'service'|'procurement'; parkIds:string[]; applicationId?:string }
export interface UatUser { id: string; username: string; displayName: string; role: 'buyer' | 'admin'; parkIds: string[]; currentParkId?: string; enabled?: boolean; supplierId?: string; supplierRole?: 'owner'|'admin'|'operator'; supplierName?: string; canManageSupplier?: boolean; supplierParkIds?: string[]; suppliers?: SupplierContext[]; currentApplicationId?:string }
export interface UatSession { user: UatUser | null; csrfToken?: string }
let csrfToken = ''
let supplierId = ''
export function setSupplierContext(id?:string) { supplierId=id || '' }
export function supplierHeaders(path:string):Record<string,string> { return uatMode && (path.startsWith('/supplier/') || path.split('?')[0]==='/media' && !/[?&]purpose=(avatar|application)(?:&|$)/.test(path)) && supplierId ? {'X-Supplier-Id':supplierId} : {} }
export function setCsrfToken(token?: string) { csrfToken = token || '' }
export function csrfHeaders(method = 'GET'): Record<string, string> {
  return uatMode && !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase()) && csrfToken ? { 'X-CSRF-Token': csrfToken } : {}
}
export interface Versioned<T> { value: T | null; version: number }

export function cloudMediaHref(source?: string): string | undefined { return source && !/[\u0000-\u0020]/.test(source) && /^(https:\/\/|\/(?!\/))/.test(source) ? source : undefined }
