<script setup lang="ts">
import ListPagination from '@/components/commerce/ListPagination.vue'
/** 基础设置 · 成员管理；共享演示构建使用数据库保存成员资料。 */
import { computed, reactive, ref, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElButton, ElDialog, ElInput, ElMessage, ElMessageBox, ElOption, ElSelect, ElTag } from 'element-plus'
import { Plus, Search, UsersRound } from 'lucide-vue-next'
import { useAcceptanceStore } from '@/stores/acceptance'
import { useOnboardingStore } from '@/stores/onboarding'
import { useProfileStore } from '@/stores/profile'
// Both builds show the reviewed member UI; sharedRequest selects the data adapter.
const reviewedMembers = true
import { useSessionStore } from '@/stores/session'
import { sharedMode, sharedRequest } from '@/api/shared'

interface Member { id: string; name: string; mobile: string; enabled: boolean; role?: 'admin'|'buyer'; username?:string; _sharedVersion?: number }
const acc = useAcceptanceStore()
const session=useSessionStore()
const loadError=ref(''),loading=ref(false)
const ob = useOnboardingStore()
const profile = useProfileStore()
const router = useRouter()
type TeamRole = 'owner' | 'admin' | 'operator'
interface TeamMember { id:string; userId:string; username:string; displayName:string; role:TeamRole; enabled:boolean; accountEnabled?:boolean; version:number; isSelf:boolean }
interface TeamInvitation { id:string; username:string; displayName?:string; role:TeamRole; status:string; version:number }
interface TeamResult { supplier:{id:string;name:string}; currentRole:TeamRole; members:TeamMember[]; invitations:TeamInvitation[] }
const team=ref<TeamResult|null>(null), teamActorId=ref(''), teamLoading=ref(false), teamError=ref(''), teamBusy=ref(false), teamDialogError=ref('')
const teamInviteOpen=ref(false), teamEdit=ref<TeamMember|null>(null)
const inviteForm=reactive<{username:string;role:'admin'|'operator'}>({username:'',role:'operator'})
const editRole=ref<'admin'|'operator'>('operator')
const teamRoleLabel:Record<TeamRole,string>={owner:'负责人',admin:'管理员',operator:'操作员'}
const teamManager=computed(()=>team.value?.currentRole==='owner'||team.value?.currentRole==='admin')
const teamRows=computed(()=>(team.value?.members||[]).filter(m=>!query.value || `${m.displayName}${m.username}`.toLowerCase().includes(query.value.trim().toLowerCase())))
const canChangeMember=(m:TeamMember)=>!!team.value && m.accountEnabled!==false && !m.isSelf && m.role!=='owner' && (team.value.currentRole==='owner' || team.value.currentRole==='admin' && m.role==='operator')
async function loadTeam(){
  if(!reviewedMembers || !session.user?.canManageSupplier){team.value=null;return}
  const scope=session.supplierScope;teamLoading.value=true;teamError.value=''
  try {const data=await sharedRequest<TeamResult>('/supplier/team');if(scope===session.supplierScope){team.value=data;teamActorId.value=session.user?.id || ''}}
  catch(error){if(scope===session.supplierScope){team.value=null;teamError.value=error instanceof Error?error.message:'成员加载失败'}}
  finally{if(scope===session.supplierScope)teamLoading.value=false}
}
watch(()=>session.supplierScope,()=>{team.value=null;teamActorId.value='';teamError.value='';teamInviteOpen.value=false;teamEdit.value=null;query.value='';if(reviewedMembers)void loadTeam()},{flush:'sync'})
onMounted(()=>{if(reviewedMembers)void loadTeam()})
function openTeamInvite(){inviteForm.username='';inviteForm.role='operator';teamDialogError.value='';teamInviteOpen.value=true}
async function inviteMember(){
  const username=inviteForm.username.trim();if(!/^[A-Za-z0-9_.-]{3,40}$/.test(username)){teamDialogError.value='请输入对方已注册的用户名';return}
  if(teamBusy.value)return;teamBusy.value=true;teamDialogError.value='';const scope=session.supplierScope
  try{await sharedRequest('/supplier/team/invitations',{method:'POST',body:JSON.stringify({expectedUserId:teamActorId.value,supplierId:team.value?.supplier.id,username,role:inviteForm.role})});if(scope!==session.supplierScope)return;teamInviteOpen.value=false;ElMessage.success('邀请已发送，等待对方登录并确认');await loadTeam()}
  catch(error){if(scope===session.supplierScope)teamDialogError.value=error instanceof Error?error.message:'发送邀请失败'}finally{teamBusy.value=false}
}
function openTeamEdit(member:TeamMember){teamEdit.value=member;editRole.value=member.role==='admin'?'admin':'operator';teamDialogError.value=''}
async function updateTeamMember(member:TeamMember,patch:{role?:'admin'|'operator';enabled?:boolean}){
  if(teamBusy.value)return;teamBusy.value=true;teamDialogError.value='';const scope=session.supplierScope
  try{await sharedRequest(`/supplier/team/members/${encodeURIComponent(member.id)}`,{method:'PUT',body:JSON.stringify({expectedUserId:teamActorId.value,supplierId:team.value?.supplier.id,version:member.version,...patch})});if(scope!==session.supplierScope)return;teamEdit.value=null;ElMessage.success('成员权限已更新');await loadTeam()}
  catch(error){const message=error instanceof Error?error.message:'成员更新失败';if(scope===session.supplierScope){if(teamEdit.value)teamDialogError.value=message;else ElMessage.error(message);if(message.includes('更新')||message.includes('变化'))void loadTeam()}}finally{teamBusy.value=false}
}
async function toggleTeamMember(member:TeamMember){
  const scope=session.supplierScope
  try{await ElMessageBox.confirm(`确认${member.enabled?'停用':'启用'}成员「${member.displayName || member.username}」的供应商权限？${member.enabled?'停用后其将无法操作本供应商业务，不影响买家账号。':''}`,'确认操作',{confirmButtonText:'确认',cancelButtonText:'取消',type:'warning'})}catch{return}
  if(scope!==session.supplierScope){ElMessage.warning('供应商身份已变化，请重新操作');return}
  await updateTeamMember(member,{enabled:!member.enabled})
}
async function cancelInvitation(invite:TeamInvitation){
  const oldScope=session.supplierScope
  try{await ElMessageBox.confirm(`确认撤回对「${invite.displayName || invite.username}」的邀请？`,'撤回邀请',{confirmButtonText:'撤回邀请',cancelButtonText:'取消',type:'warning'})}catch{return}
  if(oldScope!==session.supplierScope){ElMessage.warning('供应商身份已变化，请重新操作');return}
  if(teamBusy.value)return;teamBusy.value=true;const scope=session.supplierScope
  try{await sharedRequest(`/supplier/team/invitations/${encodeURIComponent(invite.id)}/cancel`,{method:'POST',body:JSON.stringify({expectedUserId:teamActorId.value,supplierId:team.value?.supplier.id,version:invite.version})});if(scope!==session.supplierScope)return;ElMessage.success('邀请已撤回');await loadTeam()}
  catch(error){if(scope===session.supplierScope){ElMessage.error(error instanceof Error?error.message:'撤回失败');void loadTeam()}}finally{teamBusy.value=false}
}
// 旧版演示数据仅用于非 UAT 模式；UAT 成员读取服务端真实关系。
const storageKey = computed(() => `gysd-demo-members-${ob.activeId}`)
const defaults: Member[] = [
  { id: 'm1', name: '王敏', mobile: '13800138001', enabled: true },
  { id: 'm2', name: '李娟', mobile: '13800138002', enabled: true },
  { id: 'm3', name: '陈晨', mobile: '13800138003', enabled: false },
]
function loadMembers(): Member[] {
  try {
    const raw = localStorage.getItem(storageKey.value)
    if (raw !== null) {
      const data: unknown = JSON.parse(raw)
      if (Array.isArray(data)) return data.filter((m) => m && typeof m.id === 'string' && typeof m.name === 'string' && typeof m.mobile === 'string') as Member[]
    }
  } catch { /* 恢复演示默认数据 */ }
  return reviewedMembers ? [] : defaults.map((m) => ({ ...m }))
}
const others = ref<Member[]>(reviewedMembers || sharedMode ? [] : loadMembers())
const saving = ref(false)
async function refreshMembers() {
  loading.value=true;loadError.value=''
  try { if(reviewedMembers) others.value=loadMembers(); else others.value=await sharedRequest<Member[]>('/supplier/members') }
  catch(error) {loadError.value=error instanceof Error?error.message:'成员加载失败';ElMessage.error(loadError.value)}finally{loading.value=false}
}
onMounted(() => { if(sharedMode && !reviewedMembers) void refreshMembers() })
watch(storageKey, () => { if(reviewedMembers)return; if(sharedMode) void refreshMembers(); else others.value = loadMembers() })
function save() { localStorage.setItem(storageKey.value, JSON.stringify(others.value)) }

