<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bell, ChevronDown, LogOut, User, PanelLeftClose, PanelLeftOpen, Building2, Plus } from 'lucide-vue-next'
import { ElBadge, ElButton, ElDialog, ElDropdown, ElDropdownItem, ElDropdownMenu, ElMessage, ElMessageBox, ElOption, ElOptionGroup, ElSelect } from 'element-plus'
import { useAcceptanceStore } from '@/stores/acceptance'
import { useOnboardingStore } from '@/stores/onboarding'
import { useProfileStore } from '@/stores/profile'
import { useSessionStore } from '@/stores/session'
import { enterClientPark } from '@/utils/clientNavigation'
import { uatMode } from '@/api/uat'
import { sharedMode } from '@/api/shared'
import { useCommerceStore } from '@/stores/commerce'
import { hasApprovedApplication } from '@/utils/onboardingAccess'

const acc = useAcceptanceStore()
const ob = useOnboardingStore()
const profile = useProfileStore()
const session = useSessionStore()
const commerce = useCommerceStore()
const router = useRouter()
const route = useRoute()
const switching=ref(false)
const supplierSelect=ref<InstanceType<typeof ElSelect>>()
const supplierRoles={owner:'负责人',admin:'管理员',operator:'操作员'}
const inApplication=computed(()=>route.path.startsWith('/onboarding/'))
const selectedSubject=computed(()=>!uatMode?ob.activeId:inApplication.value?(route.path==='/onboarding/start'?'':`application:${ob.activeId}`):session.canManageSupplier?`supplier:${session.user?.supplierId}`:ob.activeId?`application:${ob.activeId}`:'')
const collapsed = defineModel<boolean>('collapsed', { default: false })
const isPending = computed(() => uatMode ? inApplication.value || !session.canManageSupplier : acc.entryStatus === 'pending')
const customerParks = computed(() => uatMode && !session.canManageSupplier ? commerce.joinedParks.filter(p=>session.user?.parkIds.includes(p.id)) : commerce.joinedParks)
onMounted(async()=>{if(!uatMode)return;await Promise.allSettled([profile.loadCloud(),ob.loadCloud(),commerce.refreshParks(),...(session.canManageSupplier?[commerce.refreshShop()]:[])])})
const entryText = computed(() => isPending.value
  ? { draft: '待提交', reviewing: '审核中', rejected: '已驳回', approved: '待提交' }[ob.status]
  : '已通过')
const entryTone = computed(() => isPending.value ? ob.status : 'approved')
const statusLabels = { draft: '待提交', reviewing: '审核中', rejected: '已驳回', approved: '已通过' }

