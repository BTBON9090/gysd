import { uatMode } from '@/api/uat'
import { sharedRequest } from '@/api/shared'
import { useSessionStore } from './session'
import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'

export type EntityType = 'personal' | 'individual' | 'enterprise'
export type SupplierType = 'service' | 'procurement'
export interface BrandApplication { name: string; english: string; initial: string; image: string; imageName: string; description: string; status: 'pending' | 'approved' | 'rejected'; submittedAt?: string; reviewedAt?: string; reviewOpinion?: string }
export interface BusinessQualification { id: string; type: string; document: string; documentName: string; validFrom: string; validTo: string; forever: boolean }
export interface WarehouseAddress { id: string; province: string; city: string; district: string; detail: string }
export interface BrandInfo { id: string; name: string; english: string; initial: string; nature: string; areas: string[]; document: string; documentName: string; validFrom: string; validTo: string; forever: boolean }
export type CertType = 'business_license' | 'individual_license' | 'id_card'

export const SUPPLIER_TYPES: { id: SupplierType; label: string; desc: string; enabled: boolean }[] = [
  { id: 'procurement', label: '集采供应商', desc: '商品采购与供货', enabled: true },
  { id: 'service', label: '服务商', desc: 'IT / 人力 / 财税等企业服务', enabled: true },
]

export const STEPS = [
  { n: 1, key: 'info', label: '入驻信息' },
  { n: 2, key: 'qualify', label: '资质与账户' },
  { n: 3, key: 'products', label: '产品服务' },
  { n: 4, key: 'agreement', label: '入驻协议' },
  { n: 5, key: 'confirm', label: '确认提交' },
] as const

const STORAGE_KEY = 'gysd-onboarding-draft'
const FLOW_KEY = 'gysd-onboarding-flow'
const COLLECTION_KEY = 'gysd-onboarding-applications'

export type OnboardingStatus = 'draft' | 'reviewing' | 'rejected' | 'approved'
export interface ReviewEvent {
  status: OnboardingStatus
  action: string
  actor: string
  opinion: string
  at: string
}

export interface DemoApplication {
  id: string
  draft: OnboardingDraft
  maxStep: number
  status: OnboardingStatus
  events: ReviewEvent[]
  entityVerified: boolean
  updatedAt: string
  supplierId?: string
}

function loadFlow(): { status: OnboardingStatus; maxStep: number; events: ReviewEvent[]; entityVerified: boolean } {
  if (uatMode) return {status: 'draft', maxStep: 1, events: [], entityVerified: false}
  try {
    const value = JSON.parse(localStorage.getItem(FLOW_KEY) || '{}')
    if (['draft', 'reviewing', 'rejected', 'approved'].includes(value.status)) {
      return { status: value.status, maxStep: Number(value.maxStep) || 1, events: Array.isArray(value.events) ? value.events : [], entityVerified: Boolean(value.entityVerified) }
    }
  } catch { /* ignore invalid demo state */ }
  return { status: 'draft', maxStep: 1, events: [], entityVerified: false }
}

export interface OnboardingDraft {
  formStep?: number
  parkId?: string
  supplierType: SupplierType
  businessCategories: string[]
  brands: BrandInfo[]
  brandApplications: BrandApplication[]
  businessQualifications: BusinessQualification[]
  engineerCount: number | null
  vehicleCount: number | null
  warehouseAddresses: WarehouseAddress[]
  entityType: EntityType
  /* 主体核验（进入填写流程前） */
  entityName: string
  creditCode: string
  certType: CertType | ''
  /* step 1：入驻信息 */
  park: string
  serviceName: string
  industry: string
  mobile: string
  contactName: string
  contactMobile: string
  contactTitle: string
  email: string
  documents?: Record<string, { source: string; name: string }>
  /* step 2：资质 */
  licenseUploaded: boolean
  licenseNo: string
  licenseLegalPerson: string
  legalPerson: string
  regCapital: string
  enterpriseType: string
  foundDate: string
  issueDate: string
  validFrom: string
  validTo: string
  validForever: boolean
  regAddress: string
  businessScope: string
  idFront: boolean
  idBack: boolean
  idNo: string
  idGender: string
  idEthnic: string
  idBirth: string
  idAuthority: string
  idValidFrom: string
  idValidTo: string
  idAddress: string
  bankUploaded: boolean
  accountName: string
  bankName: string
  bankBranch: string
  bankAccount: string
  /* step 3：产品服务 */
  serviceCities: string[]
  skills: string[]
  caseDesc: string
  merchantIntro: string
  employeeScale: string
  extraCerts: string
  /* step 4：协议 */
  /* 协议文件（两类） */
  coopUploaded: boolean
  coopFileName: string
  splitUploaded: boolean
  splitFileName: string
}

