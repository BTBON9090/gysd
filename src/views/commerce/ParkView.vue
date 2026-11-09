<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import { ElButton, ElInput, ElMessage, ElMessageBox, ElTag } from 'element-plus'
import { ArrowUpRight, Building2, Check, ClipboardList, ExternalLink, MapPin, MapPinned, MessageSquareText, Plus, Search, Store } from 'lucide-vue-next'
import { useOnboardingStore } from '@/stores/onboarding'
import { useRouter } from 'vue-router'
import { useCommerceStore, type Park } from '@/stores/commerce'
import { enterClientPark } from '@/utils/clientNavigation'
import { uatMode } from '@/api/uat'
import { useSessionStore } from '@/stores/session'
import { useProductsStore } from '@/stores/products'
import { useSupplierOverviewStore } from '@/stores/supplierOverview'
import { sharedMode, sharedRequest } from '@/api/shared'

const c = useCommerceStore()
const procurement = computed(() => uatMode || useOnboardingStore().draft.supplierType === 'procurement')
const router = useRouter(),session=useSessionStore(),products=useProductsStore(),overview=uatMode?useSupplierOverviewStore():null
const joined=computed(()=>c.joinedParks)
type ParkApplication={parkId:string;status:'reviewing'|'approved'|'rejected';reason?:string}
const allParks=ref<Park[]>([]),applications=ref<ParkApplication[]>([]),parkError=ref(''),parkLoading=ref(false),submitting=ref('')
const availableParks=computed(()=>uatMode ? allParks.value.filter(park=>!joined.value.some(item=>item.id===park.id)) : c.availableParks)
const appFor=(id:string)=>applications.value.find(item=>item.parkId===id)
const canApply=computed(()=>['owner','admin'].includes(session.user?.supplierRole||''))
async function loadParks(){
  if(!sharedMode)return
  const scope=session.supplierScope
  parkLoading.value=true;parkError.value='';allParks.value=[];applications.value=[]
  try{if(uatMode){const [parks,result]=await Promise.all([sharedRequest<Park[]>('/parks'),sharedRequest<{applications:ParkApplication[]}>('/supplier/park-applications'),c.refreshParks()]);if(scope!==session.supplierScope)return;allParks.value=parks;applications.value=result.applications;await overview?.load()}else await c.refreshParks();if(c.parkLoadError)throw new Error(c.parkLoadError)}
  catch(error){if(scope===session.supplierScope)parkError.value=error instanceof Error?error.message:'园区加载失败'}finally{if(scope===session.supplierScope)parkLoading.value=false}
}
onMounted(()=>void loadParks())
watch(()=>session.supplierScope,()=>{if(uatMode)void loadParks()})
const keyword = ref('')
const available = computed(() => availableParks.value.filter(park => (park.name + park.address).includes(keyword.value.trim())))
function count(parkId: string, kind: 'service' | 'order' | 'review') {
  if(uatMode){if(kind==='service')return products?.products.filter(p=>p.parkStatuses?.[parkId]==='on_sale'||p.status==='on_sale'&&p.parkIds.includes(parkId)).length||0;if(kind==='order')return overview?.orders.filter(o=>o.items.some(i=>i.parkId===parkId)).length||0;return '—'}
  if(procurement.value && kind==='service')return products.products.filter(p=>p.parkStatuses?.[parkId]==='on_sale'||p.status==='on_sale'&&p.parkIds.includes(parkId)).length
  if (kind === 'service') return c.data.services.filter(service => service.listings[parkId]?.status === 'on_sale').length
  if (kind === 'order') return c.data.orders.filter(order => order.parkId === parkId).length
  return c.data.reviews.filter(review => review.parkId === parkId).length
}
async function join(parkId: string, name: string) {
  const originalScope=session.supplierScope, actorId=session.user?.id
  try {
    if(uatMode&&!canApply.value){ElMessage.warning('仅供应商负责人或管理员可以申请园区');return}
    await ElMessageBox.confirm(uatMode?`确认向「${name}」提交申请？运营审核通过后，供应商才能在该园区供货。`:`确认加入「${name}」？加入后可进入该园区客户端。`, '确认申请加入', { confirmButtonText: uatMode?'提交申请':'确认加入', cancelButtonText: '取消' })
    if(uatMode){if(originalScope!==session.supplierScope||actorId!==session.user?.id)throw new Error('供应商已切换，请重新提交申请');const scope=originalScope;submitting.value=parkId;await sharedRequest('/supplier/park-applications',{method:'POST',body:JSON.stringify({expectedUserId:actorId,parkId})});if(scope!==session.supplierScope)return;ElMessage.success('申请已提交，等待运营审核');await loadParks()}else if(await c.joinPark(parkId))ElMessage.success('已加入园区')
  } catch(error) { if(error instanceof Error) ElMessage.error(error.message) }finally{submitting.value=''}
}
function go(kind: string, parkId: string) { router.push({ path: procurement.value?(kind==='service'?'/product':kind==='order'?'/procurement/orders':'/review'):`/${kind}`, query: { park: parkId } }) }
async function client(parkId: string) {try{if(sharedMode)await enterClientPark(parkId);else await router.push({path:'/customer-demo',query:{park:parkId}})}catch(e){ElMessage.error(e instanceof Error?e.message:'园区切换失败，请重试')}}
</script>