const customerDialog = ref(false)
const customerPark = ref('')
const openOperations = () => window.location.assign('/operations/')
const displayStatus = (item: {id:string;status:string}) => item.id === ob.activeId && acc.entryStatus === 'approved' ? '已通过' : statusLabels[item.status as keyof typeof statusLabels]
async function switchApplication(id: string) {
  if(uatMode){
    if(switching.value)return
    switching.value=true
    try{
      if(id==='__new__'){await ob.loadCloud();if(inApplication.value&&ob.activeId&&['draft','rejected'].includes(ob.status))await ob.saveDraft();await router.push('/onboarding/start');return}
      if(id.startsWith('supplier:')){
        if(inApplication.value&&ob.activeId&&['draft','rejected'].includes(ob.status))await ob.saveDraft()
        const navigation=await router.push('/workspace');if(navigation&&router.currentRoute.value.path!=='/workspace')return
        await session.switchSupplier(id.slice(9))
        ElMessage.success(`已切换至${session.user?.supplierName || '所选供应商'}`)
      }else if(id.startsWith('application:')){
        await ob.selectApplication(id.slice(12))
        await router.push(['reviewing','rejected','approved'].includes(ob.status)?'/onboarding/progress':ob.entityVerified?`/onboarding/step/${Math.max(1,ob.maxStep)}`:'/onboarding/entity')
      }
    }catch(error){ElMessage.error(error instanceof Error?error.message:'切换失败，请重试')}
    finally{switching.value=false}
    return
  }
  if (id === '__procurement_demo__') {
    const existing = ob.applications.find(item => item.draft.supplierType === 'procurement' && hasApprovedApplication(item))
    if (existing) { switchApplication(existing.id); return }
    await ob.createApplication()
    ob.draft.supplierType = 'procurement'
    ob.draft.entityName = '集采供应商（演示）'
    ob.draft.creditCode = '91310000MA1FL8X21C'
    ob.draft.serviceName = '集采供应商（演示）'
    ob.fillDemoAll()
    if (!(await ob.submit())) { acc.setEntryStatus('pending'); ElMessage.warning('集采演示资料需要补充后提交'); router.push('/onboarding/step/5'); return }
    ob.simulateReview('approved')
    acc.setEntryStatus('approved')
    acc.setDataState('ready')
    const navigation = await router.push('/product')
    if (!navigation || router.currentRoute.value.path === '/product') ElMessage.success('已进入集采供应商演示')
    else ElMessage.info('演示主体已切换，可从左侧进入商品管理')
    return
  }
  if (id === '__new__') {
    await ob.createApplication()
    acc.setEntryStatus('pending')
    router.push('/workspace')
    return
  }
  const retainPreview = !sharedMode && id === ob.activeId && acc.entryStatus === 'approved'
  if (!(await ob.selectApplication(id))) return
  acc.setEntryStatus(hasApprovedApplication(ob) || retainPreview ? 'approved' : 'pending')
  if (acc.entryStatus === 'approved') router.push(ob.draft.supplierType === 'procurement' ? '/product' : '/park')
  else if (ob.status === 'reviewing' || ob.status === 'rejected') router.push('/onboarding/progress')
  else router.push(ob.entityVerified ? `/onboarding/step/${Math.max(1, ob.maxStep)}` : '/onboarding/entity')
}
async function switchCustomer() {
  if (!customerPark.value) return
  const park = customerParks.value.find(p => p.id === customerPark.value)
  if (!park) return
  if(!uatMode)sessionStorage.setItem('gysd-demo-customer-park', park.name)
  try{if(sharedMode)await enterClientPark(park.id);else await router.push('/customer-demo');customerDialog.value=false}catch(e){ElMessage.error(e instanceof Error?e.message:'园区切换失败，请重试')}
}
async function logout() {
  try {
    await ElMessageBox.confirm('是否确认退出？', '退出登录', {
      customClass: 'ob-confirm-box', confirmButtonText: '确认退出', cancelButtonText: '取消', type: 'warning',
    })
  } catch { return }
  try{await session.logout();if(uatMode)window.location.assign(import.meta.env.BASE_URL+'#/login');else await router.replace('/login')}catch(e){ElMessage.error(e instanceof Error?e.message:'退出失败，请重试')}
}
</script>

