<script setup lang="ts">
import { computed, reactive, ref, onMounted, watch } from 'vue'
import { ElButton, ElDialog, ElInput, ElMessage, ElMessageBox } from 'element-plus'
import { Eye, Pencil, Store, Trash2 } from 'lucide-vue-next'
import { clone, useCommerceStore, type Shop } from '@/stores/commerce'
import { isDemoImageSource, saveDemoImage } from '@/utils/demoMedia'
import { uatMode } from '@/api/uat'
import { sharedMode } from '@/api/shared'
import MediaUploadTile from '@/components/commerce/MediaUploadTile.vue'
import DemoImage from '@/components/commerce/DemoImage.vue'
import ShopPreview from '@/components/commerce/ShopPreview.vue'
import { useSessionStore } from '@/stores/session'

const c = useCommerceStore()
const session = useSessionStore()
const canEditShop = computed(() => !uatMode || (session.canManageSupplier && session.user?.supplierRole !== 'operator'))
const loading=ref(uatMode),saving=ref(false),loadError=ref('')
async function reloadShop(confirm=false){if(!uatMode)return;if(confirm){try{await ElMessageBox.confirm('重新读取会替换表单中未保存的内容，确认继续？','重新读取店铺资料',{confirmButtonText:'重新读取',cancelButtonText:'取消'})}catch{return}}loading.value=true;loadError.value='';try{await c.refreshShop();Object.assign(form,visibleShop(c.data.shop));editing.value=canEditShop.value && !c.data.shop.savedAt}catch(e){loadError.value=e instanceof Error?e.message:'店铺资料读取失败'}finally{loading.value=false}}
onMounted(()=>reloadShop())
function visibleShop(shop: Shop): Shop {
  return { ...clone(shop), logo: isDemoImageSource(shop.logo) ? shop.logo : '', introImages: shop.introImages.filter(isDemoImageSource), teamImages: shop.teamImages.filter(isDemoImageSource) }
}
const form = reactive<Shop>(visibleShop(c.data.shop))
const savedPreview = computed(() => visibleShop(c.data.shop))
const editing = ref(canEditShop.value && !c.data.shop.savedAt)
watch(canEditShop, allowed => { if (!allowed) editing.value = false })
const previewVisible = ref(false)
const uploading = ref(false)
const errors = reactive({ name: '', intro: '' })
const galleries = [
  { key: 'introImages' as const, title: '店铺简介图片', hint: '展示店铺环境、服务场景或代表性内容' },
  { key: 'teamImages' as const, title: '团队介绍图片', hint: '展示团队形象与专业能力' },
]

async function addFiles(event: Event, kind: 'logo' | 'introImages' | 'teamImages') {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  const maxMB = sharedMode ? 4 : kind === 'logo' ? 5 : 10
  const valid = files.filter(file => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= maxMB * 1024 * 1024)
  if (valid.length !== files.length) ElMessage.error(`仅支持 JPG、PNG、WebP，单张不超过 ${maxMB}MB`)
  const available = kind === 'logo' ? 1 : Math.max(0, 6 - form[kind].length)
  if (valid.length > available) ElMessage.warning('每组最多上传 6 张图片')
  if (!available || !valid.length) return
  uploading.value = true
  try {
    const sources = await Promise.all(valid.slice(0, available).map(saveDemoImage))
    if (kind === 'logo') form.logo = sources[0]
    else form[kind].push(...sources)
  } catch(error) { ElMessage.error(error instanceof Error ? error.message : '图片保存失败，请重试') }
  finally { uploading.value = false }
}
async function save() {
  if (uploading.value || saving.value || loading.value) return
  errors.name = form.name.trim() && form.name.length <= 60 ? '' : '请填写 1–60 字店铺名称'
  errors.intro = form.intro.trim() && form.intro.length <= 500 ? '' : '请填写 1–500 字店铺介绍'
  if (errors.name || errors.intro) return
  saving.value=true
  try { await c.saveShop(form)
  Object.assign(form, clone(c.data.shop))
  editing.value = false
  ElMessage.success('店铺资料已保存')
  }catch(e){ElMessage.error(e instanceof Error?e.message:'保存失败')}finally{saving.value=false}
}
function edit() { Object.assign(form, visibleShop(c.data.shop)); editing.value = true }
function cancelEdit() { Object.assign(form, visibleShop(c.data.shop)); editing.value = false }
</script>

