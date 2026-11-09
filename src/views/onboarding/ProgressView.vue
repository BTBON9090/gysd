<script setup lang="ts">
import { computed,ref,onMounted,onBeforeUnmount } from 'vue'
import {uatMode} from '@/api/uat'
import { useRouter } from 'vue-router'
import { ElButton, ElMessage, ElMessageBox } from 'element-plus'
import { ArrowRight, Check, CheckCircle2, Clock3, FileClock, RotateCcw, X } from 'lucide-vue-next'
import OnboardingShell from '@/components/onboarding/OnboardingShell.vue'
import { useOnboardingStore } from '@/stores/onboarding'
import { useSessionStore } from '@/stores/session'
import { useAcceptanceStore } from '@/stores/acceptance'

const router = useRouter()
const ob = useOnboardingStore()
const acc = useAcceptanceStore()
const session = useSessionStore()
const opinionExpanded = ref(false)
const latestOpinion = computed(() => ['approved','rejected'].includes(ob.status) ? ob.events.find(event => event.opinion && event.status === ob.status)?.opinion || '' : '')
let refreshing: Promise<void> | null = null
let poll: number | undefined
function refresh(silent = false) {
  if (!refreshing) refreshing = (async () => {
    try { await ob.refreshApplication(); if (uatMode) await session.refresh() }
    catch (error) { if (!silent) ElMessage.error(error instanceof Error ? error.message : '进度读取失败') }
    finally { refreshing = null }
  })()
  return refreshing
}
const refreshOnFocus = () => { void refresh() }
onMounted(() => {
  if (!uatMode) return
  void refresh()
  window.addEventListener('focus', refreshOnFocus)
  poll = window.setInterval(() => { if (ob.status === 'reviewing' && document.visibilityState === 'visible') void refresh(true) }, 15000)
})
onBeforeUnmount(() => { window.removeEventListener('focus', refreshOnFocus); if (poll) window.clearInterval(poll) })
const state = computed(() => ({
  draft: { label: '待提交', title: '入驻资料待提交', summary: '资料尚未提交审核，继续填写后可进入园区运营审核。', icon: FileClock },
  reviewing: { label: '审核中', title: '入驻申请审核中', summary: uatMode?'申请已提交，园区运营正在审核；如需修改，可先撤回申请。':'申请已提交，园区运营正在核验。审核期间资料只读，不可取消入驻。', icon: Clock3 },
  rejected: { label: '已驳回', title: '入驻申请已驳回', summary: '请依据下方审核意见修改资料，完成后重新提交。', icon: X },
  approved: { label: '已通过', title: '入驻审核已通过', summary: '入驻已完成，进入该供应商工作台后可管理店铺和业务。', icon: Check },
}[ob.status]))

async function enterSupplier(){
  if(!uatMode){await router.push('/workspace');return}
  try{
    await session.refresh()
    const supplier=session.suppliers.find(item=>item.applicationId===ob.activeId)
    if(!supplier)throw new Error('供应商身份尚未就绪，请刷新进度后重试')
    await session.switchSupplier(supplier.id);await router.push('/workspace')
  }catch(error){ElMessage.error(error instanceof Error?error.message:'进入供应商失败')}
}
function resume() {
  router.push(`/onboarding/step/${Math.max(1, Math.min(5, ob.maxStep))}`)
}

async function cancel() {
  if(uatMode){
    if(ob.status!=='reviewing')return
    try{
      await ElMessageBox.confirm('撤回后将保留已填资料，可修改后重新提交。是否撤回？','撤回入驻申请',{customClass:'ob-confirm-box',type:'warning',confirmButtonText:'确认撤回',cancelButtonText:'继续审核'})
      await ob.withdrawApplication();ElMessage.success('申请已撤回，资料已保留')
    }catch(error){if(error instanceof Error){ElMessage.error(error.message);void refresh()}}
    return
  }
  if (ob.status !== 'rejected') return
  try {
    await ElMessageBox.confirm('确认后将删除本次入驻申请，是否继续？', '取消入驻', {
      customClass: 'ob-confirm-box', type: 'warning', confirmButtonText: '确认取消', cancelButtonText: '返回',
    })
    await ob.resetDraft()
    const active = ob.applications.find(item => item.id === ob.activeId)
    acc.setEntryStatus(active?.status === 'approved' ? 'approved' : 'pending')
    ElMessage.success('已取消入驻')
    router.replace('/workspace')
  } catch { /* 用户保留申请 */ }
}