const query = ref('')
const rows = computed(() => [
  { id: 'self', name: reviewedMembers ? (session.user?.displayName || session.user?.username || '当前用户') : profile.name, mobile: profile.mobile, enabled: true, self: true, role:'admin' as const,username:reviewedMembers ? session.user?.username || '' : '' },
  ...others.value.map((m) => ({ ...m, self:false })),
].filter((m) => !query.value || `${m.name}${m.mobile}${m.username||''}`.includes(query.value.trim())))
const page = ref(1)
const pageRows = computed(() => rows.value.slice((page.value - 1) * 20, page.value * 20))
watch(query, () => { page.value = 1 })
watch(() => rows.value.length, length => { page.value = Math.min(page.value, Math.max(1, Math.ceil(length / 20))) })
const mask = (mobile: string) => mobile.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2')

const editorVisible = ref(false)
const editingId = ref('')
const form = reactive({ name: '', mobile: '' })
const errors = reactive({ name: '', mobile: '' })
const editorTitle = computed(() => editingId.value ? '编辑成员' : '新增成员')
function openAdd() {
  editingId.value = ''; form.name = ''; form.mobile = ''; errors.name = ''; errors.mobile = ''
  editorVisible.value = true
}
function openEdit(member: Member) {
  editingId.value = member.id; form.name = member.name; form.mobile = member.mobile
  errors.name = ''; errors.mobile = ''; editorVisible.value = true
}
async function submitEditor() {
  if(saving.value) return
  errors.name = form.name.trim() ? '' : '请填写成员姓名'
  errors.mobile = /^1[3-9]\d{9}$/.test(form.mobile) ? '' : '请填写正确的 11 位手机号'
  if (errors.name || errors.mobile) return
  const duplicated = [{ id: 'self', mobile: profile.mobile }, ...others.value].some((m) => m.mobile === form.mobile && m.id !== editingId.value)
  if (duplicated) { errors.mobile = '该手机号已在当前主体成员中'; return }
  if(sharedMode && !reviewedMembers) {
    const existing=others.value.find(m => m.id===editingId.value)
    saving.value=true
    try {
      const member=await sharedRequest<Member>(`/supplier/members${editingId.value ? '/' + encodeURIComponent(editingId.value) : ''}`, {method:editingId.value?'PUT':'POST',body:JSON.stringify({...existing,name:form.name.trim(),mobile:form.mobile,enabled:existing?.enabled??true})})
      const index=others.value.findIndex(m=>m.id===member.id)
      if(index<0) others.value.unshift(member); else others.value[index]=member
      editorVisible.value=false; ElMessage.success('成员已保存到演示数据库')
    } catch(error) { ElMessage.error(error instanceof Error ? error.message : '保存失败'); await refreshMembers() }
    finally {saving.value=false}
    return
  }
  if (editingId.value) {
    const member = others.value.find((m) => m.id === editingId.value)
    if (!member) { ElMessage.error('成员不存在，请刷新列表'); editorVisible.value = false; return }
    member.name = form.name.trim(); member.mobile = form.mobile
    ElMessage.success('演示成员信息已保存（仅当前浏览器）')
  } else {
    others.value.unshift({ id: crypto.randomUUID(), name: form.name.trim(), mobile: form.mobile, enabled: true })
    ElMessage.success('演示成员已新增（仅当前浏览器）')
  }
  save(); editorVisible.value = false
}

