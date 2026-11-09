import { ElMessage } from 'element-plus'
import { enterClientPark } from '@/utils/clientNavigation'
import { uatRouteTarget } from '@/utils/uatAccess'
import { uatMode } from '@/api/uat'
import { createRouter, createWebHashHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import AppShell from '@/components/layout/AppShell.vue'
import { useAcceptanceStore } from '@/stores/acceptance'
import { useCommerceStore } from '@/stores/commerce'
import { useSessionStore } from '@/stores/session'
import { useOnboardingStore } from '@/stores/onboarding'
import { useProductsStore } from '@/stores/products'
import { sharedMode } from '@/api/shared'
import { applicationHome, hasApprovedApplication, isEntryRoute } from '@/utils/onboardingAccess'

const entryPage = () => uatMode ? '/workspace' : sharedMode ? applicationHome(useOnboardingStore()) : useAcceptanceStore().entryStatus === 'approved' || useOnboardingStore().status === 'approved' ? '/park' : '/workspace'

const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'demo-login', component: () => import('@/views/DemoLoginView.vue'), meta: { title: uatMode ? '账号登录' : '重新进入演示' } },
  { path: '/customer-demo', name: 'customer-demo', component: () => import('@/views/CustomerDemoView.vue'), meta: { title: '园区客户端演示' } },
  {
    path: '/',
    component: AppShell,
    children: [
      { path: '', redirect: entryPage },
      {
        path: 'workspace',
        name: 'workspace',
        component: () => import('@/views/WorkspaceView.vue'),
        meta: { title: '工作台' },
      },
      {
        path: 'onboarding',
        component: () => import('@/views/onboarding/OnboardingLayout.vue'),
        children: [
          { path: '', redirect: '/onboarding/start' },
          { path: 'start', name: 'onboarding-start', component: () => import('@/views/onboarding/TypeSelectView.vue'), meta: { title: '供应商入驻' } },
          { path: 'entity', name: 'onboarding-entity', component: () => import('@/views/onboarding/EntityView.vue'), meta: { title: '经营主体' } },
          { path: 'step/:n', name: 'onboarding-step', component: () => import('@/views/onboarding/StepView.vue'), meta: { title: '供应商入驻' } },
          { path: 'progress', name: 'onboarding-progress', component: () => import('@/views/onboarding/ProgressView.vue'), meta: { title: '入驻进度查询' } },
        ],
      },
      { path: 'park', name: 'park', component: () => import('@/views/commerce/ParkView.vue'), meta: { title: '我的园区' } },
      { path: 'shop', redirect: '/shop/info' },
      { path: 'shop/info', name: 'shop-info', component: () => import('@/views/commerce/ShopInfoView.vue'), meta: { title: '店铺资料' } },
      { path: 'shop/cases', name: 'shop-cases', component: () => import('@/views/commerce/CasesView.vue'), meta: { title: '案例管理' } },
      { path: 'service', name: 'service', component: () => import('@/views/service/ServiceView.vue'), meta: { title: '服务管理' } },
      { path: 'service/new', name: 'service-new', component: () => import('@/views/service/ServiceEditorView.vue'), meta: { title: '发布服务' } },
      { path: 'service/edit/:id', name: 'service-edit', component: () => import('@/views/service/ServiceEditorView.vue'), meta: { title: '编辑服务' } },
      { path: 'service/submitted', name: 'service-submitted', component: () => import('@/views/service/ServiceSubmittedView.vue'), meta: { title: '提交成功' } },
      { path: 'product', name: 'product', component: () => import('@/views/procurement/ProductListView.vue'), meta: { title: '商品管理' } },
      { path: 'product/approvals/:id', name: 'product-approvals', component: () => import('@/views/procurement/ProductApprovalsView.vue'), meta: { title: '审批记录' } },
      { path: 'product/detail/:id', name: 'product-detail', component: () => import('@/views/procurement/ProductListView.vue'), meta: { title: '商品详情' } },
      { path: 'product/new', name: 'product-new', component: () => import('@/views/procurement/ProductEditorView.vue'), meta: { title: '发布商品' } },
      { path: 'product/edit/:id', name: 'product-edit', component: () => import('@/views/procurement/ProductEditorView.vue'), meta: { title: '编辑商品' } },
      { path: 'procurement/orders', name: 'procurement-orders', component: () => import('@/views/commerce/ProcurementOrdersView.vue'), meta: { title: '订单管理' } },
      { path: 'order', name: 'order', component: () => import('@/views/commerce/OrdersView.vue'), meta: { title: '订单管理' } },
      { path: 'order/:id', name: 'order-detail', component: () => import('@/views/commerce/OrderDetailView.vue'), meta: { title: '订单详情' } },
      { path: 'aftersale', name: 'aftersale', component: () => import('@/views/commerce/AfterSaleView.vue'), meta: { title: '售后管理' } },
      { path: 'invoice', redirect: '/invoice/open' },
      { path: 'invoice/open', name: 'invoice-open', component: () => import('@/views/commerce/InvoiceOpenView.vue'), meta: { title: '开票申请' } },
      { path: 'invoice/record', name: 'invoice-record', component: () => import('@/views/commerce/InvoiceRecordView.vue'), meta: { title: '开票记录' } },
      { path: 'wallet', name: 'wallet', component: () => import('@/views/commerce/WalletView.vue'), meta: { title: '我的钱包' } },
      { path: 'review', name: 'review', component: () => import('@/views/commerce/ReviewView.vue'), meta: { title: '评价中心' } },
      { path: 'merchant', name: 'merchant', component: () => import('@/views/merchant/MerchantArchiveView.vue'), meta: { title: '商户管理' } },
      { path: 'merchant/change', name: 'merchant-change', component: () => import('@/views/merchant/MerchantChangeView.vue'), meta: { title: '入驻信息变更' } },
      { path: 'settings', name: 'settings', component: () => import('@/views/settings/ProfileView.vue'), meta: { title: '个人信息' } },
      { path: 'application', name: 'uat-application', redirect: '/onboarding/entity' },
      { path: 'applications', name: 'uat-applications', component: () => import('@/views/uat/ApplicationsView.vue'), meta: { title: '入驻审核' } },
      { path: 'settings/member', name: 'settings-member', component: () => import('@/views/settings/MembersView.vue'), meta: { title: '成员管理' } },
      { path: 'settings/invitations', name: 'settings-invitations', component: () => import('@/views/settings/InvitationsView.vue'), meta: { title: '我的邀请' } },
      { path: 'brand/applications', name: 'brand-applications', component: () => import('@/views/procurement/SupplierBrandApplications.vue'), meta: { title: '品牌申请' } },
    ],
  },
]

