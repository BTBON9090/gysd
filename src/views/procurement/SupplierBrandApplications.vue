<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElButton, ElDialog, ElInput, ElMessage, ElMessageBox, ElTag } from 'element-plus'
import { Plus, RefreshCw, Tag } from 'lucide-vue-next'
import { uatMode } from '@/api/uat'
import { sharedRequest } from '@/api/shared'
import { useSessionStore } from '@/stores/session'

type BrandRequest = { id:string; name:string; english:string; initial:string; description:string; image?:string; status:'pending'|'approved'|'rejected'|'withdrawn'; version:number; reason?:string; submittedAt?:string; reviewedAt?:string }
const session=useSessionStore(), router=useRouter()
const isManager=computed(()=>['owner','admin'].includes((session.user as (typeof session.user & {supplierRole?:string}))?.supplierRole || (session.canManageSupplier?'owner':'')))
const requests=ref<BrandRequest[]>([]),loading=ref(false),saving=ref(false),visible=ref(false),loadError=ref(''),filter=ref('')
const form=reactive({name:'',english:'',initial:'',description:''})
const rows=computed(()=>requests.value.filter(item=>`${item.name} ${item.english}`.toLowerCase().includes(filter.value.trim().toLowerCase())))
const labels={pending:'待审核',approved:'已通过',rejected:'已驳回',withdrawn:'已撤回'} as const
function format(value?:string){if(!value)return '—';const date=new Date(value);return Number.isNaN(+date)?value:date.toLocaleString('zh-CN',{hour12:false})}
type Identity={expectedUserId:string;supplierId:string}
const loadedIdentity=ref<Identity|null>(null),dialogIdentity=ref<Identity|null>(null)
let loadGeneration=0
function identity():Identity|null {const u=session.user;return u?.id && u.supplierId ? {expectedUserId:u.id,supplierId:u.supplierId}:null}
function sameIdentity(a:Identity|null,b:Identity|null){return !!a && !!b && a.expectedUserId===b.expectedUserId && a.supplierId===b.supplierId}
async function load(){const current=identity(),generation=++loadGeneration;loading.value=true;loadError.value='';try{const result=await sharedRequest<{applications:BrandRequest[]}>('/supplier/brand-applications');if(generation===loadGeneration && sameIdentity(current,identity())){requests.value=result.applications;loadedIdentity.value=current}}catch(error){if(generation===loadGeneration && sameIdentity(current,identity())){requests.value=[];loadedIdentity.value=null;loadError.value=error instanceof Error?error.message:'品牌申请加载失败'}}finally{if(generation===loadGeneration)loading.value=false}}
async function reviewPreview(id:string,status:'approved'|'rejected'){(await import('@/dev/reviewedUiApi')).reviewDemoBrand(id,status);await load()}
function open(){if(!sameIdentity(loadedIdentity.value,identity())){ElMessage.warning('账号已变化，请刷新后操作');return}dialogIdentity.value={...loadedIdentity.value!};Object.assign(form,{name:'',english:'',initial:'',description:''});visible.value=true}
async function submit(){const actor=dialogIdentity.value;if(!sameIdentity(actor,identity())){visible.value=false;ElMessage.warning('账号已变化，请刷新后重试');return}if(!form.name.trim()){ElMessage.warning('请填写品牌名称');return}if(saving.value)return;saving.value=true;try{await sharedRequest('/supplier/brand-applications',{method:'POST',body:JSON.stringify({...form,...actor,name:form.name.trim(),english:form.english.trim(),initial:form.initial.trim(),description:form.description.trim(),image:''})});visible.value=false;if(sameIdentity(actor,identity())){ElMessage.success('品牌申请已提交，等待运营审核');await load()}}catch(error){if(sameIdentity(actor,identity()))ElMessage.error(error instanceof Error?error.message:'提交失败')}finally{saving.value=false}}
async function withdraw(item:BrandRequest){const actor=loadedIdentity.value;if(!sameIdentity(actor,identity())){ElMessage.warning('账号已变化，请刷新后操作');return}try{await ElMessageBox.confirm(`确认撤回「${item.name}」的品牌申请？`,'撤回申请',{type:'warning',confirmButtonText:'确认撤回',cancelButtonText:'取消'})}catch{return}if(!sameIdentity(actor,identity())){ElMessage.warning('账号已变化，请刷新后重试');return}if(saving.value)return;saving.value=true;try{await sharedRequest(`/supplier/brand-applications/${encodeURIComponent(item.id)}/withdraw`,{method:'POST',body:JSON.stringify({version:item.version,...actor})});if(sameIdentity(actor,identity())){ElMessage.success('申请已撤回');await load()}}catch(error){if(sameIdentity(actor,identity())){ElMessage.error(error instanceof Error?error.message:'撤回失败');await load()}}finally{saving.value=false}}
watch(()=>session.supplierScope,()=>{loadGeneration++;requests.value=[];loadedIdentity.value=null;dialogIdentity.value=null;visible.value=false;filter.value='';loadError.value='';loading.value=false;if(session.loggedIn&&session.canManageSupplier)void load()})
onMounted(()=>void load())
</script>
<template>
<div class="biz-page brand-page">
  <header class="biz-head"><span class="brand-icon"><Tag :size="22"/></span><div><h1>品牌申请</h1><p>申请新的经营品牌，审核通过后可在发布商品时选择。</p></div><div class="head-actions"><ElButton @click="router.push('/product')">返回商品管理</ElButton><ElButton :loading="loading" @click="load"><RefreshCw :size="15"/>刷新</ElButton><ElButton v-if="isManager" type="primary" @click="open"><Plus :size="15"/>申请新品牌</ElButton></div></header>
  <div class="brand-note">本页为入驻通过后的独立品牌申请。入驻时提交的品牌随入驻申请审核，可在入驻进度中查看。</div>
  <p v-if="!isManager" class="brand-note">当前角色可查看申请；提交和撤回需要供应商管理员权限。</p>
  <p v-if="loadError" class="brand-error" role="alert">{{loadError}} <ElButton text @click="load">重试</ElButton></p>
  <div class="toolbar"><ElInput v-model="filter" clearable placeholder="搜索品牌名称" class="search"/><span>共 {{rows.length}} 条申请</span></div>
  <div class="table-wrap"><table><thead><tr><th>品牌名称</th><th>英文名称</th><th>提交时间</th><th>审核状态</th><th>审核意见</th><th>操作</th></tr></thead><tbody>
    <tr v-for="item in rows" :key="item.id"><td><strong>{{item.name}}</strong></td><td>{{item.english || '—'}}</td><td>{{format(item.submittedAt)}}</td><td><ElTag size="small" :type="item.status==='approved'?'success':item.status==='rejected'?'danger':item.status==='pending'?'warning':'info'">{{labels[item.status] || item.status}}</ElTag></td><td class="reason" :title="item.reason || ''">{{item.reason || '—'}}</td><td><ElButton v-if="item.status==='pending' && isManager" text type="primary" :disabled="saving" @click="withdraw(item)">撤回</ElButton><span v-else>—</span><template v-if="!uatMode && item.status==='pending'"><ElButton text type="success" @click="reviewPreview(item.id,'approved')">模拟通过</ElButton><ElButton text type="danger" @click="reviewPreview(item.id,'rejected')">模拟驳回</ElButton></template></td></tr>
    <tr v-if="!loading && !loadError && !rows.length"><td colspan="6" class="empty">暂无品牌申请</td></tr>
  </tbody></table></div>
  <ElDialog v-model="visible" title="申请新品牌" width="560px" append-to-body><div class="form-grid"><label>品牌名称 <b>*</b><ElInput v-model="form.name" maxlength="80" placeholder="请输入品牌名称"/></label><label>英文名称<ElInput v-model="form.english" maxlength="120" placeholder="选填"/></label><label>英文首字母<ElInput v-model="form.initial" maxlength="8" placeholder="选填"/></label><label>品牌描述<ElInput v-model="form.description" maxlength="3000" type="textarea" :rows="4" placeholder="介绍品牌定位和主营品类（选填）"/></label><p>本次申请无需上传图片。审核通过后，品牌会进入商品发布目录。</p></div><template #footer><ElButton :disabled="saving" @click="visible=false">取消</ElButton><ElButton type="primary" :loading="saving" @click="submit">提交申请</ElButton></template></ElDialog>
