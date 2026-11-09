import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useOnboardingStore, emptyDraft, type OnboardingDraft } from './onboarding'
import { useSessionStore } from './session'
import { sharedRequest } from '@/api/shared'
import { uatMode } from '@/api/uat'

type ChangeStatus = 'draft' | 'reviewing' | 'rejected' | 'approved'
interface ChangeRecord { subjectId: string; supplierId?: string; applicationId?: string; status: ChangeStatus; step: number; draft: OnboardingDraft; reason: string; submittedAt: string; version: number; baseVersion?: number }
const KEY = 'gysd-merchant-change'
function read(): Record<string, ChangeRecord> {
  if (uatMode) return {}
  try { const value = JSON.parse(localStorage.getItem(KEY) || '{}'); return value?.subjectId ? { [value.subjectId]: value } : value && typeof value === 'object' ? value : {} } catch { return {} }
}
function copy<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T }
export const useMerchantChangeStore = defineStore('merchantChange', () => {
  const ob = useOnboardingStore(), session = useSessionStore()
  const record = ref<Record<string, ChangeRecord>>(read()), busy=ref(false)
  watch(record, value => { if (!uatMode) localStorage.setItem(KEY, JSON.stringify(value)) }, { deep: true })
  const key=()=>uatMode ? session.user?.supplierId || '' : ob.activeId
  function current() { return record.value[key()] || null }
  async function load() {
    if (!uatMode) return
    const scope=session.supplierScope, supplierId=key()
    if (!supplierId) return
    const result=await sharedRequest<{change: ChangeRecord|null}>('/supplier/archive-change')
    if (scope!==session.supplierScope) throw new Error('供应商已切换，请重新打开档案')
    if (result.change) record.value[supplierId]={...result.change,subjectId:supplierId,draft:{...emptyDraft(),...result.change.draft}}
    else delete record.value[supplierId]
  }
  async function start(source?: Partial<OnboardingDraft>) {
    if (current()?.status === 'reviewing') return false
    if (!current()) {
      if (uatMode && !source) throw new Error('请先从商户档案打开编辑')
      record.value[key()]={subjectId:key(),supplierId:key(),status:'draft',step:1,draft:copy({...emptyDraft(),...(source || ob.draft)}),reason:'',submittedAt:'',version:0}
    }
    return true
  }
  async function save(step: number) {
    const item=current(); if (!item) throw new Error('变更草稿不存在，请返回档案重试')
    if (!uatMode) { item.step=step; return }
    if (busy.value) throw new Error('正在保存，请稍候')
    const scope=session.supplierScope, actor=session.user?.id
    if (!actor) throw new Error('请先登录')
    busy.value=true
    try {
      const result=await sharedRequest<{change:ChangeRecord}>('/supplier/archive-change',{method:'PUT',body:JSON.stringify({expectedUserId:actor,version:item.version,step,draft:copy(item.draft)})})
      if (scope!==session.supplierScope || current()!==item) throw new Error('供应商已切换，请返回档案重新读取')
      item.version=result.change.version; item.baseVersion=result.change.baseVersion; item.status=result.change.status; item.step=result.change.step; item.reason=result.change.reason
    } finally { busy.value=false }
  }
  async function submit() {
    const item=current(); if (!item || item.status==='reviewing') return false
    if (ob.validateStep(5,item.draft).length) return false
    if (uatMode) {
      await save(item.step)
      const scope=session.supplierScope, actor=session.user?.id; busy.value=true
      try { const result=await sharedRequest<{change:ChangeRecord}>('/supplier/archive-change/submit',{method:'POST',body:JSON.stringify({expectedUserId:actor,version:item.version})}); if(scope!==session.supplierScope || current()!==item) throw new Error('供应商已切换，请返回档案重新读取'); item.status=result.change.status;item.version=result.change.version;item.reason=result.change.reason;return true } finally {busy.value=false}
    }
    for (const field of ['entityType','entityName','creditCode','park','supplierType'] as const) if(item.draft[field]!==ob.draft[field]) return false
    item.status='reviewing';item.submittedAt=new Date().toISOString();item.reason='';return true
  }
  async function cancel() {
    const item=current();if (!item || item.status==='reviewing') return
    if(uatMode && item.version){const scope=session.supplierScope;await sharedRequest('/supplier/archive-change',{method:'DELETE',body:JSON.stringify({expectedUserId:session.user?.id,version:item.version})});if(scope!==session.supplierScope)throw new Error('供应商已切换，请重新读取')}
    delete record.value[key()]
  }
  function review(result:'approved'|'rejected') { const item=current();if(uatMode||!item||item.status!=='reviewing')return false;if(result==='approved'){Object.assign(ob.draft,copy(item.draft));ob.persist();delete record.value[key()]}else{item.status='rejected';item.reason='请核对变更资料后重新提交。'}return true }
  return {record,current,start,save,submit,review,cancel,load,busy}
})
