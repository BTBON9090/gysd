<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElButton, ElMessage, ElMessageBox, ElTag } from 'element-plus'
import { MailCheck } from 'lucide-vue-next'
import { sharedRequest } from '@/api/shared'
import { useSessionStore } from '@/stores/session'

type Role = 'owner' | 'admin' | 'operator'
interface Invitation { id:string; supplierId:string; supplierName:string; role:Role; status:string; version:number }
interface Membership { id:string; version:number; role:Role; supplierId:string; supplierName:string;available?:boolean }
const roles:Record<Role,string>={owner:'负责人',admin:'管理员',operator:'操作员'}
const session=useSessionStore(), router=useRouter()
const invitations=ref<Invitation[]>([]),memberships=ref<Membership[]>([]),loadedUserId=ref(''),loading=ref(false),busy=ref(''),error=ref('')
async function load(){
  const userId=session.user?.id;loading.value=true;error.value=''
  try{const result=await sharedRequest<{invitations:Invitation[];memberships:Membership[]}>('/me/supplier-invitations');if(userId===session.user?.id){invitations.value=result.invitations;memberships.value=result.memberships || [];loadedUserId.value=userId || ''}}
  catch(e){if(userId===session.user?.id){invitations.value=[];memberships.value=[];error.value=e instanceof Error?e.message:'邀请读取失败'}}
  finally{if(userId===session.user?.id)loading.value=false}
}
onMounted(()=>void load())
watch(()=>session.user?.id,()=>{invitations.value=[];memberships.value=[];loadedUserId.value='';error.value='';if(session.user)void load()},{flush:'sync'})
async function respond(invitation:Invitation,decision:'accept'|'decline'){
  if(busy.value)return
  try{await ElMessageBox.confirm(decision==='accept'?`确认加入「${invitation.supplierName || invitation.supplierId}」并担任${roles[invitation.role]}？`:`确认拒绝「${invitation.supplierName || invitation.supplierId}」的邀请？`,decision==='accept'?'接受邀请':'拒绝邀请',{confirmButtonText:decision==='accept'?'确认加入':'确认拒绝',cancelButtonText:'取消',type:'warning'})}catch{return}
  const userId=session.user?.id;busy.value=invitation.id;error.value=''
  try{
    await sharedRequest(`/me/supplier-invitations/${encodeURIComponent(invitation.id)}/respond`,{method:'POST',body:JSON.stringify({expectedUserId:loadedUserId.value,version:invitation.version,decision})})
    if(userId!==session.user?.id)return
    await session.refresh(true)
    if(userId!==session.user?.id)return
    if(decision==='accept' && !session.suppliers.some(item=>item.id===invitation.supplierId))await session.refresh(true)
    ElMessage.success(decision==='accept'?'已加入供应商':'已拒绝邀请')
    await load()
  }catch(e){if(userId===session.user?.id){const message=e instanceof Error?e.message:'操作失败';await load();error.value=message}}
  finally{busy.value=''}
}
async function leaveTeam(member:Membership){
  if(busy.value)return
  try{await ElMessageBox.confirm(`确认退出「${member.supplierName}」？退出后将失去该供应商的操作权限，但不影响你的买家账号。`,'退出供应商',{confirmButtonText:'确认退出',cancelButtonText:'取消',type:'warning'})}catch{return}
  const userId=session.user?.id;busy.value='leave:'+member.supplierId;error.value=''
  try{await sharedRequest('/supplier/team/leave',{method:'POST',headers:{'X-Supplier-Id':member.supplierId},body:JSON.stringify({expectedUserId:loadedUserId.value,supplierId:member.supplierId,version:member.version})});if(userId!==session.user?.id)return;await session.refresh(true);if(userId!==session.user?.id)return;if(session.user?.supplierId===member.supplierId){await session.refresh(true);if(session.user?.supplierId===member.supplierId)throw new Error('已退出供应商，但身份尚未刷新，请重新登录后查看')}ElMessage.success('已退出供应商');await load()}
  catch(e){if(userId===session.user?.id){const message=e instanceof Error?e.message:'退出失败';await load();error.value=message}}
  finally{busy.value=''}
}
const joinedSuppliers=computed(()=>[
  ...session.suppliers.map(supplier=>({supplierId:supplier.id,supplierName:supplier.name,role:supplier.role,member:memberships.value.find(item=>item.supplierId===supplier.id),available:true})),
  ...memberships.value.filter(member=>!session.suppliers.some(supplier=>supplier.id===member.supplierId)).map(member=>({...member,member,available:member.available!==false})),
])
async function enterSupplier(supplierId:string){try{await session.switchSupplier(supplierId);await router.push('/workspace')}catch(e){ElMessage.error(e instanceof Error?e.message:'切换失败')}}
async function reload(){await session.refresh(true);await load()}
</script>