<template>
  <div class="biz-page park-page" :class="{ 'no-available': !availableParks.length }">
    <header class="biz-head park-head">
      <div class="park-heading">
        <span class="park-heading-icon"><MapPinned :size="25" :stroke-width="1.9" /></span>
        <div><h1>我的园区</h1></div>
      </div>
      <div class="park-overview"><span><b>{{ joined.length }}</b> 已加入</span><i></i><span><b>{{ availableParks.length }}</b> 可申请</span></div>
    </header>

    <p v-if="parkError" role="alert">{{ parkError }} <ElButton text type="primary" @click="loadParks">重新加载</ElButton></p>
    <p v-if="uatMode && !canApply">园区申请由当前供应商负责人或管理员提交。</p>
    <section class="park-group joined-group">
      <div class="park-group-head"><div><h2>已加入园区 <span>{{ joined.length }}</span></h2></div></div>
      <div class="park-grid">
        <article v-for="park in joined" :key="park.id" class="park-card joined-card">
          <div class="park-card-top"><span class="park-card-icon"><Building2 :size="21" /></span><ElTag type="success" effect="light"><Check :size="13" /> 已加入</ElTag></div>
          <h3>{{ park.name }}</h3>

          <p class="park-date">加入时间 {{ park.joinedAt?.slice(0, 10) || '—' }}</p>
          <div class="park-stats">
            <button type="button" @click="go('service', park.id)"><strong>{{ count(park.id, 'service') }}</strong><span><Store :size="14" />{{procurement?'已上架商品':'已上架服务'}}</span><ArrowUpRight :size="13" class="stat-arrow" /></button>
            <button type="button" @click="go('order', park.id)"><strong>{{ count(park.id, 'order') }}</strong><span><ClipboardList :size="14" />订单</span><ArrowUpRight :size="13" class="stat-arrow" /></button>
            <button type="button" @click="go('review', park.id)"><strong>{{ count(park.id, 'review') }}</strong><span><MessageSquareText :size="14" />评价</span><ArrowUpRight :size="13" class="stat-arrow" /></button>
          </div>
          <footer><ElButton text type="primary" @click="client(park.id)">查看园区客户端 <ExternalLink :size="14" /></ElButton></footer>
        </article>
      </div>
    </section>

    <section class="park-group available-group">
      <div class="park-group-head"><div><h2>可申请园区 <span>{{ availableParks.length }}</span></h2></div><ElInput v-model="keyword" clearable placeholder="搜索园区名称或地址"><template #prefix><Search :size="15" /></template></ElInput></div>
      <div v-if="parkLoading" class="biz-empty">正在读取园区…</div><div v-else-if="parkError" class="biz-empty">园区列表读取失败，请重试。</div><div v-else-if="!available.length" class="biz-empty"><h3>{{ keyword ? '暂无匹配园区' : '暂无可申请园区' }}</h3><p>{{ keyword ? '试试其他园区名称或地址。' : '当前没有更多可申请园区。' }}</p></div>
      <div v-else class="park-grid">
        <article v-for="park in available" :key="park.id" class="park-card available-card">
          <div class="park-card-top"><span class="park-card-icon"><MapPin :size="20" /></span><span class="available-label">{{appFor(park.id)?.status==='reviewing'?'审核中':appFor(park.id)?.status==='rejected'?'已驳回':'开放申请'}}</span></div>
          <h3>{{ park.name }}</h3>
          <p v-if="appFor(park.id)?.status==='reviewing'" class="park-meta">申请审核中，审核通过后方可供货。</p><p v-else-if="appFor(park.id)?.status==='rejected'" class="park-meta">申请已驳回：{{appFor(park.id)?.reason || '请联系运营'}} </p>
          <footer><ElButton type="primary" :disabled="uatMode && (!canApply || appFor(park.id)?.status==='reviewing' || !!submitting)" :loading="submitting===park.id" @click="join(park.id, park.name)"><Plus :size="14" /> {{appFor(park.id)?.status==='reviewing'?'审核中':appFor(park.id)?.status==='rejected'?'重新申请':'申请加入'}}</ElButton><ElButton text @click="client(park.id)">查看园区客户端 <ExternalLink :size="14" /></ElButton></footer>
        </article>
      </div>
    </section>
  </div>