function review(result: 'rejected' | 'approved') {
  ob.simulateReview(result)
  acc.setEntryStatus(result === 'approved' ? 'approved' : 'pending')
  ElMessage.success(result === 'approved' ? '演示：审核已通过' : '演示：审核已驳回')
}
</script>

<template>
  <OnboardingShell :show-steps="false" :show-footer="false">
    <div class="progress-page" :class="ob.status">
      <header class="page-intro">
        <p class="eyebrow">{{ ob.supplierLabel }}入驻 <span>/</span> 进度查询</p>
        <h1>入驻进度查询</h1>
        <ElButton v-if="uatMode" text type="primary" @click="refresh()">刷新进度</ElButton>
      </header>

      <section class="status-stage">
        <div class="status-symbol"><component :is="state.icon" :size="30" :stroke-width="2" /></div>
        <div class="status-content">
          <h2>{{ state.title }}</h2>
          <p>{{ state.summary }}</p>
          <div v-if="latestOpinion" class="opinion">
            <strong>最新审核意见</strong>
            <p :class="{ 'is-collapsed': latestOpinion.length > 180 && !opinionExpanded }">{{ latestOpinion }}</p><ElButton v-if="latestOpinion.length > 180" text type="primary" :aria-expanded="opinionExpanded" @click="opinionExpanded = !opinionExpanded">{{ opinionExpanded ? '收起意见' : '展开全部意见' }}</ElButton>
          </div>
          <div v-if="ob.status === 'draft' || ob.status === 'rejected' || ob.status === 'approved' || uatMode && ob.status === 'reviewing'" class="status-actions">
            <ElButton v-if="ob.status === 'approved'" type="primary" @click="enterSupplier">进入工作台 <ArrowRight :size="15" /></ElButton>
            <ElButton v-if="uatMode && ob.status === 'reviewing'" :loading="ob.saving" @click="cancel">撤回申请</ElButton>
            <ElButton v-if="ob.status === 'draft'" type="primary" @click="resume">继续填写 <ArrowRight :size="15" /></ElButton>
            <template v-if="ob.status === 'rejected'">
              <ElButton type="primary" @click="resume">修改后重新提交 <ArrowRight :size="15" /></ElButton>
              <ElButton v-if="!uatMode" @click="cancel">取消入驻</ElButton>
            </template>
          </div>
        </div>
      </section>

      <div class="detail-grid">
        <section class="detail-section">
          <h2>申请主体</h2>
          <dl class="facts">
            <div><dt>主体名称</dt><dd>{{ ob.draft.entityName || '—' }}</dd></div>
            <div><dt>申请园区</dt><dd>{{ ob.draft.park || '—' }}</dd></div>
            <div><dt>入驻身份</dt><dd>{{ ob.supplierLabel }}</dd></div>
            <div><dt>证件号码</dt><dd>{{ ob.draft.creditCode || '—' }}</dd></div>
          </dl>
        </section>
        <section class="detail-section">
          <h2>审核进度</h2>
          <ol v-if="ob.events.length" class="timeline">
            <li v-for="(event, i) in ob.events" :key="`${event.at}-${i}`" :class="event.status">
              <span class="timeline-dot" />
              <div class="event-head"><strong>{{ event.action }}</strong><time>{{ event.at }}</time></div>
              <p class="event-actor">{{ event.actor }}</p>
            </li>
          </ol>
          <div v-else class="no-events"><FileClock :size="18" /><span>提交申请后，这里会显示审核记录。</span></div>
        </section>
      </div>

      <section v-if="!uatMode && ob.status === 'reviewing'" class="demo-panel">

        <div class="demo-actions"><ElButton @click="review('rejected')"><RotateCcw :size="14" /> 模拟驳回</ElButton><ElButton @click="review('approved')"><CheckCircle2 :size="14" /> 模拟通过</ElButton></div>
      </section>
    </div>
  </OnboardingShell>
</template>