<template>
  <div class="invitations-page">
    <header class="page-head"><span class="heading-icon"><MailCheck :size="24"/></span><div><h1>供应商邀请</h1><p>查看并处理发给当前账号的供应商邀请。</p></div><ElButton :loading="loading" @click="reload">刷新</ElButton></header>
    <p class="hint">同一账号可加入多家供应商，每家供应商的角色与权限分别管理。加入后可在顶栏切换工作身份。</p>
    <div v-for="supplier in joinedSuppliers" :key="supplier.supplierId" class="membership">
      <div><strong>{{supplier.supplierName}}</strong><ElTag v-if="supplier.supplierId===session.user?.supplierId" size="small" class="current-tag">当前</ElTag><p>我的角色：{{roles[supplier.role]}}<template v-if="!supplier.available"> · 暂不可用</template></p></div>
      <div><ElButton v-if="supplier.available && supplier.supplierId!==session.user?.supplierId" :disabled="!!busy" @click="enterSupplier(supplier.supplierId)">进入供应商</ElButton><ElButton v-if="supplier.member" :loading="busy==='leave:'+supplier.supplierId" :disabled="!!busy" @click="leaveTeam(supplier.member)">退出供应商</ElButton></div>
    </div>
    <div v-if="error" class="error" role="alert">{{error}} <ElButton text @click="load">重试</ElButton></div>
    <div v-if="loading && !invitations.length" class="empty" role="status">正在读取邀请…</div>
    <div v-else-if="!invitations.length && !error" class="empty">暂无供应商邀请</div>
    <div v-else class="table-wrap"><table><thead><tr><th>邀请供应商</th><th>邀请角色</th><th>状态</th><th class="actions-col">操作</th></tr></thead><tbody><tr v-for="item in invitations" :key="item.id"><td><strong>{{item.supplierName || item.supplierId}}</strong></td><td>{{roles[item.role] || item.role}}</td><td><ElTag :type="item.status==='pending'?'warning':'info'" effect="light" size="small">{{item.status==='pending'?'待确认':item.status==='accepted'?'已接受':item.status==='declined'?'已拒绝':item.status==='cancelled'?'已撤回':item.status}}</ElTag></td><td class="actions-col"><template v-if="item.status==='pending'"><ElButton text :disabled="!!busy" @click="respond(item,'decline')">拒绝</ElButton><ElButton text type="primary" :loading="busy===item.id" :disabled="!!busy" @click="respond(item,'accept')">接受邀请</ElButton></template><span v-else>—</span></td></tr></tbody></table></div>
  </div>
</template>

<style scoped>
.invitations-page{max-width:var(--biz-content-width,1190px);margin:auto;padding:30px 32px 70px;color:#20304a}.page-head{display:flex;align-items:center;gap:16px;margin-bottom:26px}.page-head>div{flex:1}.page-head h1{font-size:27px;letter-spacing:-.025em;margin:0 0 7px}.page-head p,.hint{margin:0;color:#65738a;font-size:13px}.heading-icon{width:46px;height:46px;display:grid;place-items:center;flex:none;border-radius:11px;background:#eaf0ff;color:#3557bd}.hint{margin-bottom:18px}.membership{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:18px;padding:16px 18px;border:1px solid #e3e9f2;border-radius:12px;background:#fff;font-size:13px}.current-tag{margin-left:10px}.membership p{margin:6px 0 0;color:#65738a}.error{padding:12px 16px;margin-bottom:16px;border-radius:8px;background:#fff3f2;color:#bd3b33;font-size:13px}.empty{padding:64px 20px;text-align:center;color:#68778c;background:white;border:1px solid #e3e9f2;border-radius:12px}.table-wrap{border:1px solid #e3e9f2;border-radius:12px;overflow:auto;background:#fff}table{width:100%;min-width:600px;border-collapse:collapse;text-align:left;font-size:13px}th{font-size:12px;font-weight:650;color:#65738a;background:#f7f9fc}th,td{padding:15px 18px}tbody tr+tr{border-top:1px solid #edf1f6}.actions-col{text-align:right}
</style>
