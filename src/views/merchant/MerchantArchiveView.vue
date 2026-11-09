<script setup lang="ts">
/** PRD §6.7.1：已通过主体的四个只读档案页签。 */
import { computed, ref, watch,onMounted } from 'vue'
import {sharedRequest} from '@/api/shared'
import {uatMode} from '@/api/uat'
import { useRoute, useRouter } from 'vue-router'
import { ElButton, ElMessage, ElMessageBox, ElTag } from 'element-plus'
import { Building2, FilePenLine, ClipboardCheck } from 'lucide-vue-next'
import { useOnboardingStore,emptyDraft,type OnboardingDraft,type OnboardingStatus } from '@/stores/onboarding'
import MerchantDocuments from '@/components/onboarding/MerchantDocuments.vue'
import DemoImage from '@/components/commerce/DemoImage.vue'
import { useSessionStore } from '@/stores/session'
import { useMerchantChangeStore } from '@/stores/merchantChange'

const route = useRoute()
const props=defineProps<{draft?:Partial<OnboardingDraft>;recordStatus?:OnboardingStatus;embedded?:boolean}>()
const router = useRouter()
const ob = useOnboardingStore()
const session = useSessionStore()
const change = useMerchantChangeStore()
const cloudApplication=ref<{draft:Partial<OnboardingDraft>;status:OnboardingStatus}|null>(null),archiveLoading=ref(false),archiveError=ref('')
async function loadArchive(){
  if(!uatMode||props.embedded)return
  const scope=session.supplierScope;archiveLoading.value=true;archiveError.value='';cloudApplication.value=null
  try{const result=await sharedRequest<{application:{draft:Partial<OnboardingDraft>;status:OnboardingStatus}|null}>('/supplier/application');if(scope===session.supplierScope)cloudApplication.value=result.application;if(scope===session.supplierScope && ['owner','admin'].includes(session.user?.supplierRole || ''))await change.load()}
  catch(error){if(scope===session.supplierScope)archiveError.value=error instanceof Error?error.message:'档案读取失败'}
  finally{if(scope===session.supplierScope)archiveLoading.value=false}
}
onMounted(()=>void loadArchive())
watch(()=>session.supplierScope,()=>void loadArchive())
const changeStatus = computed(() => change.current()?.status || '')
async function edit() { try { if (await change.start(d.value)) { if(uatMode && change.current()?.version===0) await change.save(1); await router.push('/merchant/change') } } catch(error){ElMessage.error(error instanceof Error?error.message:'无法打开档案编辑')} }
async function cancelChange() { try { await ElMessageBox.confirm('取消后，本次未提交的变更草稿将被移除。', '取消档案变更', { confirmButtonText: '取消变更', cancelButtonText: '保留草稿', type: 'warning' }); await change.cancel(); ElMessage.success('已取消档案变更') } catch(error) { if(error instanceof Error)ElMessage.error(error.message) } }
const active = ref(typeof route.query.tab === 'string' ? route.query.tab : 'basic')
watch(() => route.query.tab, value => { if (typeof value === 'string') active.value = value })
watch(()=>props.draft,()=>{active.value='basic'})
const d = computed(() => props.draft?{...emptyDraft(),...props.draft}:uatMode?{...emptyDraft(),...cloudApplication.value?.draft}:ob.draft)
const recordStatus=computed(()=>props.recordStatus||(uatMode?cloudApplication.value?.status||'draft':ob.status))
const brandApplications = computed(() => d.value.brandApplications || [])
const formatDate = (value?: string) => value ? new Date(value).toLocaleString('zh-CN') : '—'
const entityName=computed(()=>({personal:'个人',individual:'个体工商户',enterprise:'企业'}[d.value.entityType]))
const certificateName=computed(()=>({business_license:'营业执照',individual_license:'个体工商户营业执照',id_card:'身份证'}[d.value.certType||'business_license']))
const mask = (value: string) => value ? value.replace(/(\d{4})\d+(\d{4})/, '$1 **** **** $2') : '—'
const basic = computed(() => [
  ['经营主体', d.value.entityName], ['统一社会信用代码（识别码）', d.value.creditCode],
  ['主体类型', entityName.value], ['证件类型', certificateName.value],
  ['申请入驻园区', d.value.park], ['入驻身份', d.value.supplierType === 'procurement' ? '集采供应商' : '服务商'],
  ['服务商名称', d.value.serviceName], ['所属行业', d.value.industry],
  ['联系人姓名', d.value.contactName], ['联系人手机号', d.value.contactMobile],
  ['注册手机号', d.value.mobile], ['邮箱', d.value.email],
])
const qualifications = computed(() => [
  ...(d.value.entityType !== 'personal' ? [
  ['执照编号', d.value.licenseNo], ['企业类型', d.value.enterpriseType],
  ['营业执照法人', d.value.licenseLegalPerson], ['注册资本', d.value.regCapital],
  ['成立日期', d.value.foundDate], ['发照日期', d.value.issueDate],
  ['营业期限', `${d.value.validFrom || '—'} 至 ${d.value.validForever ? '长期' : d.value.validTo || '—'}`],
  ['经营地址', d.value.regAddress], ['经营范围', d.value.businessScope],
  ] : []),
  ['身份证姓名', d.value.legalPerson], ['身份证号码', d.value.idNo],
  ['性别', d.value.idGender], ['民族', d.value.idEthnic], ['出生日期', d.value.idBirth],
  ['签发机关', d.value.idAuthority], ['身份证有效期', `${d.value.idValidFrom || '—'} 至 ${d.value.idValidTo || '—'}`], ['身份证住址', d.value.idAddress],
])
const account = computed(() => [
  ['账户名称', d.value.accountName], ['开户银行', d.value.bankName],
  ['开户银行及支行', d.value.bankBranch], ['银行账号', mask(d.value.bankAccount)],
])
const services = computed(() => [
  ['员工规模', d.value.employeeScale], ['服务范围', d.value.serviceCities.join('、')],
  ['擅长业务领域或技能类型', d.value.skills.join('、')], ['商户介绍', d.value.merchantIntro],
  ['案例与荣誉', d.value.caseDesc], ['补充资质附件', d.value.extraCerts],
  ...(d.value.supplierType === 'procurement' ? [['主营类目', (d.value.businessCategories || []).join('、')], ['经营品牌', (d.value.brands || []).map(b => `${b.name}（${b.nature}）`).join('、')]] : []),
])
</script>

