<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Building,
  BadgeCheck,
  ScanLine,
  CircleAlert,
  Handshake,
  FileSignature,
  ClipboardList,
  Eye,
  Download,
  Tag,
} from 'lucide-vue-next'
import {
  ElButton,
  ElCascader,
  ElCheckbox,
  ElDatePicker,
  ElInput,
  ElMessage,
  ElOption,
  ElSelect,
  ElTag,
} from 'element-plus'
import { useFittingTags } from '@/composables/useFittingTags'
import { useOnboardingStore } from '@/stores/onboarding'
import { useMerchantChangeStore } from '@/stores/merchantChange'
import { useSessionStore } from '@/stores/session'
import { saveDemoDocument } from '@/utils/demoMedia'
import { uatMode } from '@/api/uat'
import MerchantDocuments from '@/components/onboarding/MerchantDocuments.vue'
import { useAcceptanceStore } from '@/stores/acceptance'
import OnboardingShell from '@/components/onboarding/OnboardingShell.vue'
import UploadCard from '@/components/onboarding/UploadCard.vue'
import FilePreview from '@/components/onboarding/FilePreview.vue'
import ProcurementBusiness from '@/components/onboarding/ProcurementBusiness.vue'

const props = defineProps<{ changeMode?: boolean }>()
const route = useRoute()
const router = useRouter()
const ob = useOnboardingStore()
const acc = useAcceptanceStore()
const change = useMerchantChangeStore()
const session=useSessionStore()
const initialScope=session.supplierScope
watch(()=>session.supplierScope, scope=>{if(props.changeMode && uatMode && scope!==initialScope){ElMessage.warning('供应商已切换，请重新打开商户档案');void router.replace('/merchant')}})
function onDraftChange(){if(!props.changeMode)ob.persist()}
if (props.changeMode && !change.current() && !uatMode) void change.start()
const d = props.changeMode ? (change.current()?.draft || ob.draft) : ob.draft
const uploads=ref(0)
const documentFlags={license:'licenseUploaded',idFront:'idFront',idBack:'idBack',bank:'bankUploaded',coop:'coopUploaded',split:'splitUploaded'} as const
async function saveDocument(key: string, file?: File) {
  if (!file) return
  const ownerId=ob.ownerId,applicationId=ob.activeId,scope=session.supplierScope
  uploads.value++
  try {
    const source = await saveDemoDocument(file)
    if(uatMode&&(ownerId!==ob.ownerId||applicationId!==ob.activeId||scope!==session.supplierScope))throw new Error('账号或申请已变化，请重新上传')
    d.documents = { ...d.documents, [key]: { source, name: file.name } }
    if (key === 'extra') d.extraCerts = file.name
    if (key === 'coop') d.coopFileName = file.name
    if (key === 'split') d.splitFileName = file.name
    const flag=documentFlags[key as keyof typeof documentFlags]
    if(flag)d[flag]=true
    if(props.changeMode) await change.save(step.value); else if(uatMode)await ob.saveDraft();else onDraftChange()
  } catch(error) { if(uatMode)throw error;ElMessage.error('文件保存失败，请重新上传') }
  finally{uploads.value--}
}
function removeDocument(key: string) {
  if (d.documents) delete d.documents[key]
  if (key === 'coop') d.coopFileName = ''
  if (key === 'split') d.splitFileName = ''
  if (key === 'extra') d.extraCerts = ''
  const flag=documentFlags[key as keyof typeof documentFlags]
  if(flag)d[flag]=false
  onDraftChange()
}

const step = computed(() => Math.min(5, Math.max(1, (props.changeMode ? change.current()?.step : Number(route.params.n)) || 1)))
const errors = ref<string[]>([])
const regionField = ref<HTMLElement | null>(null)
const regionTagLimit = useFittingTags(regionField, () => d.serviceCities)
const preview = ref({ open: false, title: '', fileName: '', kind: 'image' as 'image' | 'pdf' | 'text', src: '' })

function openPreview(title: string, fileName: string, kind: 'image' | 'pdf' | 'text' = 'image', src = '') {
  preview.value = { open: true, title, fileName, kind: src ? (/\.pdf$/i.test(fileName) ? 'pdf' : 'image') : kind, src }
}

