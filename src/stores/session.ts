import { useOnboardingStore } from './onboarding'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { sharedRequest } from '@/api/shared'
import { uatMode, setCsrfToken, setSupplierContext, type UatSession, type UatUser } from '@/api/uat'

const KEY = 'gysd-demo-auth'
export const useSessionStore = defineStore('session', () => {
  const loggedIn = ref(!uatMode && sessionStorage.getItem(KEY) !== 'out')
  const user = ref<UatUser | null>(null)
  const error = ref('')
  const loaded = ref(!uatMode)
  const isAdmin = computed(() => uatMode && user.value?.role === 'admin')
  const canManageSupplier = computed(() => uatMode && user.value?.canManageSupplier === true && Boolean(user.value.supplierId))
  const supplierScope = computed(() => `${user.value?.id || ''}:${canManageSupplier.value ? user.value?.supplierId || 'UAT-PLATFORM' : ''}:${user.value?.supplierRole || ''}`)
  let inFlight: Promise<void> | null = null
  let identityEpoch=0
  function accept(result: UatSession) { setSupplierContext(result.user?.supplierId); user.value = result.user; loggedIn.value = Boolean(result.user); setCsrfToken(result.csrfToken); loaded.value = true; error.value = '' }
  function refresh(force=false):Promise<void> {
    if (!uatMode) return Promise.resolve()
    if(force&&inFlight)return inFlight.catch(()=>{}).then(()=>refresh())
    if (!inFlight) {
      const epoch=identityEpoch
      inFlight=sharedRequest<UatSession>('/auth/session').then(result=>{if(epoch===identityEpoch)accept(result)}).catch(e=>{if(epoch===identityEpoch){setSupplierContext();user.value=null;loggedIn.value=false;loaded.value=true;error.value=e instanceof Error?e.message:'会话读取失败'}throw e}).finally(()=>{inFlight=null})
    }
    return inFlight
  }
  const suppliers=computed(()=>user.value?.suppliers || [])
  const currentSupplier=computed(()=>suppliers.value.find(item=>item.id===user.value?.supplierId))
  async function switchSupplier(supplierId:string) {
    // Settle an older focus refresh before changing context so it cannot restore the old identity.
    if(inFlight)await inFlight
    const expectedUserId=user.value?.id
    identityEpoch++
    const result=await sharedRequest<{user:UatUser}>('/me/supplier-context',{method:'POST',body:JSON.stringify({supplierId,expectedUserId})})
    if(expectedUserId!==user.value?.id)throw new Error('账号已变化，请重新登录')
    identityEpoch++;setSupplierContext(result.user.supplierId);user.value=result.user
  }
  function updateSupplierName(name:string){if(!user.value)return;user.value.supplierName=name;const item=suppliers.value.find(item=>item.id===user.value?.supplierId);if(item)item.name=name}
  async function login(username: string, password: string) {
    if (!/^[A-Za-z0-9_.-]{3,40}$/.test(username)) throw new Error('用户名须为 3–40 位英文字母、数字、_、- 或 .')
    if (password.length < 12 || password.length > 128) throw new Error('密码须为 12–128 位')
    if(!uatMode){if(!(await (await import('./profile')).useProfileStore().verifyPassword(password)))throw new Error('演示密码不正确，请点击演示填入');resume();return}
    await refresh()
    const result = await sharedRequest<UatSession>('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) })
    identityEpoch++;accept(result)
    if (!user.value) await refresh()
    if (!user.value) throw new Error('登录未建立有效会话，请重试')
  }
  async function logout() {
    if (uatMode) { await sharedRequest('/auth/logout', { method: 'POST' }); identityEpoch++;setSupplierContext(); user.value = null; setCsrfToken(); loggedIn.value = false }
    else { loggedIn.value = false; sessionStorage.setItem(KEY, 'out') }
  }
  function resume() { if (uatMode) return; loggedIn.value = true; sessionStorage.setItem(KEY, 'in') }
  if (uatMode) window.addEventListener('uat-session-expired', () => { identityEpoch++;setSupplierContext(); user.value = null; loggedIn.value = false; setCsrfToken() })
  if(uatMode) {
    window.addEventListener('focus', () => { void refresh().catch(() => {}) })
    window.addEventListener('uat-permission-changed', () => { void refresh().catch(() => {}) })
  }
  const previewUser = computed<UatUser | null>({get: (): UatUser | null => {
    if (uatMode) return user.value;
    const ob = useOnboardingStore();
    return {id:'preview-supplier-user',username:'preview_supplier',displayName:'周启明',role:'buyer',parkIds:[],supplierId:ob.activeId || 'preview-supplier',supplierRole:'owner',supplierName:ob.draft.entityName || '集采供应商（演示）',canManageSupplier:true};
  }, set: value => { user.value = value; }});
  return { suppliers, currentSupplier, switchSupplier, updateSupplierName, loggedIn, user: previewUser, error, loaded, isAdmin, canManageSupplier, supplierScope, refresh, login, logout, resume }
})