<template>
  <header class="topbar">
    <div class="topbar-left">
      <a href="#/workspace" class="brand" aria-label="万联易达供应商端">
        <img v-if="collapsed" src="/zqyq-logo-icon.png" alt="" class="brand-icon" />
        <img v-else src="/zqyq-logo-all.png" alt="万联易达集团" class="brand-image" />
      </a>
    </div>

    <button class="sidebar-toggle" type="button" :aria-label="collapsed ? '展开侧栏' : '收起侧栏'" @click="collapsed = !collapsed">
      <PanelLeftOpen v-if="collapsed" :size="18" />
      <PanelLeftClose v-else :size="18" />
    </button>

    <div class="topbar-right">
      <span
        v-if="uatMode ? inApplication && route.path !== '/onboarding/start' || !session.canManageSupplier : acc.entryStatus !== 'approved'" class="entry-status"
        :class="[entryTone, { pending: isPending }]"
        title="供应商入驻状态"
      >
        <span class="entry-dot" />
        入驻：{{ entryText }}
      </span>

      <div class="supplier-switch">
        <span>切换供应商</span>
        <ElSelect ref="supplierSelect" :placeholder="uatMode && (route.path==='/onboarding/start' || !session.suppliers.length) ? '供应商入驻' : '选择供应商'" :model-value="selectedSubject" :disabled="switching" :loading="switching" class="supplier-select" popper-class="subject-popper" aria-label="切换主体" @change="switchApplication">
          <template v-if="uatMode">
            <ElOptionGroup v-if="session.suppliers.length" label="我的供应商">
              <ElOption v-for="item in session.suppliers" :key="item.id" :value="`supplier:${item.id}`" :label="item.name">
                <div class="subject-option"><strong>{{item.name}}</strong><small>{{item.supplierType==='service'?'企业服务供应商':'集采供应商'}} · {{supplierRoles[item.role]}}</small><span v-if="item.id===session.user?.supplierId" class="subject-state approved">当前</span></div>
              </ElOption>
            </ElOptionGroup>
            <ElOptionGroup v-if="ob.applications.length" label="我的入驻申请">
              <ElOption v-for="item in ob.applications" :key="item.id" :value="`application:${item.id}`" :label="`${item.draft.serviceName || item.draft.entityName || '未命名申请'} · ${statusLabels[item.status]}`">
                <div class="subject-option"><strong>{{item.draft.serviceName || item.draft.entityName || '未命名申请'}}</strong><small>{{item.draft.supplierType==='service'?'企业服务供应商':'集采供应商'}} · {{item.draft.park || '园区待选择'}}</small><span class="subject-state" :class="item.status">{{statusLabels[item.status]}}</span></div>
              </ElOption>
            </ElOptionGroup>
          </template><template v-else>
          <ElOption v-if="!ob.entityVerified" :value="ob.activeId" :label="ob.draft.entityName ? ob.draft.entityName + ' · 待核验申请' : '个人账号 · 新申请'" />
          <ElOption v-if="!ob.applications.some(a => a.draft.supplierType === 'procurement' && hasApprovedApplication(a))" value="__procurement_demo__" label="进入集采供应商演示"><div class="subject-new"><Plus :size="15" /> 进入集采供应商演示</div></ElOption>
          <ElOption v-for="item in ob.applications.filter(a => a.entityVerified || (a.id !== ob.activeId && a.draft.entityName))" :key="item.id" :value="item.id" :label="`${item.draft.entityName} · ${item.draft.supplierType === 'procurement' ? '集采供应商' : '服务商'} · ${displayStatus(item)}`">
            <div class="subject-option">
              <strong>{{ item.draft.entityName }}</strong>
              <small>{{ item.draft.supplierType === 'procurement' ? '集采供应商' : '服务商' }} · 管理员 · {{ item.draft.creditCode || '主体信息待完善' }}</small>
              <span class="subject-state" :class="item.status">{{ displayStatus(item) }}</span>
            </div>
          </ElOption>
          <ElOption value="__new__" label="供应商入驻"><div class="subject-new"><Plus :size="15" /> 供应商入驻</div></ElOption>
        </template><template v-if="uatMode" #footer><button type="button" class="subject-new subject-entry" :disabled="switching" @click="supplierSelect?.blur(); switchApplication('__new__')"><Plus :size="15" />供应商入驻</button></template></ElSelect>
      </div>

      <ElBadge :value="uatMode ? 0 : 2" :hidden="uatMode" :max="99">
        <ElButton text circle aria-label="消息通知" class="icon-btn" @click="uatMode && ElMessage.info('通知服务尚未接入')">
          <Bell :size="18" stroke-width="1.7" />
        </ElButton>
      </ElBadge>

      <ElDropdown trigger="click" placement="bottom-end">
        <button class="user-chip" type="button">
          <span class="avatar"><img v-if="profile.avatar" :src="profile.avatar" alt="" />{{ profile.avatar ? '' : profile.name.slice(0, 1) }}</span>
          <span class="user-meta">
            <strong>{{ profile.name }}</strong>
            <small>{{ uatMode && session.isAdmin ? '平台管理员' : uatMode && session.canManageSupplier ? session.user?.supplierName || '当前供应商' : ob.draft.serviceName || '个人账号' }}</small>
          </span>
          <ChevronDown :size="14" class="chev" />
        </button>
        <template #dropdown>
          <ElDropdownMenu>
            <ElDropdownItem :icon="User" @click="router.push('/settings')">个人信息</ElDropdownItem>
            <ElDropdownItem :icon="Building2" :disabled="!customerParks.length" @click="customerDialog=true">切换园区客户</ElDropdownItem>
            <ElDropdownItem v-if="uatMode && session.isAdmin" :icon="Building2" @click="openOperations">运营管理后台</ElDropdownItem>
            <ElDropdownItem v-if="uatMode && session.isAdmin" :icon="Building2" @click="router.push('/applications')">入驻申请审核</ElDropdownItem>
            <ElDropdownItem :icon="LogOut" divided @click="logout">退出登录</ElDropdownItem>
          </ElDropdownMenu>
        </template>
      </ElDropdown>
    </div>
    <ElDialog v-model="customerDialog" title="切换园区客户" width="420px" append-to-body>
      <p class="customer-copy">{{uatMode ? '选择已加入的园区进入客户端。' : '选择要进入的园区客户端演示视角。'}}</p>
      <ElSelect v-model="customerPark" placeholder="选择已加入园区" style="width:100%"><ElOption v-for="park in customerParks" :key="park.id" :label="park.name" :value="park.id" /></ElSelect>
      <template #footer><ElButton @click="customerDialog=false">取消</ElButton><ElButton type="primary" :disabled="!customerPark" @click="switchCustomer">进入园区客户端</ElButton></template>
    </ElDialog>
  </header>