const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  const session = useSessionStore()
  if (uatMode) {
    if (!session.loaded) { try { await session.refresh() } catch { if (to.path !== '/login') return '/login' } }
    if(session.loggedIn && to.path==='/customer-demo'){const park=typeof to.query.park==='string'?to.query.park:session.user?.currentParkId;try{await enterClientPark(park);return false}catch(e){ElMessage.error(e instanceof Error?e.message:'园区切换失败，请重试');return '/workspace'}}
    const redirect = uatRouteTarget(to.path, session.loggedIn, session.isAdmin, session.canManageSupplier)
    if (redirect) return redirect
    if(session.loggedIn && ['/onboarding/entity','/onboarding/progress'].includes(to.path) || session.loggedIn && to.path.startsWith('/onboarding/step/')){
      const ob=useOnboardingStore()
      try{await ob.loadCloud();if(!ob.activeId)return '/onboarding/start'}catch{/* Layout shows load failure with retry. */}
    }
    if (session.isAdmin && to.path === '/applications') {
      window.location.assign('/operations/#/applications')
      return false
    }
    if (to.path.startsWith('/product/') && to.name !== 'product-new') await useProductsStore().refresh()
    return uatRouteTarget(to.path, session.loggedIn, session.isAdmin, session.canManageSupplier)
  }
  if (!session.loggedIn && to.path !== '/login') return '/login'
  if (session.loggedIn && to.path === '/login') return entryPage()
  const acc = useAcceptanceStore()
  const ob = useOnboardingStore()
  if (sharedMode) acc.setEntryStatus(hasApprovedApplication(ob) ? 'approved' : 'pending')
  else {
    if (to.query.entry === 'approved') acc.setEntryStatus('approved')
    if (to.query.entry === 'pending') acc.setEntryStatus('pending')
  }
  if (acc.entryStatus === 'pending' && !isEntryRoute(to.path)) {
    return '/workspace'
  }
  if (sharedMode && (to.path.startsWith('/product') || to.path.startsWith('/procurement/orders'))) {
    if (ob.draft.supplierType !== 'procurement') return '/park'
    // Lists load their own data and show progress/errors. Do not freeze the
    // previous page while a slow network request is still pending.
    if (to.name !== 'product' && to.name !== 'procurement-orders') await useProductsStore().refresh()
    // The user can switch subjects while the first request is in flight.
    if (!hasApprovedApplication(ob)) return '/workspace'
    if (ob.draft.supplierType !== 'procurement') return '/park'
  }
  if (to.path === '/service/new' && !useCommerceStore().data.walletOpen) return '/wallet'
})

router.afterEach((to) => {
  const title = (to.meta.title as string) || '工作台'
  document.title = `${title} · 万联易达供应商端`
})

export default router