<template>
  <div class="biz-page archive-page" :class="{embedded}">
    <header v-if="!embedded" class="biz-head archive-head"><span class="archive-head-icon"><Building2 :size="24" /></span><div><h1>商户管理</h1></div><ElButton v-if="uatMode && session.isAdmin" @click="router.push('/applications')"><ClipboardCheck :size="15" />入驻申请审核</ElButton><ElButton v-if="changeStatus === 'draft' || changeStatus === 'rejected'" @click="cancelChange">取消变更</ElButton><ElButton type="primary" :disabled="(uatMode && (!['owner','admin'].includes(session.user?.supplierRole || '') || archiveLoading || !!archiveError || !cloudApplication)) || changeStatus === 'reviewing'" :title="uatMode && !['owner','admin'].includes(session.user?.supplierRole || '') ? '仅负责人或管理员可编辑档案' : ''" @click="edit"><FilePenLine :size="15" /> {{ changeStatus === 'reviewing' ? '变更审核中' : changeStatus === 'rejected' ? '变更驳回，重新提交' : changeStatus === 'draft' ? '继续编辑' : '编辑档案' }}</ElButton></header>
    <div v-if="uatMode && !embedded && (archiveLoading || archiveError || !cloudApplication)" class="biz-empty"><p>{{archiveLoading?'正在读取当前供应商档案…':archiveError || '当前供应商暂无入驻档案。'}}</p><ElButton v-if="archiveError" @click="loadArchive">重新读取</ElButton></div>
    <template v-else>
    <div class="subject"><span class="subject-symbol">商</span><div><strong>{{ d.entityName || '当前主体' }}</strong><p>{{ d.creditCode || '识别码待完善' }}　·　{{ d.park || '园区待完善' }}</p></div><ElTag :type="recordStatus === 'approved' ? 'success' : 'info'" effect="light">{{ {draft:'待提交',reviewing:'审核中',rejected:'已驳回',approved:'已通过'}[recordStatus] }}</ElTag></div>
    <p v-if="changeStatus === 'reviewing'" class="change-state">变更资料正在审核，以下仍为当前生效档案。</p><p v-if="changeStatus === 'rejected'" class="change-state rejected">{{ change.current()?.reason || '变更已驳回，请核对后重新提交。' }}</p>
    <nav class="tabs" aria-label="商户档案页签">
      <button v-for="tab in [{id:'basic',label:'基本信息'},{id:'qualifications',label:'经营资质'},{id:'account',label:'账户信息'},{id:'services',label:brandApplications.length ? `产品服务（${brandApplications.length} 个申请品牌）` : '产品服务'}]" :key="tab.id" type="button" :class="{active:active===tab.id}" @click="active=tab.id">{{ tab.label }}</button>
    </nav>
    <section class="archive-content"><div class="section-heading"><h2>{{ {basic:'基本信息',qualifications:'经营资质',account:'账户信息',services:'产品服务'}[active as 'basic'|'qualifications'|'account'|'services'] || '基本信息' }}</h2><span>{{ embedded || recordStatus!=='approved' ? '当前申请资料' : '当前生效资料' }}</span></div>
      <dl class="details"><div v-for="([label,value],i) in (active==='qualifications'?qualifications:active==='account'?account:active==='services'?services:basic)" :key="`${label}-${i}`"><dt>{{ label }}</dt><dd>{{ value || '—' }}</dd></div></dl><MerchantDocuments :draft="d" :group="active as 'basic' | 'qualifications' | 'account' | 'services'" />
      <section v-if="active === 'services' && brandApplications.length" class="archive-brands">
        <div class="section-heading"><h2>申请品牌</h2><span>随本次入驻申请一并审核</span></div>
        <article v-for="(brand, index) in brandApplications" :key="`${brand.name}-${index}`" class="archive-brand">
          <div class="archive-brand-image"><DemoImage :source="brand.image" icon-only /></div>
          <div class="archive-brand-content">
            <div class="archive-brand-heading"><strong>{{ brand.name }}</strong><ElTag :type="brand.status === 'approved' ? 'success' : brand.status === 'rejected' ? 'danger' : 'warning'" size="small">{{ brand.status === 'approved' ? '已通过' : brand.status === 'rejected' ? '已驳回' : recordStatus === 'reviewing' ? '审核中' : '待提交' }}</ElTag></div>
            <dl class="archive-brand-meta"><div><dt>英文名称</dt><dd>{{ brand.english || '—' }}</dd></div><div><dt>品牌首字母</dt><dd>{{ brand.initial || '—' }}</dd></div></dl>
            <p class="archive-brand-description">{{ brand.description || '未填写品牌描述' }}</p>
            <small>提交于 {{ formatDate(brand.submittedAt) }}<template v-if="brand.reviewedAt"> · 处理于 {{ formatDate(brand.reviewedAt) }}</template></small>
            <p v-if="brand.reviewOpinion" class="archive-brand-opinion">审核意见：{{ brand.reviewOpinion }}</p>
          </div>
        </article>
      </section>
    </section>
    </template>
  </div>