const actionVisible = ref(false)
const actionTarget = ref<Member | null>(null)
const action = ref<'enable' | 'disable' | 'delete'>('disable')
watch(storageKey, () => {
  // Do not carry an editor or a pending action across account switches.
  editorVisible.value = false
  actionVisible.value = false
  actionTarget.value = null
  query.value = ''
})
const actionTitle = computed(() => ({ enable: '启用成员', disable: '停用成员', delete: '删除成员' })[action.value])
function ask(member: Member, next: typeof action.value) {
  actionTarget.value = member; action.value = next; actionVisible.value = true
}
async function confirmAction() {
  if(saving.value) return
  const target = actionTarget.value
  if (!target) return
  const index = others.value.findIndex((m) => m.id === target.id)
  if (index < 0) { ElMessage.error('成员不存在，请刷新列表'); actionVisible.value = false; return }
  if(sharedMode && !reviewedMembers) {
    saving.value=true
    try {
      const member=others.value[index]
      const result=await sharedRequest<Member>(`/supplier/members/${encodeURIComponent(member.id)}`, {method:action.value==='delete'?'DELETE':'PUT',body:JSON.stringify({...member,enabled:action.value==='enable'})})
      if(action.value==='delete') others.value.splice(index,1); else others.value[index]=result
      actionVisible.value=false; ElMessage.success(`${actionTitle.value}成功（云端演示）`)
    } catch(error) {ElMessage.error(error instanceof Error ? error.message : '操作失败'); await refreshMembers()}
    finally {saving.value=false}
    return
  }
  if (action.value === 'delete') others.value.splice(index, 1)
  else others.value[index].enabled = action.value === 'enable'
  save(); actionVisible.value = false
  ElMessage.success(`${actionTitle.value}成功（本机演示，不影响真实账号）`)
}
</script>