<template>
  <div class="biz-page shop-page">
    <header class="biz-head shop-head">
      <div class="shop-heading"><span class="shop-heading-icon"><Store :size="24" /></span><div><h1>店铺资料</h1></div></div>
      <div class="biz-actions"><ElButton v-if="uatMode" :loading="loading" @click="reloadShop(true)">重新读取</ElButton><template v-if="editing"><ElButton @click="previewVisible = true"><Eye :size="15" /> 预览效果</ElButton><ElButton v-if="c.data.shop.savedAt" @click="cancelEdit">取消编辑</ElButton><ElButton type="primary" :disabled="uploading || loading || !!loadError || c.shopConflict" :loading="saving" @click="save">保存资料</ElButton></template><ElButton v-else-if="canEditShop" type="primary" @click="edit"><Pencil :size="15" /> 编辑资料</ElButton></div>
    </header>

    <p v-if="!canEditShop" class="biz-note">当前角色可查看店铺资料，修改请联系供应商管理员。</p><p v-if="loadError" role="alert" class="biz-note warn">{{loadError}}</p><p v-if="loading" role="status">正在加载店铺资料…</p>
    <template v-if="editing && !loading && !loadError">
      <section class="shop-edit-section">
        <div class="shop-identity-form"><div class="logo-field"><span class="shop-label">店铺 Logo</span><div class="logo-editor"><MediaUploadTile :source="form.logo" label="添加 Logo" :disabled="uploading" @change="addFiles($event, 'logo')" /><div class="logo-guidance"><small>选填 · JPG、PNG、WebP<br />图片不超过 {{ sharedMode ? 4 : 5 }}MB，建议使用方形图片</small><ElButton v-if="form.logo" size="small" :disabled="uploading" @click="form.logo = ''"><Trash2 :size="13" />移除 Logo</ElButton></div></div></div><label class="biz-field shop-name" :class="{ error: errors.name }"><span>店铺名称 <b class="required">*</b></span><ElInput v-model="form.name" maxlength="60" show-word-limit placeholder="填写店铺名称" @input="errors.name = ''" /><small v-if="errors.name">{{ errors.name }}</small></label></div>
      </section>

      <section class="shop-edit-section"><label class="biz-field" :class="{ error: errors.intro }"><span>介绍内容 <b class="required">*</b></span><ElInput v-model="form.intro" type="textarea" :rows="3" maxlength="500" show-word-limit placeholder="介绍店铺服务内容和擅长领域" @input="errors.intro = ''" /><small v-if="errors.intro">{{ errors.intro }}</small></label></section>

      <section class="shop-edit-section">
        <div v-for="group in galleries" :key="group.key" class="shop-gallery-group"><div class="gallery-heading"><div><h3>{{ group.title }}</h3></div><span>{{ form[group.key].length }} / 6</span></div><div class="gallery-grid"><div v-for="(source, index) in form[group.key]" :key="source" class="gallery-tile"><DemoImage :source="source" :sources="form[group.key]" :empty-text="`图片 ${index + 1}`" /><button type="button" class="remove-photo" title="移除图片" @click="form[group.key].splice(index, 1)"><Trash2 :size="14" /></button></div><MediaUploadTile v-if="form[group.key].length < 6" label="添加图片" multiple :disabled="uploading" @change="addFiles($event, group.key)" /></div></div>
      </section>

    </template>
    <div v-else-if="!loading && !loadError" class="shop-saved"><div class="saved-heading"><span>最近保存 {{ c.data.shop.savedAt?.slice(0, 10) }}</span></div><ShopPreview :shop="savedPreview" /></div>

    <ElDialog v-model="previewVisible" title="店铺展示预览" width="min(860px, 90vw)" append-to-body><ShopPreview :shop="form" /><template #footer><ElButton @click="previewVisible = false">返回编辑</ElButton></template></ElDialog>
  </div>
</template>