</template>

<style scoped>
.archive-page.embedded{padding:0;max-width:none}
.archive-page{max-width:1080px;margin:auto;padding:var(--sp-page-y) var(--sp-page-x) 60px;color:#1c2c46}.eyebrow{font-size:12px;font-weight:700;color:#3656c5;margin:0 0 9px}.archive-page h1{font-size:27px;letter-spacing:-.025em;margin:0}.subtitle{font-size:14px;color:#63728a;margin:8px 0 0}.subject{display:flex;align-items:center;gap:13px;padding:22px 0 25px;margin-top:26px;border-bottom:1px solid #e7edf5}.subject-symbol{display:grid;place-items:center;width:40px;height:40px;border-radius:9px;background:#edf2ff;color:#3656c5;font-size:13px;font-weight:700}.subject>div{flex:1;min-width:0}.subject strong{font-size:15px}.subject p{font-size:12px;color:#596a80;margin:5px 0 0}.subject :deep(.el-tag){border-radius:6px;font-weight:700}.tabs{display:flex;gap:26px;border-bottom:1px solid #e7edf5;margin-top:4px;overflow-x:auto}.tabs button{flex:none;background:none;border:0;border-bottom:2px solid transparent;padding:17px 2px 13px;color:#65748a;font-size:13px;font-weight:600;cursor:pointer}.tabs button.active{border-color:#3656c5;color:#2f4eb2}.archive-content{padding-top:27px}.section-heading{display:flex;align-items:baseline;gap:10px}.section-heading h2{font-size:17px;margin:0}.section-heading span{font-size:12px;color:#596a80}.details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:30px;margin:14px 0 0}.details>div{padding:17px 0;border-bottom:1px solid #eef1f6;min-width:0}.details dt{font-size:12px;color:#596a80;margin-bottom:7px}.details dd{font-size:14px;font-weight:600;color:#243650;line-height:1.6;margin:0;overflow-wrap:anywhere}
</style>

<style scoped>
.archive-page{max-width:var(--biz-content-width,1190px);padding:30px 32px 70px}.archive-head{display:flex;align-items:center;justify-content:flex-start;gap:15px;margin-bottom:26px}.archive-head-icon{display:grid;place-items:center;flex:none;width:46px;height:46px;border-radius:11px;background:#eaf0ff;color:#3659c2}.archive-head>div{flex:1}.archive-head h1{font-size:27px;margin:0 0 3px}.archive-head p{font-size:14px;color:#65738a;margin:0}.archive-head :deep(.el-button span){display:inline-flex;align-items:center;gap:6px}.subject{margin-top:0;padding:16px 18px;border:1px solid #e1e8f2;border-radius:11px;background:#f9fbff}.subject-symbol{width:42px;height:42px}.tabs{margin-top:20px}.tabs button{padding:13px 3px 11px}.archive-content{padding-top:21px}.details{column-gap:34px}.details>div{padding:13px 0}.change-state{margin:12px 0 0;padding:10px 13px;border-radius:7px;background:#edf3ff;color:#3556a5;font-size:12px}.change-state.rejected{background:#fff0ef;color:#ad4037}
</style>

<style scoped>
.archive-brands{margin-top:26px}.archive-brand{display:flex;align-items:flex-start;gap:14px;margin-top:12px;padding:16px;border:1px solid #e4eaf2;border-radius:8px}.archive-brand-image{width:60px;height:60px;flex:none;border:1px solid #e3eaf3;border-radius:8px;overflow:hidden;background:#f5f7fb}.archive-brand-content{flex:1;min-width:0}.archive-brand-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}.archive-brand-heading strong{font-size:14px;color:#263a55;overflow-wrap:anywhere}.archive-brand-meta{display:flex;flex-wrap:wrap;gap:6px 24px;margin:10px 0;font-size:12px}.archive-brand-meta>div{display:flex;gap:8px}.archive-brand-meta dt,.archive-brand-content small{color:#72819a}.archive-brand-meta dd{margin:0;color:#34445c}.archive-brand-description,.archive-brand-opinion{font-size:13px;line-height:1.7;margin:8px 0;white-space:pre-wrap;overflow-wrap:anywhere}.archive-brand-content small{display:block;font-size:12px;margin-top:8px}.archive-brand-opinion{color:#596a80}
</style>