</template>

<style scoped>
.park-page{max-width:var(--biz-content-width)}.park-head{align-items:center;margin-bottom:34px}.park-heading{display:flex;align-items:center;gap:16px}.park-heading-icon{width:48px;height:48px;display:grid;place-items:center;flex:none;border-radius:12px;background:#e9efff;color:#3659c2}.park-overview{display:flex;align-items:center;gap:18px;border:1px solid #e1e8f3;border-radius:9px;padding:10px 16px;color:#687991;font-size:13px;background:#fff}.park-overview b{font-size:19px;color:#2447ac;margin-right:4px}.park-overview i{width:1px;height:22px;background:#e2e8f2}.park-group{padding-top:23px;margin-top:24px;border-top:1px solid #e4eaf3}.park-group-head{margin-bottom:16px}.park-group-head h2{margin:0 0 3px;font-size:17px;color:#1f2e48}.park-group-head h2 span{display:inline-grid;place-items:center;min-width:21px;height:21px;margin-left:7px;padding:0 5px;border-radius:6px;background:#edf2ff;color:#3458bd;font-size:12px}.park-group-head p{margin:0;color:#596a80;font-size:12px}.park-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.joined-group .park-grid:has(> :only-child){grid-template-columns:1fr}.park-card{min-width:0;border:1px solid #dfe6f1;border-radius:12px;background:#fff;padding:20px 21px 15px}.park-card-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:14px}.park-card-icon{width:38px;height:38px;border-radius:9px;display:grid;place-items:center;background:#eaf0ff;color:#3659c2}.park-card h3{margin:0 0 8px;font-size:17px;line-height:1.45;color:#1d2c46}.park-meta{display:flex;align-items:center;gap:5px;margin:0;color:#596a80;font-size:12px}.park-meta svg{flex:none}.park-date{margin:11px 0 0;color:#596a80;font-size:12px}.park-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;margin-top:20px;padding:15px 0;border-top:1px solid #e6ebf4;border-bottom:1px solid #e6ebf4}.park-stats button{position:relative;min-width:0;display:grid;grid-template-columns:18px 1fr;column-gap:4px;align-items:center;text-align:left;border:0;border-right:1px solid #e7ecf4;background:transparent;padding:0 12px;color:#6c7d98;cursor:pointer}.park-stats button:first-child{padding-left:0}.park-stats button:last-child{border-right:0;padding-right:0}.park-stats strong{font-size:22px;line-height:1.1;color:#223c75;font-variant-numeric:tabular-nums}.park-stats button>span{grid-column:1/-1;margin-top:7px;font-size:12px;white-space:nowrap}.park-stats button:hover strong,.park-stats button:hover .stat-arrow{color:#3459c8}.stat-arrow{position:absolute;right:9px;top:3px;opacity:0}.park-stats button:hover .stat-arrow{opacity:1}.park-card footer{display:flex;align-items:center;gap:8px;margin-top:11px;flex-wrap:wrap}.park-card footer :deep(.el-button){margin-left:0}.available-group{margin-top:31px}.available-group .park-group-head h2 span{background:#f0f3f7;color:#687991}.available-card{background:#fbfcff;border-style:dashed}.available-card .park-card-icon{background:#f1f4f9;color:#6c7d97}.available-label{font-size:12px;color:#596a80;background:#eff2f7;border-radius:6px;padding:4px 7px}.available-card footer{margin-top:20px}.available-card .park-meta{margin-top:13px}
</style>

<style scoped>
.park-page{display:flex;flex-direction:column}.park-head{order:0;margin-bottom:11px}.available-group{order:1;margin-top:0;padding-top:18px;border-top:1px solid #e4eaf3}.joined-group{order:2;margin-top:29px;padding-top:23px}.park-group-head{display:flex;align-items:center;justify-content:space-between;gap:20px}.park-group-head :deep(.el-input){max-width:250px}.park-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.joined-group .park-grid:has(> :only-child){grid-template-columns:repeat(3,minmax(0,1fr))}.park-card{padding:15px 16px 12px}.park-card-top{margin-bottom:8px}.park-card-icon{width:32px;height:32px}.park-card h3{font-size:14px;margin:0 0 6px}.park-meta{font-size:11px}.park-date{font-size:11px;margin-top:5px}.park-stats{margin-top:12px;padding:11px 0}.park-stats button{padding:0 7px;grid-template-columns:14px 1fr}.park-stats strong{font-size:17px}.park-stats button>span{font-size:10px;margin-top:4px}.park-card footer{margin-top:8px}.available-card{border-style:solid;background:#fff}.available-card footer{margin-top:14px}.park-pagination{display:flex;justify-content:space-between;align-items:center;padding-top:16px;color:#596a80;font-size:12px}

</style>

<style scoped>
.park-page{min-width:800px}
.park-page.no-available .joined-group{order:1;margin-top:0;padding-top:18px}.park-page.no-available .available-group{order:2;margin-top:27px;padding-top:20px}.park-page.no-available .available-group .biz-empty{padding:20px}.park-page.no-available .available-group .biz-empty:before{width:32px;height:32px;margin-bottom:7px;background-size:18px}
.park-card-top :deep(.el-tag){display:inline-flex;align-items:center;gap:4px;line-height:1;white-space:nowrap}
.park-card-top :deep(.el-tag svg){flex:none}
.park-group-head{margin-bottom:13px}.park-card-top{margin-bottom:10px}.park-card h3{margin-bottom:5px}.park-date{margin-top:6px}
</style>

<style scoped>
.park-page .joined-group{order:1;margin-top:0;padding-top:20px;border-top:0}.park-page .available-group{order:2;margin-top:24px;padding-top:24px}.park-grid,.joined-group .park-grid:has(> :only-child){grid-template-columns:repeat(auto-fill,minmax(350px,1fr));gap:16px}.joined-card{padding:20px}.park-card h3{font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.park-stats button{display:flex;flex-direction:column;align-items:flex-start;gap:9px}.park-stats button>span{display:flex;align-items:center;gap:4px;font-size:11px;margin:0}.park-stats strong{font-size:24px}.park-stats{padding:16px 0;margin-top:16px}.available-group .park-grid{grid-template-columns:repeat(auto-fill,minmax(275px,1fr));gap:12px}.available-card{padding:15px 16px;background:#fafbfd;position:relative}.available-card .park-card-top{display:none}.available-card h3{font-size:13px}.available-card .park-meta{margin-top:6px}.available-card footer{margin-top:14px;gap:4px}.available-card footer :deep(.el-button){font-size:12px}.available-card footer :deep(.el-button--primary:not(.is-text)){height:28px;padding:0 10px}
</style>

<style scoped>
.park-group-head h2{display:flex;align-items:center;gap:8px}.park-group-head h2 span{margin:0;display:inline-flex;align-items:center;justify-content:center;line-height:1;height:22px}.park-stats{border:0;padding:14px 0 4px;margin-top:10px}.park-stats button+button{border-left:0}.park-card{padding:18px}.joined-card .park-stats{border-bottom:0}
</style>

<style scoped>
.park-stats button{border-right:0}
</style>