<template>
  <div v-if="reviewedMembers" class="members-page">
    <header class="page-head"><div class="head-row"><span class="member-heading-icon"><UsersRound :size="24" /></span><div><h1>成员管理</h1></div></div></header>
    <div v-if="!session.user?.canManageSupplier" class="not-ready"><UsersRound :size="26"/><h2>暂无供应商管理权限</h2><p>若已收到邀请，请前往“供应商邀请”查看并确认。</p><ElButton @click="router.push('/settings/invitations')">查看供应商邀请</ElButton></div>
    <template v-else>
      <p class="demo-note">管理当前供应商的成员权限。邀请已有账号后，对方须登录并接受，才会加入本供应商。</p>
      <p class="demo-note">负责人可管理管理员及操作员；管理员可管理操作员；操作员可处理商品与订单，不能管理成员或修改店铺资料。</p>
      <p v-if="teamError" role="alert" class="demo-note">{{teamError}} <ElButton text @click="loadTeam">重新加载</ElButton></p>
      <div class="list-toolbar"><div class="list-count"><template v-if="team">{{team.supplier.name}} · 共 <strong>{{team.members.length}}</strong> 位成员 · 我的角色：{{teamRoleLabel[team.currentRole]}}</template><template v-else>{{teamLoading?'正在加载成员…':'暂无成员数据'}}</template></div><div class="toolbar-actions"><ElInput v-model="query" clearable placeholder="搜索姓名或用户名" class="search-input"><template #prefix><Search :size="15"/></template></ElInput><ElButton :loading="teamLoading" @click="loadTeam">刷新</ElButton><ElButton v-if="teamManager" type="primary" @click="openTeamInvite"><Plus :size="16"/>邀请成员</ElButton></div></div>
      <div v-if="team" class="table-wrap"><table><thead><tr><th>成员</th><th>账号</th><th>角色</th><th>状态</th><th class="actions-col">操作</th></tr></thead><tbody>
        <tr v-for="member in teamRows" :key="member.id"><td><div class="person"><span class="avatar">{{(member.displayName || member.username).slice(0,1)}}</span><strong>{{member.displayName || member.username}}</strong><span v-if="member.isSelf" class="self-mark">本人</span></div></td><td>{{member.username}}</td><td>{{teamRoleLabel[member.role] || member.role}}</td><td><ElTag v-if="member.accountEnabled===false" type="danger" effect="light" size="small">账号已停用</ElTag><ElTag v-else :type="member.enabled?'success':'info'" effect="light" size="small">{{member.enabled?'已启用':'成员已停用'}}</ElTag></td><td class="actions-col"><div v-if="canChangeMember(member)" class="actions"><ElButton text size="small" :disabled="teamBusy" @click="openTeamEdit(member)">编辑角色</ElButton><ElButton text size="small" :disabled="teamBusy" @click="toggleTeamMember(member)">{{member.enabled?'停用':'启用'}}</ElButton></div><span v-else class="self-tip">{{member.accountEnabled===false?'请联系平台管理员启用账号':member.isSelf?'当前账号':'无操作权限'}}</span></td></tr>
        <tr v-if="!teamRows.length"><td colspan="5" class="empty-row">没有符合条件的成员</td></tr>
      </tbody></table></div>
      <template v-if="teamManager && team?.invitations?.length"><h2 class="invite-heading">待处理邀请</h2><div class="table-wrap"><table><thead><tr><th>被邀请账号</th><th>角色</th><th>状态</th><th class="actions-col">操作</th></tr></thead><tbody><tr v-for="invite in team.invitations" :key="invite.id"><td>{{invite.displayName || invite.username}} <span v-if="invite.displayName">（{{invite.username}}）</span></td><td>{{teamRoleLabel[invite.role] || invite.role}}</td><td>{{invite.status==='pending'?'等待对方确认':invite.status}}</td><td class="actions-col"><ElButton v-if="invite.status==='pending' && (team.currentRole==='owner' || invite.role==='operator')" text size="small" :disabled="teamBusy" @click="cancelInvitation(invite)">撤回邀请</ElButton><span v-else>—</span></td></tr></tbody></table></div></template>
      <p v-if="team && !teamManager" class="demo-note">当前角色可查看成员，邀请、角色和状态由负责人或管理员管理。</p>
    </template>
    <ElDialog v-model="teamInviteOpen" title="邀请成员" width="440px" append-to-body :close-on-click-modal="!teamBusy"><div class="editor-form"><label>对方用户名 <b>*</b><ElInput v-model="inviteForm.username" maxlength="40" placeholder="填写已注册账号的用户名"/></label><label>成员角色 <b>*</b><ElSelect v-model="inviteForm.role"><ElOption v-if="team?.currentRole==='owner'" label="管理员" value="admin"/><ElOption label="操作员" value="operator"/></ElSelect></label><p>邀请发送后，对方登录账号，在“供应商邀请”中接受后加入；不会创建新账号。</p><small v-if="teamDialogError" role="alert">{{teamDialogError}}</small></div><template #footer><ElButton :disabled="teamBusy" @click="teamInviteOpen=false">取消</ElButton><ElButton type="primary" :loading="teamBusy" @click="inviteMember">发送邀请</ElButton></template></ElDialog>
    <ElDialog :model-value="!!teamEdit" title="编辑成员角色" width="440px" append-to-body :close-on-click-modal="!teamBusy" @close="teamEdit=null"><div class="editor-form"><p>成员：{{teamEdit?.displayName || teamEdit?.username}}</p><label>成员角色<ElSelect v-model="editRole"><ElOption v-if="team?.currentRole==='owner'" label="管理员" value="admin"/><ElOption label="操作员" value="operator"/></ElSelect></label><small v-if="teamDialogError" role="alert">{{teamDialogError}}</small></div><template #footer><ElButton :disabled="teamBusy" @click="teamEdit=null">取消</ElButton><ElButton type="primary" :loading="teamBusy" @click="teamEdit && updateTeamMember(teamEdit,{role:editRole})">保存</ElButton></template></ElDialog>
  </div>
  <div v-else class="members-page">
    <header class="page-head">
      <div class="head-row"><span class="member-heading-icon"><UsersRound :size="24" /></span>
        <div><h1>成员管理</h1></div>
      </div>
    </header>

    <div v-if="reviewedMembers?!session.user?.canManageSupplier:acc.entryStatus !== 'approved'" class="not-ready">
      <UsersRound :size="26" /><h2>入驻通过后可管理成员</h2>
      <p>当前主体尚未通过审核，成员管理暂不可用。</p>
      <ElButton @click="router.push('/workspace')">查看入驻进度</ElButton>
    </div>
    <template v-else>
      <p v-if="reviewedMembers" class="demo-note" role="status">成员管理为本机演示，新增的演示成员仅保存在当前浏览器和当前账号下，不会创建或停用真实账号，也不会授予供应商权限。</p><p v-if="loadError" role="alert" class="demo-note">{{loadError}}</p><div class="list-toolbar">
        <div class="list-count">共 <strong>{{ rows.length }}</strong> 位成员 <span>· 全员管理员{{reviewedMembers?'（演示）':''}}</span></div>
        <div class="toolbar-actions">
          <ElInput v-model="query" clearable placeholder="搜索姓名或手机号" class="search-input"><template #prefix><Search :size="15" /></template></ElInput>
          <ElButton type="primary" @click="openAdd"><Plus :size="16" /> 新增成员</ElButton>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>成员</th><th>手机号</th><th>角色</th><th>状态</th><th class="actions-col">操作</th></tr></thead>
          <tbody>
            <tr v-for="member in pageRows" :key="member.id">
              <td><div class="person"><span class="avatar">{{ member.name.slice(0, 1) }}</span><strong>{{ member.name }}</strong><span v-if="member.self" class="self-mark">本人</span></div></td>
              <td class="phone">{{member.mobile?mask(member.mobile):'—'}}</td>
              <td>管理员{{reviewedMembers && !member.self ? '（演示）' : ''}}</td>
              <td><ElTag :type="member.enabled ? 'success' : 'info'" effect="light" size="small">{{ member.enabled ? '已启用' : '已停用' }}</ElTag></td>
              <td class="actions-col"><div v-if="!member.self" class="actions">
                <ElButton text size="small" @click="openEdit(member)">编辑</ElButton>
                <ElButton text size="small" @click="ask(member, member.enabled ? 'disable' : 'enable')">{{ member.enabled ? '停用' : '启用' }}</ElButton>
                <ElButton text type="danger" size="small" @click="ask(member, 'delete')">删除</ElButton>
              </div><span v-else class="self-tip">仅本人维护</span></td>
            </tr>
            <tr v-if="rows.length === 0"><td colspan="5" class="empty-row">没有符合条件的成员</td></tr>
          </tbody>
        </table>
      </div>
      <ListPagination v-model:page="page" :page-size="20" :total="rows.length" noun="位成员" />
    </template>

    <ElDialog v-model="editorVisible" :title="editorTitle" width="440px" append-to-body>
      <div class="editor-form">
        <label :class="{ 'has-error': errors.name }">姓名 <b>*</b><ElInput v-model="form.name" maxlength="20" placeholder="请输入成员姓名" @input="errors.name = ''" /><small v-if="errors.name">{{ errors.name }}</small></label>
        <label :class="{ 'has-error': errors.mobile }">手机号 <b>*</b><ElInput v-model="form.mobile" maxlength="11" placeholder="请输入 11 位手机号" @input="errors.mobile = ''" /><small v-if="errors.mobile">{{ errors.mobile }}</small></label>
        <p>{{ reviewedMembers ? '此处仅供本机演示，新增成员不能登录，也不会获得任何真实权限。' : sharedMode ? '新增演示成员默认角色为管理员，资料和启停状态存入数据库；本演示不提供独立成员登录认证。' : '新增成员默认角色为管理员，开户成功后状态为已启用，可登录供应商端和园区客户端。' }}</p>
      </div>
      <template #footer><ElButton :disabled="saving" @click="editorVisible = false">取消</ElButton><ElButton type="primary" :loading="saving" @click="submitEditor">{{ editingId ? '保存修改' : '确认新增' }}</ElButton></template>
    </ElDialog>
    <ElDialog v-model="actionVisible" :title="actionTitle" width="420px" append-to-body>
      <p class="confirm-copy" v-if="actionTarget">{{ reviewedMembers ? `确认${actionTitle.slice(0, 2)}演示成员「${actionTarget.name}」？此操作仅影响当前浏览器的演示数据。` : action === 'delete' ? `确认删除成员「${actionTarget.name}」？删除后需重新新增方可加入。` : action === 'disable' ? `确认停用成员「${actionTarget.name}」？停用后该成员将无法登录本企业。` : `确认启用成员「${actionTarget.name}」？启用后该成员可登录本企业。` }}</p>
      <template #footer><ElButton :disabled="saving" @click="actionVisible = false">取消</ElButton><ElButton :loading="saving" :type="action === 'delete' ? 'danger' : 'primary'" @click="confirmAction">确认{{ actionTitle.slice(0, 2) }}</ElButton></template>
    </ElDialog>
  </div>