</template>

<style scoped>
.customer-copy{margin:0 0 14px;color:#62728b;font-size:13px}
.topbar {
  height: var(--topbar-h);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px 0 0;
  background: var(--bg-topbar);
  border-bottom: 1px solid var(--border-light);
  z-index: 40;
}

.brand {
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--sidebar-w);
  height: var(--topbar-h);
  padding: 0 9px;
  background: #17233b;
  transition: background var(--t-fast);
}
.brand:hover {
  background: #213657;
}
.brand-image { display: block; width: 157px; height: auto; max-height: 36px; object-fit: contain; }
.brand-icon { display: block; width: 30px; height: 30px; object-fit: contain; }
.topbar:has(.brand-icon) .brand { width: var(--sidebar-w-collapsed); }
.sidebar-toggle { width: 32px; height: 32px; display: grid; place-items: center; flex: none; margin-left: 10px; border: 0; border-radius: 8px; background: transparent; color: #63728a; cursor: pointer; }
.sidebar-toggle:hover { background: #eef2f8; color: #233c69; }

.topbar-right {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-left: auto;
}

.entry-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--status-success);
  background: var(--status-success-soft);
  border: 1px solid rgba(22, 163, 74, 0.15);
}
.entry-status.pending {
  color: var(--brand);
  background: var(--brand-soft);
  border-color: rgba(59, 99, 211, 0.18);
}
.entry-status.pending .entry-dot {
  background: var(--brand);
}
.entry-status.pending.reviewing { color: #91580e; background: #fff4df; border-color: #f0dcb8; }
.entry-status.pending.reviewing .entry-dot { background: #c2812a; }
.entry-status.pending.rejected { color: #a93c34; background: #fff0ed; border-color: #f3d3cf; }
.entry-status.pending.rejected .entry-dot { background: #c55349; }
.entry-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--status-success);
}

.icon-btn {
  color: var(--text-secondary);
}
.icon-btn:hover {
  color: var(--text-primary);
}

.user-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  border: none;
  background: transparent;
  padding: 4px 6px 4px 4px;
  border-radius: 8px;
  cursor: pointer;
  transition: background var(--t-fast);
}
.user-chip:hover {
  background: var(--bg-hover);
}

.avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 700;
  font-size: 13px;
  color: #fff;
  background: var(--brand-gradient);
}
.avatar img{width:100%;height:100%;object-fit:cover;border-radius:50%}

.user-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.25;
}
.user-meta strong {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-primary);
}
.user-meta small {
  font-size: 11.5px;
  color: var(--text-placeholder);
}

.chev {
  color: var(--text-placeholder);
}

.supplier-switch { display: flex; align-items: center; gap: 7px; color: var(--text-secondary); font-size: 12px; }
.supplier-select { width: 246px; }
.supplier-select :deep(.el-select__wrapper) { min-height: 34px; border-radius: 8px; box-shadow: 0 0 0 1px #d8e0ed inset; padding-inline: 10px; }
.supplier-select :deep(.el-select__wrapper:hover) { box-shadow: 0 0 0 1px #9eb0d7 inset; }
.supplier-select :deep(.el-select__selected-item) { color: #233551; font-weight: 600; font-size: 12px; }
.subject-entry{width:100%;border:0;background:transparent;padding:4px 2px;cursor:pointer;text-align:left}.subject-entry:hover{color:var(--brand)}.subject-new{display:flex;align-items:center;gap:7px;color:#3656c5;font-weight:650}

</style>