export function emptyDraft(): OnboardingDraft {
  return {
    supplierType: uatMode ? 'procurement' : 'service',
    businessCategories: [], brands: [], brandApplications: [], businessQualifications: [], engineerCount: null, vehicleCount: null, warehouseAddresses: [],
    entityType: 'enterprise',
    entityName: '',
    creditCode: '',
    certType: 'business_license',
    park: '',
    serviceName: '',
    industry: '',
    mobile: '',
    contactName: '',
    contactMobile: '',
    contactTitle: '',
    email: '',
    licenseUploaded: false,
    licenseNo: '',
    licenseLegalPerson: '',
    legalPerson: '',
    regCapital: '',
    enterpriseType: '',
    foundDate: '',
    issueDate: '',
    validFrom: '',
    validTo: '',
    validForever: false,
    regAddress: '',
    businessScope: '',
    idFront: false,
    idBack: false,
    idNo: '',
    idGender: '',
    idEthnic: '',
    idBirth: '',
    idAuthority: '',
    idValidFrom: '',
    idValidTo: '',
    idAddress: '',
    bankUploaded: false,
    accountName: '',
    bankName: '',
    bankBranch: '',
    bankAccount: '',
    serviceCities: [],
    skills: [],
    caseDesc: '',
    merchantIntro: '',
    employeeScale: '',
    extraCerts: '',
    coopUploaded: false,
    coopFileName: '',
    splitUploaded: false,
    splitFileName: '',
  }
}

function loadDraft(): OnboardingDraft {
  if (uatMode) return emptyDraft()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return { ...emptyDraft(), ...JSON.parse(raw) }
  } catch {
    /* ignore */
  }
  return emptyDraft()
}