function downloadDemoTemplate(name: string) {
  const content = `${name}\n\n演示模板占位文件。正式协议正文由业务方配置，当前文件仅用于前端流程演示。\n`
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${name}-演示模板.txt`
  link.click()
  URL.revokeObjectURL(url)
}

function demoFill(n: number) {
  if(props.changeMode && uatMode){ElMessage.warning('档案变更请填写实际资料');return}
  ob.fillDemoStep(n, d)
  ElMessage.success(n === 5 ? '演示数据已填满，请核对后提交' : `第 ${n} 步演示数据已填入`)
  errors.value = []
}

watch(d, () => {
  if (errors.value.length) errors.value = ob.validateStep(step.value, d)
}, { deep: true })

watch(
  step,
  (n) => {
    errors.value = []
    if (props.changeMode) {
      if (change.current()?.status === 'reviewing') router.replace('/merchant')
      nextTick(() => document.querySelector('.shell-main')?.scrollTo({ top: 0 }))
      return
    }
    if (!ob.entityVerified) {
      router.replace('/onboarding/entity')
      return
    }
    if (ob.status === 'reviewing' || ob.status === 'approved') {
      router.replace('/onboarding/progress')
      return
    }
    if (n > ob.maxStep) {
      router.replace(`/onboarding/step/${ob.maxStep}`)
      return
    }
    ob.markStep(n)
  },
  { immediate: true },
)

const demoParks = [
  '上海临港新片区智能制造产业园',
  '上海临港新片区滴水湖金融湾',
  '郑州航空港经济综合实验区',
]
const parks=computed(()=>uatMode?ob.parks.map(park=>park.name):demoParks)
function selectPark(){d.parkId=ob.parks.find(park=>park.name===d.park)?.id;onDraftChange()}

const industries = [
  '信息技术与软件服务',
  '人力资源与灵活用工',
  '财税与法务咨询',
  '物流与供应链',
  '检测认证与合规',
  '营销与设计服务',
]

// 前端演示数据；正式省市树由 PRD 附录 A 指定的中台地区接口提供。
const regionOptions = [
  { value: '上海市', label: '上海市', children: [{ value: '上海市', label: '上海市' }] },
  { value: '北京市', label: '北京市', children: [{ value: '北京市', label: '北京市' }] },
  { value: '广东省', label: '广东省', children: [{ value: '深圳市', label: '深圳市' }, { value: '广州市', label: '广州市' }] },
  { value: '浙江省', label: '浙江省', children: [{ value: '杭州市', label: '杭州市' }] },
  { value: '河南省', label: '河南省', children: [{ value: '郑州市', label: '郑州市' }] },
  { value: '江苏省', label: '江苏省', children: [{ value: '苏州市', label: '苏州市' }] },
  { value: '四川省', label: '四川省', children: [{ value: '成都市', label: '成都市' }] },
]
const selectedRegions = computed(() => d.serviceCities.map(value => value.split(' / ')))
function onRegionChange(value: unknown) {
  d.serviceCities = (value as string[][]).map(path => path.join(' / '))
  onDraftChange()
}

const skillsPool = ['短视频剪辑', '企业注册', 'RPA 开发', '仓储配送', '薪税筹划', 'ISO 认证']

async function next() {
  if(uploads.value||ob.saving)return
  const errs = ob.validateStep(step.value, d)
  errors.value = errs
  if (errs.length) {
    if (step.value === 5) {
      const invalidStep = [1, 2, 3, 4].find(n => ob.validateStep(n, d).length)
      if (invalidStep) {
        if (props.changeMode) await change.save(invalidStep)
        else await router.push(`/onboarding/step/${invalidStep}`)
        await nextTick()
        errors.value = ob.validateStep(invalidStep, d)
      }
    }
    await nextTick()
    const firstError = errors.value[0]
    ElMessage.warning(firstError === '请上传品牌授权证明' ? '请编辑品牌并上传授权证明后继续' : firstError || '请检查并完善当前页面信息')
    requestAnimationFrame(() => document.querySelector('.field.has-error, .inline-error, .business-card .error')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
    return
  }
  if (props.changeMode) {
    try { if (step.value < 5) await change.save(step.value + 1)
    else if (await change.submit()) { ElMessage.success('变更已提交，等待运营审核'); await router.push('/merchant') } } catch(error) { ElMessage.error(error instanceof Error?error.message:'保存失败，请重试') }
    return
  }
  try {
  ob.markStep(Math.min(5,step.value + 1))
  if (step.value >= 5) {
    if (!await ob.submit()) return
    acc.setEntryStatus('pending')
    ElMessage.success('已提交，等待园区审核')
    router.push('/onboarding/progress')
    return
  }
  await ob.saveDraft()
  router.push(`/onboarding/step/${step.value + 1}`)
  }catch(error){ElMessage.error(error instanceof Error?error.message:'保存失败，请重试')}
}

function fieldError(message: string) {
  return errors.value.includes(message)
}


const meta = computed(() => {
  const map: Record<number, { title: string; subtitle: string; icon: typeof Building }> = {
    1: {
      title: '入驻信息',
      subtitle: '主体已核验通过。完善服务商基础信息与联系人，便于园区审核与后续联络。',
      icon: Building,
    },
    2: {
      title: '资质与证件',
      subtitle: '按证件分三段上传，识别结果可手动修改。',
      icon: BadgeCheck,
    },
    3: {
      title: '产品服务',
      subtitle: '填写商户介绍、服务范围和擅长业务领域。',
      icon: Handshake,
    },
    4: {
      title: '入驻协议',
      subtitle: '下载协议模板，上传两份盖章扫描件。',
      icon: FileSignature,
    },
    5: {
      title: '确认填报信息',
      subtitle: '请核对全部内容，提交后进入园区审核。',
      icon: ClipboardList,
    },
  }
  if (step.value === 3 && d.supplierType === 'procurement') return { ...map[3], title: '经营信息', subtitle: '填写主营类目、品牌、资质与仓储运营信息。' }
  return map[step.value]
})
</script>

<template>
  <OnboardingShell
    :step="step" :change-mode="changeMode"
    :title="changeMode ? `入驻信息变更 · ${meta.title}` : meta.title"
    :subtitle="meta.subtitle"
    :show-steps="true"
    :show-footer="true"
    :next-disabled="uploads > 0 || ob.saving"
    @next="next"
  >
    <template #header-actions><button class="card-demo" type="button" @click="demoFill(step)"><ScanLine :size="13" />{{ step === 5 ? '一键填满' : '演示填入' }}</button></template>
    <FilePreview
      v-model="preview.open"
      :title="preview.title"
      :file-name="preview.fileName"
      :kind="preview.kind"
      :src="preview.src"
    />

    <!-- ===== Step 1 入驻信息 ===== -->
    <div v-if="step === 1" class="step-layout">
      <section class="main-col">
        <div class="card">

          <div class="form-grid">
            <div class="field span-2" :class="{ 'has-error': fieldError('请选择申请入驻园区') }">
              <label>申请入驻园区 <em>*</em></label>
              <ElSelect v-model="d.park" :disabled="changeMode" filterable placeholder="搜索并选择园区" style="width: 100%" @change="selectPark">
                <ElOption v-for="p in parks" :key="p" :label="p" :value="p" />
              </ElSelect>
              <span v-if="fieldError('请选择申请入驻园区')" class="field-error">请选择申请入驻园区</span>
            </div>

            <div class="field span-2">
              <label>经营主体 <em>*</em> · 主体核验</label>
              <div class="entity-read">
                <div class="entity-read-info">
                  <strong>{{ d.entityName || '未填写名称' }}</strong>
                  <div class="entity-badges"><span class="entity-badge">{{ ob.entityLabel }}</span><span class="entity-badge neutral">{{ ob.certLabel }}</span></div>
                  <p>识别码：{{ d.creditCode || '—' }}</p>
                </div>
                <ElButton v-if="d.entityType === 'personal' && !changeMode" size="small" text type="primary" @click="router.push('/onboarding/entity')">
                  修改主体
                </ElButton>
                <span v-else class="field-help">{{ uatMode ? '已完成格式检查' : '已核验，主体信息不可修改' }}</span>
              </div>
            </div>

            <div class="field span-2">
              <label>入驻身份</label>
              <div class="identity-chip">
                <Handshake :size="16" />
                {{ ob.supplierLabel }}
              </div>
            </div>

            <div class="field span-2 section-label">
              <h3>{{ d.supplierType === 'procurement' ? '供应商信息' : '服务商信息' }}</h3>
            </div>

            <div class="field" :class="{ 'has-error': fieldError('请填写服务商名称') }">
              <label>{{ d.supplierType === 'procurement' ? '供应商名称' : '服务商名称' }} <em>*</em></label>
              <ElInput v-model="d.serviceName" placeholder="请填写对外展示名称" @change="onDraftChange" />
              <span v-if="fieldError('请填写服务商名称')" class="field-error">请填写服务商名称</span>
            </div>
            <div class="field" :class="{ 'has-error': fieldError('请选择所属行业') }">
              <label>所属行业 <em>*</em></label>
              <ElSelect v-model="d.industry" placeholder="请选择行业" style="width: 100%" @change="onDraftChange">
                <ElOption v-for="i in industries" :key="i" :label="i" :value="i" />
              </ElSelect>
              <span v-if="fieldError('请选择所属行业')" class="field-error">请选择所属行业</span>
            </div>
            <div class="field" :class="{ 'has-error': fieldError('注册手机号格式不正确') }">
              <label>{{ uatMode ? '登记手机号' : '注册手机号' }}</label>
              <ElInput v-model="d.mobile" :disabled="!uatMode" maxlength="11" @change="onDraftChange" />
              <span v-if="fieldError('注册手机号格式不正确')" class="field-error">请填写正确的 11 位手机号</span>
            </div>
            <div class="field" :class="{ 'has-error': fieldError('请填写联系人姓名') }">
              <label>联系人姓名 <em>*</em></label>
              <ElInput v-model="d.contactName" placeholder="请填写" @change="onDraftChange" />
              <span v-if="fieldError('请填写联系人姓名')" class="field-error">请填写联系人姓名</span>
            </div>
            <div class="field" :class="{ 'has-error': fieldError('请填写正确的联系人手机号') }">
              <label>联系人手机号 <em>*</em></label>
              <ElInput v-model="d.contactMobile" maxlength="11" placeholder="11 位手机号" @change="onDraftChange" />
              <span v-if="fieldError('请填写正确的联系人手机号')" class="field-error">请填写正确的联系人手机号</span>
            </div>

            <div class="field" :class="{ 'has-error': fieldError('请填写正确邮箱') }">
              <label>邮箱 <em>*</em></label>
              <ElInput v-model="d.email" placeholder="接收入驻结果通知" @change="onDraftChange" />
              <span v-if="fieldError('请填写正确邮箱')" class="field-error">请填写正确邮箱</span>
            </div>
          </div>
        </div>
      </section>

      <aside class="side-col">
        <div class="tip-card">
          <strong><CircleAlert :size="14" /> 本步说明</strong>
          <h4>本步怎么填？</h4>
          <p>请选择申请入驻园区，并填写服务商名称、所属行业、联系人信息与邮箱。</p>
        </div>
      </aside>
    </div>

    <!-- ===== Step 2 资质与账户 ===== -->
    <div v-else-if="step === 2" class="step-layout">
      <section class="main-col">
        <div class="card">

          <!-- 1 营业执照 -->
          <section v-if="d.entityType !== 'personal'" class="doc-block">
            <header class="doc-head">
              <div class="doc-title">
                <strong>营业执照</strong>
                <p>{{ uatMode ? '上传原件或扫描件，单个文件不超过 4MB' : '上传原件或扫描件，支持一键读取' }}</p>
              </div>
              <ElTag class="doc-state" :type="d.licenseUploaded ? 'success' : 'info'" :effect="d.licenseUploaded ? 'dark' : 'light'" size="small">
                {{ d.licenseUploaded ? '已上传' : '待上传' }}
              </ElTag>
            </header>
            <UploadCard :document="d.documents?.license" :upload-handler="uatMode ? (file: File) => saveDocument('license', file) : undefined"
              v-model="d.licenseUploaded"
              title="点击上传营业执照"
              hint="JPG / PNG / PDF"
              ocr-label="识别并回填"
              @ocr="ob.fillDemoLicense(d)"
              @preview="(u?: string, n?: string) => openPreview('营业执照', n || 'license-front.png', 'image', u || '')"
            @upload="(file?: File) => !uatMode && saveDocument('license', file)" @remove="removeDocument('license')" />
            <span v-if="fieldError('请上传营业执照')" class="field-error inline-error">请上传营业执照</span>
            <div class="fill-box">
              <div class="fill-box-head">
                <strong>识别信息</strong>
                <span>可手动修改</span>
              </div>
              <div class="form-grid">
                  <div class="field">
                    <label>企业名称 <em>*</em></label>
                    <ElInput v-model="d.entityName" disabled />
                  </div>
                  <div class="field">
                    <label>统一社会信用代码 <em>*</em></label>
                    <ElInput v-model="d.creditCode" disabled />
                  </div>
                  <div class="field" :class="{ 'has-error': fieldError('请填写营业执照法人姓名') || fieldError('营业执照法人姓名须与身份证姓名一致') }">
                    <label>法定代表人 <em>*</em></label>
                    <ElInput v-model="d.licenseLegalPerson" placeholder="请填写" @change="onDraftChange" />
                    <span v-if="fieldError('请填写营业执照法人姓名')" class="field-error">请填写营业执照法人姓名</span><span v-if="fieldError('营业执照法人姓名须与身份证姓名一致')" class="field-error">营业执照法人姓名须与身份证姓名一致</span>
                  </div>
                  <div class="field">
                    <label>注册资本</label>
                    <ElInput v-model="d.regCapital" placeholder="请填写" @change="onDraftChange" />
                  </div>
                  <div class="field">
                    <label>企业类型</label>
                    <ElInput v-model="d.enterpriseType" placeholder="请填写" @change="onDraftChange" />
                  </div>
                  <div class="field date-pair">
                    <div class="date-half">
                      <label>成立日期</label>
                      <ElDatePicker v-model="d.foundDate" type="date" format="YYYY/MM/DD" value-format="YYYY/MM/DD" :editable="false" placeholder="成立日期" @change="onDraftChange" />
                    </div>
                    <div class="date-half">
                      <label>发照日期</label>
                      <ElDatePicker v-model="d.issueDate" type="date" format="YYYY/MM/DD" value-format="YYYY/MM/DD" :editable="false" placeholder="发照日期" @change="onDraftChange" />
                    </div>
                  </div>
                  <div class="field span-2">
                    <label>营业期限 <em>*</em></label>
                    <div class="range-row">
                      <ElDatePicker v-model="d.validFrom" type="date" format="YYYY/MM/DD" value-format="YYYY/MM/DD" :editable="false" placeholder="开始日期" @change="onDraftChange" />
                      <span>至</span>
                      <ElDatePicker v-model="d.validTo" type="date" format="YYYY/MM/DD" value-format="YYYY/MM/DD" :editable="false" placeholder="结束日期" :disabled="d.validForever" @change="onDraftChange" />
                      <ElCheckbox v-model="d.validForever" @change="onDraftChange">长期有效</ElCheckbox>
                    </div>
                  </div>
                  <div class="field span-2">
                    <label>注册地址</label>
                    <ElInput v-model="d.regAddress" placeholder="请填写" @change="onDraftChange" />
                  </div>
                  <div class="field span-2">
                    <label>经营范围</label>
                    <ElInput v-model="d.businessScope" type="textarea" :rows="3" placeholder="选填" @change="onDraftChange" />
                  </div>
                </div>
              </div>
          </section>

          <!-- 2 法人身份证 -->
          <section class="doc-block">
            <header class="doc-head">
              <div class="doc-title">
                <strong>{{ d.entityType === 'personal' ? '本人身份证' : '法人身份证' }}</strong>
                <p>分人像面 / 国徽面上传，防止交叉</p>
              </div>
              <ElTag class="doc-state" :type="d.idFront && d.idBack ? 'success' : 'info'" :effect="d.idFront && d.idBack ? 'dark' : 'light'" size="small">
                {{ d.idFront && d.idBack ? '已上传' : '待上传' }}
              </ElTag>
            </header>
            <div class="id-pair">
              <UploadCard :document="d.documents?.idFront" :upload-handler="uatMode ? (file: File) => saveDocument('idFront', file) : undefined"
                v-model="d.idFront"
                title="人像面"
                hint="带照片一面"
                face="portrait"
                compact
                ocr-label="识别并回填"
                @ocr="ob.fillDemoId(d)"
                @preview="(u?: string, n?: string) => openPreview('身份证 · 人像面', n || 'id-portrait.png', 'image', u || '')"
              @upload="(file?: File) => !uatMode && saveDocument('idFront', file)" @remove="removeDocument('idFront')" />
              <UploadCard :document="d.documents?.idBack" :upload-handler="uatMode ? (file: File) => saveDocument('idBack', file) : undefined"
                v-model="d.idBack"
                title="国徽面"
                hint="带国徽一面"
                face="emblem"
                compact
                ocr-label="识别并回填"
                @ocr="ob.fillDemoId(d)"
                @preview="(u?: string, n?: string) => openPreview('身份证 · 国徽面', n || 'id-emblem.png', 'image', u || '')"
              @upload="(file?: File) => !uatMode && saveDocument('idBack', file)" @remove="removeDocument('idBack')" />
            </div>
            <span v-if="fieldError('请上传法人身份证正反面')" class="field-error inline-error">请上传法人身份证人像面和国徽面</span>
            <div class="fill-box">
              <div class="fill-box-head">
                <strong>识别信息</strong>
                <span>可手动修改</span>
              </div>
              <div class="form-grid">
                <div class="field" :class="{ 'has-error': fieldError('请填写本人姓名') || fieldError('请填写身份证姓名') }">
                  <label>{{ d.entityType === 'personal' ? '本人姓名' : '身份证姓名' }} <em>*</em></label>
                  <ElInput v-model="d.legalPerson" placeholder="与证件一致" @change="onDraftChange" />
                  <span v-if="fieldError('请填写本人姓名') || fieldError('请填写身份证姓名')" class="field-error">{{ d.entityType === 'personal' ? '请填写本人姓名' : '请填写身份证姓名' }}</span>
                </div>
                <div class="field" :class="{ 'has-error': fieldError('请填写法人证件号码') }">
                  <label>证件号码 <em>*</em></label>
                  <ElInput v-model="d.idNo" maxlength="18" placeholder="18 位身份证号" @change="onDraftChange" />
                  <span v-if="fieldError('请填写法人证件号码')" class="field-error">请填写法人证件号码</span>
                </div>
                <div class="field">
                  <label>性别</label>
                  <ElInput v-model="d.idGender" placeholder="选填" @change="onDraftChange" />
                </div>
                <div class="field">
                  <label>民族</label>
                  <ElInput v-model="d.idEthnic" placeholder="选填" @change="onDraftChange" />
                </div>
                <div class="field">
                  <label>出生日期</label>
                  <ElDatePicker v-model="d.idBirth" type="date" format="YYYY/MM/DD" value-format="YYYY/MM/DD" :editable="false" placeholder="出生日期" @change="onDraftChange" />
                </div>
                <div class="field">
                  <label>签发机关</label>
                  <ElInput v-model="d.idAuthority" placeholder="选填" @change="onDraftChange" />
                </div>
                <div class="field span-2">
                  <label>有效期</label>
                  <div class="range-row">
                    <ElDatePicker v-model="d.idValidFrom" type="date" format="YYYY/MM/DD" value-format="YYYY/MM/DD" :editable="false" placeholder="开始日期" @change="onDraftChange" />
                    <span>至</span>
                    <ElDatePicker v-model="d.idValidTo" type="date" format="YYYY/MM/DD" value-format="YYYY/MM/DD" :editable="false" placeholder="结束日期" @change="onDraftChange" />
                  </div>
                </div>
                <div class="field span-2">
                  <label>住址</label>
                  <ElInput v-model="d.idAddress" placeholder="选填" @change="onDraftChange" />
                </div>
              </div>
            </div>
          </section>

          <!-- 3 账户信息 -->
          <section class="doc-block">
            <header class="doc-head">
              <div class="doc-title">
                <strong>账户信息</strong>
                <p>可上传识别或手动填写账户信息</p>
              </div>
              <ElTag class="doc-state" :type="d.bankUploaded ? 'success' : 'info'" :effect="d.bankUploaded ? 'dark' : 'light'" size="small">
                {{ d.bankUploaded ? '已上传' : '待上传' }}
              </ElTag>
            </header>
            <UploadCard :document="d.documents?.bank" :upload-handler="uatMode ? (file: File) => saveDocument('bank', file) : undefined"
              v-model="d.bankUploaded"
              title="点击上传开户许可证 / 基本户"
              hint="JPG / PNG / PDF"
              ocr-label="识别并回填"
              @ocr="ob.fillDemoBank(d)"
              @preview="(u?: string, n?: string) => openPreview('开户许可 / 基本户', n || 'bank-license.png', 'image', u || '')"
            @upload="(file?: File) => !uatMode && saveDocument('bank', file)" @remove="removeDocument('bank')" />
            <div class="fill-box">
              <div class="fill-box-head">
                <strong>识别信息</strong>
                <span>可手动修改</span>
              </div>
              <div class="form-grid">
                  <div class="field" :class="{ 'has-error': fieldError('请填写账户名称') || fieldError('账户名称须与主体名称一致') }">
                    <label>账户名称 <em>*</em></label>
                    <ElInput v-model="d.accountName" placeholder="与企业名称一致的户名" @change="onDraftChange" />
                    <span v-if="fieldError('请填写账户名称')" class="field-error">请填写账户名称</span><span v-if="fieldError('账户名称须与主体名称一致')" class="field-error">账户名称须与主体名称一致</span>
                  </div>
                  <div class="field" :class="{ 'has-error': fieldError('请填写开户银行') }">
                    <label>开户银行 <em>*</em></label>
                    <ElInput v-model="d.bankName" placeholder="请填写开户银行" @change="onDraftChange" />
                    <span v-if="fieldError('请填写开户银行')" class="field-error">请填写开户银行</span>
                  </div>
                  <div class="field" :class="{ 'has-error': fieldError('请填写开户支行') }">
                    <label>开户支行 <em>*</em></label>
                    <ElInput v-model="d.bankBranch" placeholder="请填写开户支行" @change="onDraftChange" />
                    <span v-if="fieldError('请填写开户支行')" class="field-error">请填写开户支行</span>
                  </div>
                  <div class="field" :class="{ 'has-error': fieldError('请填写账号') }">
                    <label>账号 <em>*</em></label>
                    <ElInput v-model="d.bankAccount" placeholder="请填写" @change="onDraftChange" />
                    <span v-if="fieldError('请填写账号')" class="field-error">请填写账号</span>
                  </div>
              </div>
            </div>
          </section>
        </div>
      </section>

      <aside class="side-col">
        <div class="tip-card">
          <strong><CircleAlert :size="14" /> 本步说明</strong>
          <h4>需要哪些材料？</h4>
          <p>上传营业执照、法人身份证与开户证明，识别后请核对信息。</p>
        </div>
      </aside>
    </div>

    <!-- ===== Step 3 产品服务 ===== -->
    <div v-else-if="step === 3" class="step-layout">
      <section class="main-col">
        <ProcurementBusiness v-if="d.supplierType === 'procurement'" :draft="d" :errors="errors" @change="onDraftChange" />
        <div v-if="d.supplierType !== 'procurement'" class="card">

          <div class="form-grid">
            <div class="field span-2">
              <label>申请入驻园区 <em>*</em></label>
              <ElInput :model-value="d.park" disabled />
            </div>
            <div class="field span-2" :class="{ 'has-error': fieldError('请填写商户介绍') || fieldError('商户介绍不能超过 5000 字') }">
              <label>商户介绍 <em>*</em></label>
              <ElInput v-model="d.merchantIntro" type="textarea" :rows="3" maxlength="5000" show-word-limit placeholder="介绍服务能力、主要客户与交付方式" @change="onDraftChange" />
              <span v-if="fieldError('请填写商户介绍') || fieldError('商户介绍不能超过 5000 字')" class="field-error">{{ fieldError('请填写商户介绍') ? '请填写商户介绍' : '商户介绍不能超过 5000 字' }}</span>
            </div>
            <div v-if="d.entityType !== 'personal'" class="field employee-scale" :class="{ 'has-error': fieldError('请选择员工规模') }">
              <label>员工规模 <em>*</em></label>
              <ElSelect v-model="d.employeeScale" placeholder="请选择员工规模" style="width: 100%" @change="onDraftChange">
                <ElOption v-for="size in ['1-19人', '20-99人', '100-499人', '500人及以上']" :key="size" :label="size" :value="size" />
              </ElSelect>
              <span v-if="fieldError('请选择员工规模')" class="field-error">请选择员工规模</span>
            </div>

            <div class="field span-2 section-label">
              <h3>服务商信息</h3>
            </div>

            <div ref="regionField" class="field span-2" :class="{ 'has-error': fieldError('请至少选择 1 个服务范围城市') }">
              <label>服务范围 <em>*</em></label>
              <ElCascader class="fitting-tags" :model-value="selectedRegions" :options="regionOptions" :props="{ multiple: true, emitPath: true }" filterable clearable collapse-tags :max-collapse-tags="regionTagLimit" collapse-tags-tooltip :max-collapse-tags-tooltip-height="320" placeholder="搜索并选择省 / 市，可多选" style="width:100%" @change="onRegionChange" />
              <span v-if="fieldError('请至少选择 1 个服务范围城市')" class="field-error">请至少选择 1 个服务范围城市</span>

            </div>

            <div class="field span-2" :class="{ 'has-error': fieldError('擅长领域最多 3 个') || fieldError('请填写至少 1 个擅长领域') }">
              <label>擅长业务领域或技能类型（最多可选 3 个）<em>*</em></label>
              <ElSelect v-model="d.skills" multiple filterable clearable :multiple-limit="3" placeholder="搜索并选择擅长领域，最多 3 项" style="width:100%" @change="onDraftChange">
                <ElOption v-for="skill in skillsPool" :key="skill" :label="skill" :value="skill" />
              </ElSelect>
              <span v-if="fieldError('擅长领域最多 3 个') || fieldError('请填写至少 1 个擅长领域')" class="field-error">{{ fieldError('擅长领域最多 3 个') ? '擅长领域最多 3 个' : '请填写至少 1 个擅长领域' }}</span>

            </div>

            <div class="field span-2">
              <label>案例与荣誉（选填）</label>
              <ElInput
                v-model="d.caseDesc"
                type="textarea"
                :rows="4"
                maxlength="5000"
                show-word-limit
                placeholder="请描述 1–2 个成功服务案例：客户类型、服务内容、交付结果"
                @change="onDraftChange"
              />
            </div>

            <div class="field span-2">
              <label>补充资质附件</label>
              <UploadCard :document="d.documents?.extra" :upload-handler="uatMode ? (file: File) => saveDocument('extra', file) : undefined"
                :model-value="!!d.extraCerts"
                title="点击上传行业资质 / 荣誉证书"
                hint="选填，有助于加快审核"
                :file-name="d.extraCerts || 'certs.zip'"
                :show-ocr="false"
                ocr-label="演示填入"
                @update:model-value="(v: boolean) => { d.extraCerts = v ? 'certs.zip' : ''; onDraftChange() }"
                @ocr="demoFill(3)"
              @preview="(u?: string, n?: string) => openPreview('补充资质', n || d.extraCerts || 'certs.zip', 'image', u || '')"
              @upload="(file?: File) => !uatMode && saveDocument('extra', file)" @remove="removeDocument('extra')" />
            </div>
          </div>
        </div>
      </section>

      <aside v-if="d.supplierType !== 'procurement'" class="side-col">
        <div class="tip-card">
          <strong><CircleAlert :size="14" /> 本步说明</strong>
          <h4>如何写好案例？</h4>
          <p>写清「客户是谁、做了什么、结果如何」，避免空话。擅长领域最多 3 个，聚焦优势。</p>
        </div>
      </aside>
    </div>

    <!-- ===== Step 4 入驻协议 ===== -->
    <div v-else-if="step === 4" class="step-layout">
      <section class="main-col">
        <div class="card">

          <div class="agreement-block">
            <div class="agreement-head">
              <div><h3 class="sec-title">《服务商入驻合作协议》</h3></div>
              <div class="agr-actions">
                <button class="template-action" type="button" @click="openPreview('服务商入驻合作协议 · 模板', '服务商入驻合作协议-模板.pdf', 'text')"><Eye :size="14" />预览模板</button>
                <button class="template-action download" type="button" @click="downloadDemoTemplate('服务商入驻合作协议')"><Download :size="14" />下载演示模板</button>
              </div>
            </div>
            <UploadCard :document="d.documents?.coop" :upload-handler="uatMode ? (file: File) => saveDocument('coop', file) : undefined"
              v-model="d.coopUploaded"
              :file-name="d.coopFileName"
              title="点击上传已签署协议"
              hint="下载模板 → 盖章签字 → 上传扫描件或 PDF"
              :show-ocr="false"
              ocr-label="演示填入"
              @ocr="demoFill(4)"
              @preview="(u?: string, n?: string) => openPreview('服务商入驻合作协议', n || d.coopFileName || '服务商入驻合作协议-已签.pdf', 'pdf', u || '')"
            @upload="(file?: File) => !uatMode && saveDocument('coop', file)" @remove="removeDocument('coop')" />
            <span v-if="fieldError('请上传《服务商入驻合作协议》')" class="field-error inline-error">请上传《服务商入驻合作协议》</span>
          </div>

          <div class="agreement-block">
            <div class="agreement-head">
              <div><h3 class="sec-title">《支付分账协议》</h3></div>
              <div class="agr-actions">
                <button class="template-action" type="button" @click="openPreview('支付分账协议 · 模板', '支付分账协议-模板.pdf', 'text')"><Eye :size="14" />预览模板</button>
                <button class="template-action download" type="button" @click="downloadDemoTemplate('支付分账协议')"><Download :size="14" />下载演示模板</button>
              </div>
            </div>
            <UploadCard :document="d.documents?.split" :upload-handler="uatMode ? (file: File) => saveDocument('split', file) : undefined"
              v-model="d.splitUploaded"
              :file-name="d.splitFileName"
              title="点击上传已签署协议"
              hint="下载模板 → 盖章签字 → 上传扫描件或 PDF"
              :show-ocr="false"
              ocr-label="演示填入"
              @ocr="demoFill(4)"
              @preview="(u?: string, n?: string) => openPreview('支付分账协议', n || d.splitFileName || '支付分账协议-已签.pdf', 'pdf', u || '')"
            @upload="(file?: File) => !uatMode && saveDocument('split', file)" @remove="removeDocument('split')" />
            <span v-if="fieldError('请上传《支付分账协议》')" class="field-error inline-error">请上传《支付分账协议》</span>
          </div>

        </div>
      </section>

      <aside class="side-col">
        <div class="tip-card">
          <strong><CircleAlert :size="14" /> 本步说明</strong>
          <h4>协议要点</h4>
          <p>请分别上传两份盖章扫描件。</p>
        </div>
      </aside>
    </div>

    <!-- ===== Step 5 确认提交 ===== -->
    <div v-else class="step-layout">
      <section class="main-col">
        <div class="card">



          <div class="entity-read summary-entity">
            <div class="entity-read-info">
              <strong>{{ d.entityName || '—' }}</strong>
              <div class="entity-badges"><span class="entity-badge">{{ ob.entityLabel }}</span></div>
              <p>企业识别码：{{ d.creditCode || '—' }}</p>
            </div>
          </div>

          <div class="summary-pair">
            <div>
              <span class="k">入驻身份</span>
              <span class="summary-chip">{{ ob.supplierLabel }}</span>
            </div>
            <div>
              <span class="k">申请入驻园区</span>
              <span class="summary-chip park-chip"><Building :size="14" />
                {{ d.park || '—' }}
              </span>
            </div>
          </div>

          <h3 class="sec-title">账号与身份</h3>
          <div class="summary-grid">
            <div><span class="k">{{ d.supplierType === 'procurement' ? '供应商名称' : '服务商名称' }}</span><span class="v">{{ d.serviceName || '—' }}</span></div>
            <div><span class="k">所属行业</span><span class="v">{{ d.industry || '—' }}</span></div>
            <div><span class="k">注册手机号</span><span class="v">{{ d.mobile || '—' }}</span></div>
            <div><span class="k">联系人手机号</span><span class="v">{{ d.contactMobile || '—' }}</span></div>
            <div v-if="d.supplierType !== 'procurement'"><span class="k">员工规模</span><span class="v">{{ d.employeeScale || '不适用' }}</span></div>
            <div v-if="d.supplierType !== 'procurement'"><span class="k">商户介绍</span><span class="v">{{ d.merchantIntro || '—' }}</span></div>
            <div><span class="k">联系人</span><span class="v">{{ d.contactName || '—' }}</span></div>
            <div><span class="k">邮箱</span><span class="v">{{ d.email || '—' }}</span></div>
            <div v-if="d.supplierType !== 'procurement'"><span class="k">服务范围</span><span class="v">{{ d.serviceCities.join('、') || '—' }}</span></div>
            <div v-if="d.supplierType !== 'procurement'"><span class="k">擅长领域</span><span class="v">{{ d.skills.join('、') || '—' }}</span></div>
          </div>

          <template v-if="d.supplierType === 'procurement'">
            <h3 class="sec-title">经营信息</h3>
            <div class="summary-business"><h4>主营类目</h4><p>{{ d.businessCategories.join('、') || '—' }}</p>
              <h4>品牌信息 <small>{{ d.brands.length }} 个</small></h4>
              <div v-for="b in d.brands" :key="b.id" class="summary-business-item brand-summary">
                <div class="brand-summary-title"><span><Tag :size="15" /></span><strong>{{ b.name }}</strong></div>
                <dl class="brand-summary-facts">
                  <div><dt>英文名称 / 首字母</dt><dd>{{ b.english || '—' }} / {{ b.initial || '—' }}</dd></div>
                  <div><dt>品牌性质</dt><dd>{{ b.nature || '—' }}</dd></div>
                  <div><dt>服务区域</dt><dd>{{ b.areas.join('、') || '—' }}</dd></div>
                  <div><dt>{{ b.nature.includes('代理商') ? '代理授权证明' : '商标注册证' }}</dt><dd>{{ b.documentName || '—' }}</dd></div>
                  <div><dt>有效期</dt><dd>{{ b.validFrom }} 至 {{ b.forever ? '长期' : b.validTo }}</dd></div>
                </dl>
              </div>
              <h4>经营资质</h4><p v-if="!d.businessQualifications.length">未添加</p><div v-for="q in d.businessQualifications" :key="q.id" class="summary-business-item"><strong>{{ q.type }}</strong><p>{{ q.documentName }} · {{ q.validFrom }} 至 {{ q.forever ? '长期' : q.validTo }}</p></div>
              <h4>仓储运营</h4><div class="summary-grid"><div><span class="k">工程师数量</span><span class="v">{{ d.engineerCount == null ? '—' : `${d.engineerCount} 人` }}</span></div><div><span class="k">车辆数量</span><span class="v">{{ d.vehicleCount == null ? '—' : `${d.vehicleCount} 辆` }}</span></div><div><span class="k">仓库地址</span><span class="v">{{ d.warehouseAddresses.length ? d.warehouseAddresses.map(w => [w.province,w.city,w.district,w.detail].filter(Boolean).join(' ')).join('；') : '未添加' }}</span></div></div>
            </div>
          </template>
          <h3 class="sec-title">资质与账户信息</h3>
          <div class="summary-grid">
            <div v-if="d.entityType !== 'personal'"><span class="k">营业执照法人</span><span class="v">{{ d.licenseLegalPerson || '—' }}</span></div>
            <div><span class="k">身份证姓名</span><span class="v">{{ d.legalPerson || '—' }}</span></div>
            <div><span class="k">身份证号码</span><span class="v">{{ d.idNo || '—' }}</span></div>
            <div><span class="k">账户名称</span><span class="v">{{ d.accountName || '—' }}</span></div>
            <div><span class="k">开户银行及支行</span><span class="v">{{ d.bankName || '—' }} {{ d.bankBranch }}</span></div>
            <div><span class="k">银行账号</span><span class="v">{{ maskAccount(d.bankAccount) }}</span></div>
          </div>

          <h3 class="sec-title">资质文件</h3><MerchantDocuments :draft="d" group="allQualifications" /><h3 class="sec-title">入驻协议</h3><MerchantDocuments :draft="d" group="basic" />



        </div>
      </section>

      <aside class="side-col">
        <div class="tip-card">
          <strong><CircleAlert :size="14" /> 本步说明</strong>
          <h4>提交前检查</h4>
          <p>提交前请核对 1–4 步信息。提交时将检查账户名称与主体名称、营业执照法人姓名与身份证姓名是否一致。</p>
        </div>
      </aside>
    </div>
  </OnboardingShell>
</template>

<script lang="ts">
function maskAccount(v: string) {
  if (!v) return '—'
  const s = v.replace(/\s/g, '')
  if (s.length <= 8) return s
  return `${s.slice(0, 4)} **** **** ${s.slice(-4)}`
}
export default {}
</script>

<style scoped>
.step-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 240px;
  gap: 16px;
  align-items: start;
}
.main-col {
  min-width: 0;
}
.side-col {
  position: sticky;
  top: calc(56px + 56px + 16px); /* 顶栏 + 步骤条 + 间距，避免被步骤条遮住 */
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.card {
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  border-radius: var(--r-xl);
  padding: 22px 22px 20px;
  box-shadow: none;
}
.card-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 18px;
}
.card-head-text {
  flex: 1;
  min-width: 0;
}
.card-demo {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 14px;
  border: 1px solid rgba(59, 99, 211, 0.28);
  border-radius: 8px;
  background: var(--brand-soft);
  color: var(--brand);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transition: background var(--t-fast), border-color var(--t-fast), color var(--t-fast), transform var(--t-fast);
}
.card-demo:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
  transform: translateY(-1px);
}
.card-ic {
  width: 40px;
  height: 40px;
  border-radius: var(--r-md);
  display: grid;
  place-items: center;
  flex-shrink: 0;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.4);
}
.card-ic.tone-blue { background: var(--c-blue-bg); color: var(--c-blue); }
.card-ic.tone-amber { background: var(--c-amber-bg); color: var(--c-amber); }
.card-ic.tone-green { background: var(--c-blue-bg); color: var(--c-blue); }
.card-ic.tone-indigo { background: var(--c-indigo-bg); color: var(--c-indigo); }
.card-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
}
.card-head p {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.field label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  letter-spacing: 0.01em;
}
.field label em {
  color: var(--status-danger);
  font-style: normal;
  margin-left: 2px;
}
.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px 18px;
}
.form-grid + .section-label,
.field + .section-label {
  grid-column: 1 / -1;
}
.acc-body .fill-box {
  margin-top: 4px;
}
.card .acc {
  margin-bottom: 14px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  padding: 2px 0 4px;
  border-radius: var(--r-sm);
  transition: background var(--t-fast);
}
.field.span-2 {
  grid-column: span 2;
}
.section-label {
  margin-top: 8px;
  padding-top: 14px;
  border-top: 1px dashed var(--border-light);
}
.section-label h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
  display: flex;
  align-items: center;
  gap: 8px;
}
.section-label h3::before {
  content: '';
  width: 3px;
  height: 14px;
  border-radius: 2px;
  background: var(--brand);
}

.entity-read {
  display: block;
  padding: 12px 14px;
  background: var(--bg-muted);
  border: 1px solid var(--border-light);
  border-radius: var(--r-md);
}
.entity-read strong {
  display: block;
  font-size: 14px;
  color: var(--text-primary);
}
.entity-read-info { min-width: 0; }
.entity-read > .field-help { display: block; margin-top: 9px; font-size: 12px; }
.entity-read > .el-button { margin-top: 9px; }
.entity-badges { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 8px; }
.entity-badge { display: inline-flex; align-items: center; min-height: 24px; padding: 2px 8px; border-radius: 6px; background: #e6edff; color: #3051b7; font-size: 12px; font-weight: 700; line-height: 1.3; }
.entity-badge.neutral { background: #edf1f6; color: #526178; }
.entity-read p {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}
.identity-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 16px;
  border-radius: var(--r-md);
  background: var(--brand-soft);
  border: 1px solid rgba(59, 99, 211, 0.2);
  color: var(--brand);
  font-weight: 700;
  font-size: 14px;
  width: fit-content;
}

.tip-card {
  background: var(--status-warning-soft);
  border: 1px solid rgba(217, 119, 6, 0.18);
  border-radius: var(--r-xl);
  padding: 16px;
  box-shadow: none;
}
.tip-card.muted {
  background: var(--bg-card);
  border-color: var(--border-light);
}
.tip-card strong {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--text-primary);
}
.tip-card h4 {
  margin: 8px 0 4px;
  font-size: 13.5px;
  color: var(--text-primary);
}
.tip-card p {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-secondary);
  line-height: 1.6;
}

.acc {
  border: 1px solid var(--border-light);
  border-radius: var(--r-md);
  margin-bottom: 10px;
  overflow: hidden;
  background: #fff;
}
.acc:hover {
  border-color: var(--border-strong);
}
.acc[open] {
  border-color: var(--border-strong);
}
.acc summary {
  list-style: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  cursor: pointer;
  font-weight: 700;
  font-size: 14px;
  color: var(--text-primary);
  background: var(--bg-muted);
}
.acc summary::-webkit-details-marker {
  display: none;
}
.acc summary::before {
  content: '▾';
  color: var(--text-placeholder);
  font-size: 12px;
}
.acc[open] summary::before {
  content: '▴';
}
.acc-body {
  padding: 14px;
}
.acc-body .fill-box {
  background: transparent;
  border: none;
  border-top: 1px solid var(--border-lighter);
  border-radius: 0;
  padding: 14px 0 0;
  margin-top: 4px;
}
.fill-box-head {
  margin-bottom: 12px;
}
.fill-box-head strong {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 2px;
}
.fill-box-head span {
  font-size: 12px;
  color: var(--text-placeholder);
}
.upload-row {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 10px;
}
.upload-zone {
  border: 1px dashed var(--border-strong);
  border-radius: var(--r-md);
  background: var(--bg-card);
  padding: 20px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
  cursor: pointer;
  color: var(--text-secondary);
  transition: border-color var(--t-fast), background var(--t-fast);
  margin-bottom: 12px;
}
.upload-zone:hover {
  border-color: var(--brand);
  background: var(--brand-soft);
}
.upload-zone.done {
  border-style: solid;
  border-color: var(--border-light);
  background: var(--bg-muted);
}
.upload-zone strong {
  font-size: 13.5px;
  color: var(--text-primary);
}
.upload-zone small {
  font-size: 12px;
  color: var(--text-placeholder);
  max-width: 420px;
  line-height: 1.5;
}
.upload-zone.sm {
  padding: 16px 12px;
  margin-bottom: 0;
}
.upload-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 14px;
}

.doc-block {
  margin-bottom: 22px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--border-lighter);
}
.doc-block:last-child {
  border-bottom: none;
  margin-bottom: 0;
  padding-bottom: 0;
}
.doc-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
.doc-index { display: none; }
.doc-title {
  flex: 1;
  min-width: 0;
}
.doc-title strong {
  display: block;
  font-size: 14.5px;
  color: var(--text-primary);
  padding-left: 10px;
  border-left: 3px solid var(--brand);
}
.doc-title p {
  margin: 4px 0 0;
  padding-left: 13px;
  font-size: 12px;
  color: var(--text-placeholder);
}
.id-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  min-width: 0;
  overflow: hidden;
}
.id-pair .uc {
  margin: 0 !important;
  min-width: 0;
  overflow: hidden;
}
.id-pair :deep(.uc-thumb),
.id-pair :deep(.uc-face) {
  width: 44px;
  height: 30px;
  flex-shrink: 0;
}
.id-pair :deep(.uc-row) {
  min-width: 0;
}
.id-pair :deep(.uc-drop) {
  min-width: 0;
  overflow: hidden;
}
.id-pair :deep(.uc-text strong) {
  max-width: 100%;
}
.fill-box {
  margin-top: 12px;
  background: var(--bg-muted);
  border: 1px solid var(--border-light);
  border-radius: var(--r-md);
  padding: 14px 16px;
}
.fill-box-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
.fill-box-head strong {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
}
.fill-box-head span {
  font-size: 12px;
  color: var(--text-placeholder);
}
.fill-box-head {
  margin-bottom: 12px;
}
.fill-box-head strong {
  display: block;
  font-size: 14px;
  color: var(--text-primary);
  margin-bottom: 2px;
}
.fill-box-head span {
  font-size: 12.5px;
  color: var(--text-secondary);
}
.range-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
}
.range-row > span {
  color: var(--text-placeholder);
  font-size: 13px;
  flex: none;
}
.range-row :deep(.el-input) {
  flex: 1;
  min-width: 0;
}
.range-row :deep(.el-checkbox) {
  flex: none;
  margin-left: 4px;
  white-space: nowrap;
}
.date-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.date-pair .date-half {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}
.date-pair .date-half label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.tag-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.tag-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: #fff;
  font-size: 13px;
  color: var(--text-regular);
  cursor: pointer;
  transition: all var(--t-fast);
}
.tag-btn:hover {
  border-color: var(--brand);
  color: var(--brand);
}
.tag-btn.on {
  background: var(--brand-soft-strong);
  border-color: var(--brand);
  color: var(--brand);
  font-weight: 600;
}

.switch-line {
  display: flex;
  align-items: center;
  min-height: 40px;
  padding-left: 4px;
}
.switch-line :deep(.el-switch) {
  --el-switch-on-color: var(--brand);
  width: auto !important;
  min-width: 0 !important;
}
.switch-line :deep(.el-switch__core) {
  width: 40px !important;
}
.switch-line :deep(.el-switch__label) {
  display: none !important;
}
.switch-text {
  margin-left: 10px;
  font-size: 13px;
  color: var(--text-secondary);
  font-weight: 500;
}

.agree-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 16px;
}
.agree-item {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 12px 14px;
  border: 1px solid var(--border-light);
  border-radius: var(--r-md);
  cursor: pointer;
}
.agree-item strong {
  display: block;
  font-size: 14px;
  color: var(--text-primary);
}
.agree-item small {
  font-size: 12.5px;
  color: var(--text-secondary);
}

.summary-entity {
  margin-bottom: 14px;
}
.summary-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 18px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border-light);
}
.summary-pair .k,
.summary-grid .k {
  display: block;
  font-size: 12.5px;
  color: var(--text-placeholder);
  margin-bottom: 6px;
}
.summary-chip { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-height: 27px; padding: 4px 9px; border-radius: 6px; background: #e6edff; color: #294bb2; font-size: 13px; font-weight: 700; line-height: 1.35; vertical-align: top; }
.summary-chip.park-chip { overflow-wrap: anywhere; }
.summary-chip svg { flex: none; }
.sec-title {
  margin: 0 0 10px;
  font-size: 14.5px;
  font-weight: 700;
  color: var(--text-primary);
  padding-left: 10px;
  border-left: 3px solid var(--brand);
}
.summary-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 16px;
  margin-bottom: 20px;
}
.summary-grid .v {
  font-size: 14px;
  color: var(--text-regular);
  font-weight: 500;
}
.file-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.file-list li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--border-light);
  border-radius: var(--r-md);
  cursor: pointer;
  transition: border-color var(--t-fast), background var(--t-fast), box-shadow var(--t-fast);
}
.file-list li:hover {
  border-color: var(--brand);
  background: var(--brand-soft);
  box-shadow: var(--shadow-xs);
}
.file-peek {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--brand);
  opacity: 0;
  transition: opacity var(--t-fast);
}
.file-list li:hover .file-peek {
  opacity: 1;
}
.agreement-block {
  margin-bottom: 16px;
  padding-bottom: 16px;
  border-bottom: 1px dashed var(--border-light);
}
.agreement-block:last-of-type {
  border-bottom: none;
}
.agr-actions {
  display: flex;
  gap: 8px;
  margin: 0 0 10px;
}
.agreement-head { display: flex; align-items: center; justify-content: space-between; gap: 18px; margin-bottom: 13px; }
.agreement-kicker { display: none; }
.agreement-head .sec-title { margin-bottom: 0; }
.agreement-head .agr-actions { margin: 0; }
.template-action { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 11px; border: 1px solid var(--border-light); border-radius: 7px; background: #fff; color: var(--text-secondary); font-size: 12px; font-weight: 600; white-space: nowrap; cursor: pointer; }
.template-action:hover { color: var(--brand); border-color: var(--brand); background: var(--brand-soft); }
.file-ic {
  width: 36px;
  height: 36px;
  border-radius: var(--r-sm);
  display: grid;
  place-items: center;
  background: var(--c-blue-bg);
  color: var(--c-blue);
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}
.file-meta {
  flex: 1;
  min-width: 0;
}
.file-meta strong {
  display: block;
  font-size: 13.5px;
  color: var(--text-primary);
}
.file-meta small {
  font-size: 12px;
  color: var(--text-placeholder);
}
.file-valid {
  font-size: 12.5px;
  color: var(--text-secondary);
  margin-right: 8px;
}


.field-error { display: block; color: #ba3b33; font-size: 12px; line-height: 1.45; }
.inline-error { margin: 9px 0 0 2px; }
.field.has-error :deep(.el-input__wrapper),
.field.has-error :deep(.el-select__wrapper) { box-shadow: 0 0 0 1px #d45349 inset !important; }

.employee-scale{max-width:320px}.doc-head{border-left:3px solid var(--brand);padding-left:12px}.agreement-head .sec-title{border-left:3px solid var(--brand);padding-left:12px}
.date-pair{grid-column:1/-1}.field :deep(.el-date-editor.el-input){width:180px;max-width:100%;min-width:0}.range-row :deep(.el-date-editor.el-input){flex:0 1 180px;width:180px;min-width:140px}.range-row :deep(.el-input__wrapper){padding-inline:10px}
</style>

<style scoped>.summary-business h4{font-size:14px;margin:20px 0 8px;color:#293b57}.summary-business h4 small{font-weight:400;color:#718096}.summary-business p{margin:5px 0;color:#52647d;font-size:13px}.summary-business-item{padding:14px 16px;margin:8px 0;border:1px solid #e2e9f2;border-radius:8px}.summary-business-item strong{font-size:14px}.summary-business-item .summary-grid{margin-top:10px}</style>

<style scoped>
.brand-summary{padding:0;overflow:hidden}.brand-summary-title{display:flex;align-items:center;gap:9px;padding:10px 14px;background:#f7f9fd;border-bottom:1px solid #e7edf5}.brand-summary-title span{display:grid;place-items:center;width:27px;height:27px;background:#eaf0ff;color:#3b63d3;border-radius:6px}.brand-summary-title strong{font-size:14px;color:#20324e}.brand-summary-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px 20px;margin:0;padding:12px 14px}.brand-summary-facts>div{display:grid;grid-template-columns:105px minmax(0,1fr);gap:8px;align-items:start;font-size:13px;line-height:1.5}.brand-summary-facts dt{color:#75849a}.brand-summary-facts dd{margin:0;color:#263954;overflow-wrap:anywhere}
</style>