</template>

<style scoped>
.members-page{max-width:var(--biz-content-width,1190px);margin:auto;padding:var(--sp-page-y) var(--sp-page-x) 44px;color:#20304a}.page-head{margin-bottom:30px}.eyebrow{margin:0 0 10px;color:#3656c5;font-size:12px;font-weight:700}.eyebrow span{margin:0 8px;color:#596a80}.head-row h1{font-size:27px;letter-spacing:-.025em;margin:0}.head-row p{font-size:14px;color:#5b6980;margin:8px 0 0}.list-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:12px}.toolbar-actions{display:flex;align-items:center;gap:10px}.toolbar-actions :deep(.el-button){height:36px;border-radius:8px}.toolbar-actions :deep(svg){margin-right:5px}.list-count{font-size:13px;color:#64738a}.list-count strong{color:#253757}.list-count span{margin-left:6px}.search-input{width:248px}.table-wrap{border:1px solid #e3e9f2;border-radius:12px;overflow:auto;background:#fff}table{width:100%;min-width:640px;border-collapse:collapse;text-align:left;font-size:13px}th{font-size:12px;font-weight:650;color:#65738a;background:#f7f9fc}th,td{padding:15px 18px}tbody tr+tr{border-top:1px solid #edf1f6}.person{display:flex;align-items:center;gap:10px}.person strong{color:#1c2c46;font-weight:650}.avatar{display:grid;place-items:center;width:31px;height:31px;border-radius:8px;background:#edf1ff;color:#3656c5;font-weight:700}.self-mark{font-size:11px;padding:2px 6px;border-radius:5px;background:#eff3f9;color:#64738a}.phone{font-variant-numeric:tabular-nums;color:#40516b}.actions-col{text-align:right}.actions{display:flex;justify-content:flex-end;gap:0}.actions :deep(.el-button){margin:0}.self-tip{color:#596a80;font-size:12px}.empty-row{text-align:center;color:#596a80;padding:40px}.demo-note{font-size:12px;color:#596a80;margin-top:13px}.not-ready{text-align:center;padding:70px 20px;color:#68778c}.not-ready h2{font-size:19px;color:#20304a;margin:12px 0 5px}.not-ready p{margin:0 0 18px}.editor-form{display:grid;gap:20px}.editor-form label{display:grid;gap:7px;font-size:13px;font-weight:600;color:#293a55}.editor-form b{display:none}.editor-form small{color:#c94a42;font-weight:400}.editor-form p{margin:0;padding:11px 13px;border-radius:8px;background:#f4f7ff;color:#52647d;font-size:12px;line-height:1.55}.confirm-copy{margin:0;color:#42516a;line-height:1.65;font-size:14px}
</style>

<style scoped>
.members-page{padding:30px 32px 70px}.head-row{display:flex;align-items:center;gap:16px}.member-heading-icon{width:46px;height:46px;display:grid;place-items:center;flex:none;border-radius:11px;background:#eaf0ff;color:#3557bd}.head-row p{margin:0;color:#65738a}.head-row h1{margin:0 0 7px}.actions{gap:8px}
</style>