function loadCollection(): { activeId: string; items: DemoApplication[] } {
  if (uatMode) return {activeId: '', items: []}
  try {
    const value = JSON.parse(localStorage.getItem(COLLECTION_KEY) || '{}')
    if (Array.isArray(value.items)) return { activeId: String(value.activeId || ''), items: value.items }
  } catch { /* ignore */ }
  return { activeId: '', items: [] }
}

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export const useOnboardingStore = defineStore('onboarding', () => {
  const session = useSessionStore()
  const initialCollection = loadCollection()
  const initialApplication = initialCollection.items.find((item) => item.id === initialCollection.activeId)
  const applications = ref<DemoApplication[]>(initialCollection.items)
  const activeId = ref(initialApplication?.id || (uatMode ? '' : crypto.randomUUID()))
  const draft = ref<OnboardingDraft>(initialApplication ? { ...emptyDraft(), ...initialApplication.draft } : loadDraft())
  const initialFlow = loadFlow()
  const maxStep = ref(initialApplication?.maxStep ?? initialFlow.maxStep)
  const status = ref<OnboardingStatus>(initialApplication?.status ?? initialFlow.status)
  const events = ref<ReviewEvent[]>(initialApplication?.events ?? initialFlow.events)
  const entityVerified = ref(initialApplication?.entityVerified ?? initialFlow.entityVerified)
  const savedAt = ref<string | null>(null)
  const ready = ref(!uatMode), loading = ref(false), saving = ref(false), cloudError = ref('')
  const ownerId=computed(()=>session.user?.id||'')
  const applicationVersion=ref(0)
  const hasSubmittedHistory=ref(false)
  const parks = ref<{id:string;name:string}[]>([])
  let loadedUserId = '', generation = 0
  let loadPromise: Promise<void> | null = null, saveQueue: Promise<void> = Promise.resolve()
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  type CloudApplication = {id:string;supplierId?:string;status:OnboardingStatus;draft:Partial<OnboardingDraft>;reason?:string;submittedAt?:string;reviewedAt?:string;withdrawnAt?:string;createdAt?:string;updatedAt?:string;version?:number}
  function replaceCloudDraft(source:Partial<OnboardingDraft>={}){
    const target=draft.value as unknown as Record<string,unknown>
    for(const key of Object.keys(target))delete target[key]
    Object.assign(target,emptyDraft(),{documents:{},formStep:1,parkId:''},source)
  }

  function syncApplication(application: CloudApplication | null) {
    // Refresh review metadata only for unchanged entries from the submitted
    // snapshot. A rejected application's new/edited draft stays untouched.
    const brandIdentity=(brand:BrandApplication)=>JSON.stringify([brand.name,brand.english,brand.initial,brand.image,brand.imageName,brand.description,brand.submittedAt])
    const submittedBrands=application?.draft.brandApplications||[]
    for(const brand of draft.value.brandApplications){
      const reviewed=submittedBrands.find(item=>brandIdentity(item)===brandIdentity(brand))
      if(!reviewed)continue
      brand.status=reviewed.status
      delete brand.reviewedAt;delete brand.reviewOpinion
      if(reviewed.reviewedAt)brand.reviewedAt=reviewed.reviewedAt
      if(reviewed.reviewOpinion!==undefined)brand.reviewOpinion=reviewed.reviewOpinion
    }
    status.value = application?.status || 'draft'
    hasSubmittedHistory.value=Boolean(application?.submittedAt||application?.reviewedAt||application?.withdrawnAt||application?.status==='rejected'||application?.status==='approved'||application?.status==='reviewing')
    applicationVersion.value=application?.version||0
    events.value = []
    if (application?.submittedAt) events.value.push({status:'reviewing',action:'提交入驻申请',actor:'申请人',opinion:'',at:new Date(application.submittedAt).toLocaleString('zh-CN',{hour12:false})})
    if (application?.reviewedAt && ['approved','rejected'].includes(application.status)) events.value.unshift({status:application.status,action:application.status==='approved'?'审核通过':'审核驳回',actor:'园区运营',opinion:application.reason||'',at:new Date(application.reviewedAt).toLocaleString('zh-CN',{hour12:false})})
    if(application?.withdrawnAt&&application.status==='draft')events.value.unshift({status:'draft',action:'撤回入驻申请',actor:'申请人',opinion:'资料已保留，可修改后重新提交',at:new Date(application.withdrawnAt).toLocaleString('zh-CN',{hour12:false})})
    if(application){const item=applicationItem(application);const index=applications.value.findIndex(item=>item.id===application.id);if(index<0)applications.value.unshift(item);else applications.value[index]=item}
  }

  function applicationItem(application:CloudApplication):DemoApplication {
    const d={...emptyDraft(),...application.draft}
    return {id:application.id,supplierId:application.supplierId,draft:copy(d),maxStep:application.status==='draft'?Number(d.formStep)||1:5,status:application.status,events:[],entityVerified:Boolean(d.entityName&&d.creditCode),updatedAt:application.reviewedAt||application.submittedAt||application.updatedAt||application.createdAt||''}
  }
  function applyCloudApplication(application:CloudApplication|null){
    activeId.value=application?.id||''
    replaceCloudDraft(application?.draft)
    for(const [key,flag] of Object.entries({license:'licenseUploaded',idFront:'idFront',idBack:'idBack',bank:'bankUploaded',coop:'coopUploaded',split:'splitUploaded'}) as [string,'licenseUploaded'|'idFront'|'idBack'|'bankUploaded'|'coopUploaded'|'splitUploaded'][])draft.value[flag]=Boolean(draft.value.documents?.[key]?.source)
    entityVerified.value=validateEntityGate().length===0
    maxStep.value=entityVerified.value?Math.max(1,Math.min(5,Number(draft.value.formStep)||1)):1
    if(application&&application.status!=='draft')maxStep.value=5
    syncApplication(application);ready.value=true;savedAt.value=null
  }
  function clearCloudState() {
    generation++; clearTimeout(saveTimer); loadPromise=null
    loadedUserId=''; ready.value=false; loading.value=false; saving.value=false; cloudError.value=''
    replaceCloudDraft()
    maxStep.value=1; status.value='draft'; events.value=[]; applications.value=[]; activeId.value=''; entityVerified.value=false; savedAt.value=null;applicationVersion.value=0;hasSubmittedHistory.value=false
  }

  async function loadCloud(force=false): Promise<void> {
    if (!uatMode) return
    if (!session.loaded) await session.refresh()
    const userId=session.user?.id
    if (!userId) { clearCloudState(); return }
    if (loadedUserId!==userId) { clearCloudState(); loadedUserId=userId }
    if (ready.value&&!force) return
    if (loadPromise) return loadPromise
    const epoch=generation; loading.value=true; cloudError.value=''
    loadPromise=Promise.all([
      sharedRequest<{applications:CloudApplication[];activeApplicationId?:string}>('/me/applications'),
      sharedRequest<{id:string;name:string}[]>('/parks'),
    ]).then(([result,availableParks])=>{
      if(epoch!==generation||session.user?.id!==userId)return
      applications.value=result.applications.map(applicationItem);parks.value=availableParks
      const selected=result.applications.find(item=>item.id===(activeId.value||result.activeApplicationId))||result.applications[0]||null
      applyCloudApplication(selected)
    }).catch(error=>{if(epoch===generation)cloudError.value=error instanceof Error?error.message:'入驻资料读取失败';throw error})
      .finally(()=>{if(epoch===generation){loading.value=false;loadPromise=null}})
    return loadPromise
  }

  async function refreshApplication() {
    if(!uatMode||!activeId.value)return
    const userId=session.user?.id,epoch=generation,applicationId=activeId.value
    const result=await sharedRequest<{application:CloudApplication|null}>(`/me/application?applicationId=${encodeURIComponent(applicationId)}`)
    if(epoch===generation&&userId===session.user?.id&&applicationId===activeId.value)syncApplication(result.application)
  }

  async function withdrawApplication(){
    if(!uatMode||status.value!=='reviewing')throw new Error('当前申请不可撤回')
    const epoch=generation,userId=session.user?.id,applicationId=activeId.value
    saving.value=true
    try{
      const result=await sharedRequest<{application:CloudApplication}>('/me/application/withdraw',{method:'POST',body:JSON.stringify({expectedUserId:userId,applicationId,version:applicationVersion.value})})
      if(epoch===generation&&userId===session.user?.id&&applicationId===activeId.value)syncApplication(result.application)
    }finally{if(epoch===generation)saving.value=false}
  }

  if(uatMode)watch(()=>session.user?.id,(next,previous)=>{if(next!==previous)clearCloudState()})

  const entityLabel = computed(() => {
    const map: Record<EntityType, string> = {
      personal: '个人',
      individual: '个体工商户',
      enterprise: '企业',
    }
    return map[draft.value.entityType]
  })

  const supplierLabel = computed(
    () => SUPPLIER_TYPES.find((t) => t.id === draft.value.supplierType)?.label ?? '服务商',
  )

  const CERT_LABEL: Record<CertType, string> = {
    business_license: '营业执照',
    individual_license: '个体工商户营业执照',
    id_card: '身份证',
  }

  const certLabel = computed(() =>
    draft.value.certType ? CERT_LABEL[draft.value.certType] : '—',
  )

  function defaultCertType(t: EntityType): CertType {
    if (t === 'enterprise') return 'business_license'
    if (t === 'individual') return 'individual_license'
    return 'id_card'
  }

  function setEntityType(t: EntityType) {
    draft.value.entityType = t
    draft.value.certType = defaultCertType(t)
    entityVerified.value = false
    persist()
  }

  /** 进入填写流程前：证件类型 + 企业名称 + 识别码 三项核验 */
  function validateEntityGate(): string[] {
    const d = draft.value
    const errs: string[] = []
    if (!d.entityType) errs.push('请选择经营主体类型')
    if (!d.certType) errs.push('请确认证件类型')
    if (d.certType && d.certType !== defaultCertType(d.entityType)) {
      errs.push(`证件类型与主体不一致（当前主体应为「${CERT_LABEL[defaultCertType(d.entityType)]}」）`)
    }
    const name = d.entityName.trim()
    if (!name) {
      errs.push(d.entityType === 'personal' ? '请填写姓名' : '请填写企业名称')
    } else if (d.entityType !== 'personal' && name.length < 4) {
      errs.push('企业名称至少 4 个字')
    } else if (d.entityType === 'personal' && name.length < 2) {
      errs.push('姓名至少 2 个字')
    }

    const code = d.creditCode.trim().toUpperCase()
    if (!code) {
      errs.push(
        d.entityType === 'personal' ? '请填写身份证号' : '请填写统一社会信用代码（识别码）',
      )
    } else if (d.entityType === 'personal') {
      if (!/^\d{17}[\dX]$/.test(code)) errs.push('身份证号格式不正确（18 位）')
    } else if (d.entityType === 'individual' ? !/^(?:[0-9A-Z]{18}|\d{15})$/.test(code) : !/^[0-9A-Z]{18}$/.test(code)) {
      errs.push(d.entityType === 'individual' ? '个体工商户证件号须为 15 位数字或 18 位统一社会信用代码' : '统一社会信用代码须为 18 位数字或大写字母')
    }
    return errs
  }

  /** 主体核验通过后写入并允许进入 step1 */
  function confirmEntityGate(): boolean {
    const errs = validateEntityGate()
    if (errs.length) return false
    draft.value.creditCode = draft.value.creditCode.trim().toUpperCase()
    draft.value.entityName = draft.value.entityName.trim()
    if (draft.value.entityType !== 'personal' && !draft.value.legalPerson) {
      // 预填法人字段名，待 step2 身份证读取覆盖
      draft.value.legalPerson = ''
    }
    draft.value.licenseNo = draft.value.creditCode
    if(!uatMode)draft.value.mobile = draft.value.mobile || '13800008000'
    entityVerified.value = true
    persist()
    markStep(1)
    return true
  }

  function persist() {
    if (uatMode) {
      if(!ready.value||!session.user||['reviewing','approved'].includes(status.value))return
      clearTimeout(saveTimer)
      saveTimer=setTimeout(()=>{void saveDraft().catch(()=>{})},500)
      return
    }
    const item: DemoApplication = {
      id: activeId.value, draft: copy(draft.value), maxStep: maxStep.value,
      status: status.value, events: copy(events.value), entityVerified: entityVerified.value,
      updatedAt: new Date().toISOString(),
    }
    const index = applications.value.findIndex((application) => application.id === activeId.value)
    if (index >= 0) applications.value[index] = item
    else applications.value.unshift(item)
    localStorage.setItem(COLLECTION_KEY, JSON.stringify({ activeId: activeId.value, items: applications.value }))
    localStorage.setItem(STORAGE_KEY, JSON.stringify(draft.value))
    localStorage.setItem(FLOW_KEY, JSON.stringify({ status: status.value, maxStep: maxStep.value, events: events.value, entityVerified: entityVerified.value }))
    savedAt.value = new Date().toLocaleTimeString('zh-CN', { hour12: false })
  }

  async function saveDraft() {
    if(!uatMode){persist();return}
    clearTimeout(saveTimer)
    if(!ready.value)await loadCloud()
    const userId=session.user?.id,epoch=generation,applicationId=activeId.value
    if(!userId||loadedUserId!==userId)throw new Error('请先登录后再保存')
    if(['reviewing','approved'].includes(status.value))return
    if(!applicationId)throw new Error('请先选择入驻类型，创建申请')
    const snapshot=copy({...draft.value,formStep:Math.min(5,maxStep.value)})
    const task=saveQueue.catch(()=>{}).then(async()=>{
      if(epoch!==generation||session.user?.id!==userId||applicationId!==activeId.value)throw new Error('申请已变化，请重新读取资料')
      saving.value=true;cloudError.value=''
      try{
        const result=await sharedRequest<{application:CloudApplication}>(`/me/applications/${encodeURIComponent(applicationId)}/draft`,{method:'PUT',body:JSON.stringify({expectedUserId:userId,draft:snapshot,version:applicationVersion.value})})
        if(epoch!==generation||session.user?.id!==userId||applicationId!==activeId.value)return
        syncApplication(result.application);savedAt.value=new Date().toLocaleTimeString('zh-CN',{hour12:false})
      }catch(error){if(epoch===generation)cloudError.value=error instanceof Error?error.message:'资料保存失败';throw error}
      finally{if(epoch===generation)saving.value=false}
    })
    saveQueue=task
    return task
  }

  async function resetDraft() {
    if(uatMode){
      if(status.value!=='draft')throw new Error('已提交的申请保留审核记录，请修改资料后重新提交')
      replaceCloudDraft({supplierType:draft.value.supplierType});maxStep.value=1;entityVerified.value=false
      await saveDraft();savedAt.value=null;return
    }
    applications.value = applications.value.filter((application) => application.id !== activeId.value)
    const next = applications.value.find((application) => application.status === 'approved') || applications.value[0]
    if (next) await selectApplication(next.id)
    else {
      activeId.value = crypto.randomUUID()
      draft.value = emptyDraft()
      maxStep.value = 1
      status.value = 'draft'
      events.value = []
      entityVerified.value = false
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(FLOW_KEY)
      localStorage.setItem(COLLECTION_KEY, JSON.stringify({ activeId: '', items: [] }))
    }
    savedAt.value = null
  }

  // An untouched application has no business data to preserve. Keep every
  // non-default field (including entity selection) and every review history.
  function isEmptyDraft() {
    const current=draft.value as unknown as Record<string,unknown>
    const defaults=emptyDraft() as unknown as Record<string,unknown>
    return Object.keys(current).every(key=>{
      if(key==='supplierType')return true
      if(key==='formStep')return !current[key]||current[key]===1
      if(key==='parkId')return !current[key]
      if(key==='documents')return !current[key]||Object.keys(current[key] as object).length===0
      return JSON.stringify(current[key])===JSON.stringify(defaults[key])
    })
  }

  async function discardEmptyDraft() {
    if(!uatMode||!activeId.value||status.value!=='draft'||hasSubmittedHistory.value||!isEmptyDraft())return false
    const applicationId=activeId.value,userId=session.user?.id,epoch=generation
    clearTimeout(saveTimer)
    await saveQueue
    if(epoch!==generation||session.user?.id!==userId||activeId.value!==applicationId)throw new Error('申请已变化，请重新读取资料')
    if(status.value!=='draft'||hasSubmittedHistory.value||!isEmptyDraft())return false
    if(!userId||loadedUserId!==userId)throw new Error('请先登录后再操作')
    const result=await sharedRequest<{archived:boolean;applicationId:string;user:{currentApplicationId?:string}}>(`/me/applications/${encodeURIComponent(applicationId)}`,{method:'DELETE',body:JSON.stringify({expectedUserId:userId,version:applicationVersion.value})})
    if(epoch!==generation||session.user?.id!==userId||applicationId!==activeId.value)throw new Error('申请已变化，请重新读取资料')
    if(!result.archived||result.applicationId!==applicationId)throw new Error('退出入驻失败，请重试')
    generation++;loadPromise=null
    applications.value=applications.value.filter(item=>item.id!==applicationId)
    if(session.user)session.user.currentApplicationId=result.user?.currentApplicationId
    applyCloudApplication(null)
    await loadCloud(true)
    return true
  }

  async function createApplication(supplierType:SupplierType='procurement') {
    if(uatMode){
      if(!ready.value)await loadCloud()
      if(activeId.value&&['draft','rejected'].includes(status.value))await saveDraft()
      const userId=session.user?.id,epoch=generation
      const result=await sharedRequest<{application:CloudApplication}>('/me/applications',{method:'POST',body:JSON.stringify({expectedUserId:userId,supplierType})})
      if(userId!==session.user?.id||epoch!==generation)throw new Error('账号已变化，请重新读取申请')
      generation++;clearTimeout(saveTimer);loadPromise=null;applyCloudApplication(result.application)
      return
    }
    if (entityVerified.value || draft.value.entityName || status.value !== 'draft') persist()
    activeId.value = crypto.randomUUID()
    draft.value = emptyDraft()
    maxStep.value = 1
    status.value = 'draft'
    events.value = []
    entityVerified.value = false
    // Persist the new active subject immediately so refresh cannot reopen the
    // previously approved supplier while the user is starting an application.
    persist()
  }

  async function selectApplication(id: string) {
    if(uatMode){
      if(!ready.value)await loadCloud()
      if(id===activeId.value)return true
      if(activeId.value&&['draft','rejected'].includes(status.value))await saveDraft()
      const userId=session.user?.id,epoch=generation
      const result=await sharedRequest<{application:CloudApplication}>('/me/application/select',{method:'POST',body:JSON.stringify({expectedUserId:userId,applicationId:id})})
      if(userId!==session.user?.id||epoch!==generation)throw new Error('账号已变化，请重新读取申请')
      generation++;clearTimeout(saveTimer);loadPromise=null;applyCloudApplication(result.application)
      return true
    }
    if (id === activeId.value) { persist(); return true }
    persist()
    const item = applications.value.find((application) => application.id === id)
    if (!item) return false
    activeId.value = id
    draft.value = { ...emptyDraft(), ...copy(item.draft) }
    maxStep.value = item.maxStep
    status.value = item.status
    events.value = copy(item.events)
    entityVerified.value = item.entityVerified
    if (status.value === 'approved' && (!entityVerified.value || !draft.value.entityName.trim() || !draft.value.creditCode.trim())) {
      status.value = 'draft'
      entityVerified.value = false
      maxStep.value = 1
    }
    persist()
    return true
  }

  function addEvent(next: OnboardingStatus, action: string, actor: string, opinion = '') {
    status.value = next
    events.value.unshift({ status: next, action, actor, opinion, at: new Date().toLocaleString('zh-CN', { hour12: false }) })
    persist()
  }

  async function submit() {
    if (status.value !== 'draft' && status.value !== 'rejected') return false
    if (validateStep(5).length) return false
    if(uatMode){
      await saveDraft()
      saving.value=true;cloudError.value=''
      const epoch=generation,userId=session.user?.id,applicationId=activeId.value
      try{
        const result=await sharedRequest<{application:CloudApplication}>('/me/application',{method:'POST',body:JSON.stringify({expectedUserId:userId,applicationId,version:applicationVersion.value,draft:copy(draft.value)})})
        if(epoch!==generation||userId!==session.user?.id)return false
        syncApplication(result.application);return true
      }catch(error){if(epoch===generation)cloudError.value=error instanceof Error?error.message:'申请提交失败';throw error}
      finally{if(epoch===generation)saving.value=false}
    }
    addEvent('reviewing', status.value === 'rejected' ? '重新提交入驻申请' : '提交入驻申请', '申请人')
    return true
  }

  function simulateReview(result: 'rejected' | 'approved') {
    if(uatMode)return
    if (status.value !== 'reviewing') return
    addEvent(result, result === 'approved' ? '审核通过' : '审核驳回', '园区运营 · 演示', result === 'rejected' ? '请补充近 12 个月服务交付证明，并核对账户信息。' : '资料核验通过')
  }

  function fillDemoLicense(target?: OnboardingDraft) {
    const d = target || draft.value
    if(!uatMode)d.licenseUploaded = true
    d.entityName = d.entityName || '万联易达航空物流地面综合服务（郑州）有限公司'
    d.creditCode = d.creditCode || '91310000MA1FL8X21C'
    d.licenseNo = d.creditCode
    d.legalPerson = d.legalPerson || '周启明'
    d.licenseLegalPerson = d.licenseLegalPerson || '周启明'
    d.regCapital = d.regCapital || '500万元人民币'
    d.enterpriseType = d.enterpriseType || '有限责任公司'
    d.foundDate = d.foundDate || '2015/06/18'
    d.issueDate = d.issueDate || '2015/06/18'
    d.validFrom = d.validFrom || '2015/06/18'
    d.validTo = d.validTo || '2045/06/18'
    d.validForever = false
    d.regAddress = d.regAddress || '上海市浦东新区临港新片区环湖西一路 888 号'
    d.businessScope =
      d.businessScope || '企业管理咨询；信息技术咨询服务；人力资源服务；会议及展览服务。'
    persist()
  }

  function fillDemoId(target?: OnboardingDraft) {
    const d = target || draft.value
    if(!uatMode){d.idFront = true;d.idBack = true}
    d.legalPerson = d.legalPerson || '周启明'
    d.idNo = d.idNo || '310115199001011234'
    d.idGender = d.idGender || '男'
    d.idEthnic = d.idEthnic || '汉族'
    d.idBirth = d.idBirth || '1990/01/01'
    d.idAuthority = d.idAuthority || '上海市公安局浦东分局'
    d.idValidFrom = d.idValidFrom || '2016/06/18'
    d.idValidTo = d.idValidTo || '2045/06/18'
    d.idAddress = d.idAddress || '上海市浦东新区临港新片区环湖西一路 888 号'
    persist()
  }

  function fillDemoBank(target?: OnboardingDraft) {
    const d = target || draft.value
    if(!uatMode)d.bankUploaded = true
    d.accountName = d.accountName || d.entityName || '万联易达航空物流地面综合服务（郑州）有限公司'
    d.bankName = d.bankName || '中国工商银行'
    d.bankBranch = d.bankBranch || '上海临港新片区支行'
    d.bankAccount = d.bankAccount || '1001 2345 0900 8888 666'
    persist()
  }

  function fillDemoInfo(target?: OnboardingDraft) {
    const d = target || draft.value
    d.park = d.park || '上海临港新片区智能制造产业园'
    d.serviceName = d.serviceName || '临港企服'
    d.industry = d.industry || '信息技术与软件服务'
    d.mobile = d.mobile || '13800008000'
    d.contactName = d.contactName || '周启明'
    d.contactMobile = d.contactMobile || '13800008000'
    d.contactTitle = d.contactTitle || '市场负责人'
    d.email = d.email || 'service@example.com'
    persist()
  }

  function fillDemoProducts(target?: OnboardingDraft) {
    const d = target || draft.value
    if (d.supplierType === 'procurement') {
      if (!d.businessCategories.length) d.businessCategories = ['个人防护 / 头部防护 / 安全帽']
      if (!d.warehouseAddresses.length) d.warehouseAddresses = [{ id: crypto.randomUUID(), province: '上海市', city: '上海市', district: '浦东新区', detail: '临港新片区示例仓库' }]
      if (d.engineerCount === null) d.engineerCount = 5
      if (d.vehicleCount === null) d.vehicleCount = 3
      if (!d.brands.length) d.brands = [{ id: crypto.randomUUID(), name: '3M', english: '3M', initial: 'M', nature: '一级代理商', areas: ['上海市'], document: '', documentName: '演示样例-代理授权证明.pdf', validFrom: '2020-01-01', validTo: '', forever: true }]
      persist()
      return
    }
    if (!d.serviceCities.length) d.serviceCities = ['上海市 / 上海市', '江苏省 / 苏州市']
    if (!d.skills.length) d.skills = ['RPA 开发', '企业注册']
    d.caseDesc =
      d.caseDesc ||
      '为临港智能制造园区 30+ 家企业提供 IT 运维与 RPA 流程自动化，平均节省人力 40%；负责年度财税顾问与高新技术企业申报。'
    d.merchantIntro = d.merchantIntro || '面向园区企业提供信息技术咨询、流程自动化与经营支持服务。'
    d.employeeScale = d.employeeScale || '20-99人'
    d.extraCerts = d.extraCerts || 'certs.zip'
    persist()
  }

  function fillDemoAgreement(target?: OnboardingDraft) {
    const d = target || draft.value
    if(!uatMode)d.coopUploaded = true
    d.coopFileName = d.coopFileName || '演示样例-服务商入驻合作协议.pdf'
    if(!uatMode)d.splitUploaded = true
    d.splitFileName = d.splitFileName || '演示样例-支付分账协议.pdf'
    persist()
  }

  function fillDemoAll() {
    if (!d_hasEntity()) {
      draft.value.entityName = draft.value.entityName || '万联易达航空物流地面综合服务（郑州）有限公司'
      draft.value.creditCode = draft.value.creditCode || '91310000MA1FL8X21C'
      draft.value.certType = draft.value.certType || 'business_license'
    }
    entityVerified.value = true
    fillDemoInfo()
    fillDemoLicense()
    fillDemoId()
    fillDemoBank()
    fillDemoProducts()
    fillDemoAgreement()
    markStep(5)
    persist()
  }

  function d_hasEntity() {
    return Boolean(draft.value.entityName && draft.value.creditCode)
  }

  function fillDemoStep(n: number, target?: OnboardingDraft) {
    if (n === 1) fillDemoInfo(target)
    if (n === 2) {
      fillDemoLicense(target)
      fillDemoId(target)
      fillDemoBank(target)
    }
    if (n === 3) fillDemoProducts(target)
    if (n === 4) fillDemoAgreement(target)
    if (n === 5) { if (!target || target === draft.value) fillDemoAll(); else for (let i = 1; i <= 4; i++) fillDemoStep(i, target) }
  }

  function validateStep(step: number, target?: OnboardingDraft): string[] {
    const d = target || draft.value
    const errs: string[] = []
    if (step === 1) {
      // 主体三项已在 /onboarding/entity 核验，此处不再重复；仅校验本步表单
      const gate = target && target !== draft.value ? [] : validateEntityGate()
      if (gate.length) errs.push(...gate)
      if (!d.park) errs.push('请选择申请入驻园区')
      if (!d.serviceName.trim()) errs.push('请填写服务商名称')
      if (!d.industry) errs.push('请选择所属行业')
      if (!/^1\d{10}$/.test(d.mobile.trim())) errs.push('注册手机号格式不正确')
      if (!d.contactName.trim()) errs.push('请填写联系人姓名')
      if (!/^1\d{10}$/.test(d.contactMobile.trim())) errs.push('请填写正确的联系人手机号')
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) errs.push('请填写正确邮箱')
    }
    if (step === 2) {
      if(uatMode){
        if(d.entityType!=='personal'&&!d.documents?.license?.source)errs.push('请上传营业执照')
        if(!d.documents?.idFront?.source||!d.documents?.idBack?.source)errs.push('请上传法人身份证正反面')
      }
      if (d.entityType !== 'personal' && !d.licenseUploaded) errs.push('请上传营业执照')
      if (d.entityType !== 'personal' && !d.licenseLegalPerson.trim()) errs.push('请填写营业执照法人姓名')
      if (!d.legalPerson.trim()) errs.push(d.entityType === 'personal' ? '请填写本人姓名' : '请填写身份证姓名')
      if (!d.idFront || !d.idBack) errs.push('请上传法人身份证正反面')
      if (!d.idNo.trim()) errs.push('请填写法人证件号码')
      if (!d.accountName.trim()) errs.push('请填写账户名称')
      if (!d.bankName.trim()) errs.push('请填写开户银行')
      if (!d.bankBranch.trim()) errs.push('请填写开户支行')
      if (!d.bankAccount.trim()) errs.push('请填写账号')
      if (d.accountName.trim() && d.accountName.trim() !== d.entityName.trim()) errs.push('账户名称须与主体名称一致')
      if (d.entityType !== 'personal' && d.licenseLegalPerson.trim() && d.legalPerson.trim() && d.licenseLegalPerson.trim() !== d.legalPerson.trim()) errs.push('营业执照法人姓名须与身份证姓名一致')
    }
    if (step === 3) {
      if (d.supplierType === 'procurement' && !d.businessCategories?.length) errs.push('请选择主营类目')
      if (d.supplierType === 'procurement' && !d.brands?.length) errs.push('请添加品牌信息')
      if (d.supplierType === 'procurement') {
        if(uatMode&&(d.brands||[]).some(brand=>!brand.document))errs.push('请上传品牌授权证明')
        for (const [i, w] of (d.warehouseAddresses || []).entries()) {
          if ([w.province, w.city, w.district, w.detail].some(v => v.trim()) && [w.province, w.city, w.district, w.detail].some(v => !v.trim())) errs.push(`仓库地址 ${i + 1}：请完整填写省、市、区县和详细地址`)
        }
      } else {
      if (!d.serviceCities.length) errs.push('请至少选择 1 个服务范围城市')
      if (d.skills.length > 3) errs.push('擅长领域最多 3 个')
      if (!d.skills.length) errs.push('请填写至少 1 个擅长领域')
      if (d.entityType !== 'personal' && !d.employeeScale) errs.push('请选择员工规模')
      if (!d.merchantIntro.trim()) errs.push('请填写商户介绍')
      if (d.merchantIntro.length > 5000) errs.push('商户介绍不能超过 5000 字')
      }
    }
    if (step === 4) {
      if(uatMode&&!d.documents?.coop?.source)errs.push('请上传《服务商入驻合作协议》')
      if(uatMode&&!d.documents?.split?.source)errs.push('请上传《支付分账协议》')
      if (!d.coopUploaded) errs.push('请上传《服务商入驻合作协议》')
      if (!d.splitUploaded) errs.push('请上传《支付分账协议》')
    }
    if (step === 5) {
      for (let s = 1; s <= 4; s++) {
        const e = validateStep(s, target)
        if (e.length) errs.push(`第 ${s} 步：${e[0]}`)
      }
    }
    return errs
  }

  function markStep(n: number) {
    if (n > maxStep.value) maxStep.value = n
    persist()
  }

  return {
    ready, loading, saving, cloudError, parks, loadCloud, refreshApplication, ownerId, applicationVersion, withdrawApplication,
    draft,
    applications,
    activeId,
    maxStep,
    savedAt,
    status,
    events,
    entityVerified,
    entityLabel,
    supplierLabel,
    certLabel,
    defaultCertType,
    setEntityType,
    validateEntityGate,
    confirmEntityGate,
    persist,
    saveDraft,
    resetDraft,
    discardEmptyDraft,
    createApplication,
    selectApplication,
    submit,
    simulateReview,
    fillDemoLicense,
    fillDemoId,
    fillDemoBank,
    fillDemoInfo,
    fillDemoProducts,
    fillDemoAgreement,
    fillDemoAll,
    fillDemoStep,
    validateStep,
    markStep,
  }
})