<style scoped>
.progress-page{--state:#3656c5;--state-dark:#2945aa;--state-soft:#eef2ff;max-width:940px;margin:auto;padding:4px 0 68px}
.progress-page.reviewing{--state:#bf7312;--state-dark:#8d5208;--state-soft:#fff2dc}
.progress-page.rejected{--state:#ce483f;--state-dark:#a72e28;--state-soft:#fff0ec}
.progress-page.approved{--state:#12946d;--state-dark:#087654;--state-soft:#e7f7f0}
.page-intro{margin-bottom:25px}.eyebrow{margin:0 0 9px;color:#3656c5;font-size:12px;font-weight:700}.eyebrow span{margin:0 7px;color:#596a80}.page-intro h1{margin:0;color:#17233b;font-size:27px;letter-spacing:-.025em}.page-subtitle{margin:7px 0 0;color:#586880;font-size:14px}
.status-stage{display:flex;gap:23px;align-items:flex-start;padding:30px 34px;border:0;border-radius:16px;background:linear-gradient(130deg,var(--state-soft) 0%,#fff 78%)}
.status-symbol{width:53px;height:53px;display:grid;place-items:center;flex:none;border-radius:12px;background:var(--state);color:#fff}
.status-content{flex:1;min-width:0}.status-content h2{margin:8px 0 7px;color:var(--state-dark);font-size:25px;line-height:1.35;letter-spacing:-.02em}.status-content>p{margin:0;color:#40516b;font-size:14px;line-height:1.65}.status-actions{display:flex;gap:9px;margin-top:20px}.status-actions :deep(.el-button){height:37px;border-radius:8px}.status-actions :deep(svg){margin-left:4px}
.opinion{max-width:670px;margin-top:19px;padding:14px 16px;background:rgba(255,255,255,.8);border-radius:10px}.opinion strong{display:block;color:var(--state-dark);font-size:12px}.opinion p{white-space:pre-wrap;overflow-wrap:anywhere;margin:5px 0 0;color:#633e3a;font-size:13px;line-height:1.6}
.opinion p.is-collapsed{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden}.opinion :deep(.el-button){padding:4px 0;margin-top:6px;height:auto}
.detail-grid{display:grid;grid-template-columns:1fr 1fr;gap:38px;margin-top:32px}.detail-section{min-width:0}.detail-section h2{margin:0 0 15px;color:#1b2b45;font-size:16px;font-weight:750}
.facts{margin:0}.facts div{display:grid;grid-template-columns:83px minmax(0,1fr);gap:10px;padding:7px 0;font-size:13px;line-height:1.5}.facts dt{color:#62718a}.facts dd{margin:0;color:#20304a;font-weight:550;overflow-wrap:anywhere}
.timeline{list-style:none;margin:0;padding:1px 0 0 5px}.timeline li{position:relative;margin:0;padding:0 0 15px 18px;border-left:1px solid #dce4ee}.timeline li:last-child{padding-bottom:0;border-left-color:transparent}.timeline-dot{position:absolute;left:-5px;top:4px;width:9px;height:9px;border-radius:50%;background:#3656c5}.timeline li.rejected .timeline-dot{background:#ce483f}.timeline li.approved .timeline-dot{background:#12946d}.event-head{display:flex;justify-content:space-between;gap:8px;align-items:baseline}.event-head strong{color:#20304a;font-size:13px}.event-head time{flex:none;color:#596a80;font-size:11px}.event-actor{margin:4px 0 0;color:#65738a;font-size:12px}.event-opinion{margin:5px 0 0;color:#46566e;font-size:12px;line-height:1.5}.no-events{display:flex;gap:9px;align-items:center;color:#596a80;font-size:13px;padding:2px 0}
.demo-panel{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:35px;padding:0}.demo-panel strong{margin-left:8px;color:#34425a;font-size:13px}.demo-panel p{margin:5px 0 0;color:#68778e;font-size:12px}.demo-mark{padding:2px 5px;border-radius:4px;background:#f0f3f8;color:#69778b;font-size:10px}.demo-actions{display:flex;gap:7px;flex:none}.demo-actions :deep(.el-button){height:34px;border-radius:7px}

</style>

<style scoped>
.demo-panel{justify-content:flex-end;margin-top:20px}.timeline{padding-left:0}.timeline li{border:0;padding-left:24px}.timeline li:not(:last-child)::before{content:"";position:absolute;left:4px;top:9px;bottom:-4px;width:1px;background:#dce4ee}.timeline-dot{left:0;top:4px;width:9px;height:9px}
</style>