</div>
</template>
<style scoped>
.brand-page{max-width:var(--biz-content-width,1190px);margin:auto}.biz-head{display:flex;align-items:center;gap:14px}.biz-head h1{margin:0;font-size:24px}.biz-head p{margin:5px 0 0;color:#697993;font-size:13px}.brand-icon{display:grid;place-items:center;width:44px;height:44px;border-radius:10px;color:#3559bf;background:#eaf0ff}.head-actions{margin-left:auto;display:flex;gap:8px}.head-actions :deep(.el-button span){display:flex;gap:5px;align-items:center}.brand-note{padding:12px 15px;margin:18px 0;border-radius:8px;background:#f2f6ff;color:#536887;font-size:13px}.brand-error{color:#b42e2e}.toolbar{display:flex;align-items:center;justify-content:space-between;margin:18px 0 12px;color:#738198;font-size:13px}.search{max-width:280px}.table-wrap{overflow:auto;border:1px solid #e4eaf3;border-radius:10px;background:#fff}table{border-collapse:collapse;width:100%;min-width:700px;text-align:left;font-size:13px}th,td{padding:14px 16px;border-bottom:1px solid #edf1f6}th{background:#f7f9fc;color:#6a7992}.reason{max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.empty{text-align:center;padding:40px;color:#8491a5}.form-grid{display:grid;gap:16px}.form-grid label{display:grid;gap:8px;color:#34455e;font-size:13px}.form-grid b{color:#db3838}.form-grid p{margin:0;color:#738198;font-size:12px}
</style>