<style scoped>
.shop-page{min-width:800px;max-width:var(--biz-content-width,1190px)}.shop-head{align-items:center;margin-bottom:28px}.shop-heading{display:flex;align-items:center;gap:15px}.shop-heading-icon{display:grid;place-items:center;width:46px;height:46px;flex:none;border-radius:11px;background:#eaf0ff;color:#3557bd}.shop-edit-section{padding:26px 0;border-top:1px solid #e5ebf3}.shop-section-head{display:flex;align-items:flex-start;gap:12px;margin-bottom:20px}.shop-section-icon{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:8px;background:#edf2ff;color:#395bbd}.shop-section-head h2{margin:0 0 3px;font-size:16px}.shop-section-head p{margin:0;color:#596a80;font-size:12px}.shop-identity-form{display:grid;grid-template-columns:210px minmax(0,1fr);gap:28px;align-items:start}.shop-label{display:block;margin-bottom:8px;color:#34445c;font-size:13px;font-weight:650}.shop-label small{color:#596a80;font-weight:400}.logo-preview{width:92px;height:92px;overflow:hidden;border:1px solid #dce5f2;border-radius:11px}.logo-ops{display:flex;align-items:center;gap:12px;margin-top:12px}.upload-button{display:inline-flex;align-items:center;gap:6px;padding:7px 10px;border:1px solid #cdd8ed;border-radius:8px;color:#3156bb;background:#fff;font-size:12px;font-weight:650;cursor:pointer}.upload-button:hover{background:#f3f7ff}.upload-button input,.gallery-add input{display:none}.text-action{border:0;background:none;color:#596a80;font-size:12px;cursor:pointer}.shop-name{margin-top:26px}.shop-gallery-group{padding:18px 0;border-top:1px solid #e8edf5}.shop-gallery-group:first-of-type{border-top:0;padding-top:0}.gallery-heading{display:flex;align-items:center;gap:9px;color:#3a5cc0}.gallery-heading h3{margin:0;color:#263651;font-size:14px}.gallery-heading p{margin:1px 0 0;color:#596a80;font-size:12px}.gallery-heading>span{margin-left:auto;color:#596a80;font-size:12px}.gallery-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:15px}.gallery-tile,.gallery-add{position:relative;aspect-ratio:4/3;border:1px solid #dfe6f1;border-radius:9px;overflow:hidden;background:#f7f9fc}.remove-photo{position:absolute;right:6px;top:6px;width:26px;height:26px;display:grid;place-items:center;border:0;border-radius:6px;color:#af443c;background:rgba(255,255,255,.94);cursor:pointer}.gallery-add{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;border-style:dashed;color:#4768bd;cursor:pointer}.gallery-add:hover{border-color:#7394e7;background:#f3f7ff}.gallery-add b{font-size:12px}.gallery-add span{font-size:11px;color:#596a80}.shop-bottom-actions{display:flex;justify-content:flex-end;gap:9px;padding-top:20px;border-top:1px solid #e5ebf3}.saved-heading{display:flex;justify-content:space-between;align-items:flex-end;gap:15px;margin-bottom:15px}.saved-heading h2{font-size:16px;margin:0 0 3px}.saved-heading p,.saved-heading span{margin:0;color:#596a80;font-size:12px}
.shop-edit-section{padding:32px 0}.shop-section-head{margin-bottom:16px}.shop-gallery-group{padding:25px 0}.gallery-grid{margin-top:10px}.shop-name{margin-top:19px}
</style>

<style scoped>
.upload-button,.gallery-add{position:relative;overflow:hidden}.upload-button input,.gallery-add input{display:block;position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:0}
.shop-page{min-width:800px}
.logo-upload-tile{position:relative;display:flex;flex-direction:column;width:126px;height:128px;overflow:hidden;border:1px dashed #bbcbea;border-radius:10px;background:#f7f9ff;cursor:pointer;transition:border-color .15s,background .15s}
.logo-upload-tile:hover{border-color:#5c7ed5;background:#f0f5ff}
.logo-upload-tile input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:0}
.logo-upload-tile .logo-preview{width:100%;height:96px;border:0;border-radius:0;pointer-events:none}
.logo-upload-caption{display:flex;align-items:center;justify-content:center;gap:5px;flex:1;color:#3156bb;font-size:12px;font-weight:650}
.logo-field .text-action{display:block;margin-top:7px;padding:2px 0}
</style>

<style scoped>.gallery-grid{grid-template-columns:repeat(4,160px)}.gallery-tile{height:112px;aspect-ratio:auto}</style>

<style scoped>
.shop-section-head{padding-left:12px;border-left:3px solid #2cafa5}.gallery-grid{grid-template-columns:repeat(auto-fill,160px)}
</style>

<style scoped>
.shop-head{margin-bottom:18px}.shop-edit-section{padding:12px 0}.shop-section-head{margin-bottom:10px}.shop-section-head h2{font-size:14px}.shop-identity-form{grid-template-columns:340px minmax(0,1fr);gap:24px;align-items:start}.shop-name{margin-top:0}.logo-field :deep(.media-upload-tile){width:88px;height:88px}.logo-editor{display:flex;align-items:center;gap:14px}.logo-guidance{display:grid;gap:12px;justify-items:start}.logo-guidance small{font-size:12px;color:#66768c;line-height:1.7}.logo-guidance .el-button{margin:0}.shop-name{padding-top:0}.logo-field .shop-label small{display:block;font-size:11px}.gallery-grid{grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin-top:8px}.gallery-tile{width:100%;height:auto;aspect-ratio:4/3}.gallery-grid :deep(.media-upload-tile){width:100%;height:auto;aspect-ratio:4/3}.shop-gallery-group{padding:10px 0}.saved-heading{justify-content:flex-end;margin-bottom:10px}
</style>

<style scoped>.shop-edit-section{padding:12px 0}.gallery-tile,.gallery-grid :deep(.media-upload-tile){height:90px;aspect-ratio:auto}.gallery-heading h3{font-size:13px}.shop-label{font-size:13px}.shop-gallery-group{border-top:0;padding:8px 0}</style>
