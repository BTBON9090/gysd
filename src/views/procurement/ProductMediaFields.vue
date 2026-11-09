<script setup lang="ts">
import { ElDialog, ElMessage } from 'element-plus'
import { ref } from 'vue'
import { ImagePlus, Eye, X } from 'lucide-vue-next'
import MediaUploadTile from '@/components/commerce/MediaUploadTile.vue'
import DemoMedia from '@/components/commerce/DemoMedia.vue'
import { sharedMode } from '@/api/shared'
import { saveDemoImage, saveDemoVideo } from '@/utils/demoMedia'

const cover = defineModel<string>('cover', { required: true })
const images = defineModel<string[]>('images', { required: true })
const uploading = ref(false)
const previewSource = ref('')
async function upload(event: Event, main: boolean) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files || [])
  if (!files.length || uploading.value) return
  const remaining = main ? 1 : 5 - images.value.length
  if (files.length > remaining) { ElMessage.warning(`最多添加 5 个商品图片或视频，当前还可添加 ${remaining} 个`); input.value = ''; return }
  for (const file of files) {
    const video = file.type === 'video/mp4'
    const image = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    if ((!image && (!video || main)) || file.size > (sharedMode ? 4 : video ? 100 : 10) * 1024 * 1024) {
      ElMessage.warning(sharedMode ? '云端上传支持 4MB 以内的 JPG、PNG、WebP 或 MP4，主图仅支持图片' : '主图支持 10MB 以内的 JPG、PNG、WebP；商品媒体另支持 100MB 以内 MP4')
      input.value = ''; return
    }
  }
  uploading.value = true
  try {
    for (const file of files) {
      const source = file.type === 'video/mp4' ? await saveDemoVideo(file) : await saveDemoImage(file)
      if (main) cover.value = source
      else images.value.push(source)
    }
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : '上传失败，请重试') }
  finally { uploading.value = false; input.value = '' }
}

</script>
<template>
  <div class="media-field"><div class="field-title">商品主图 <b>*</b></div><p>正方形展示，建议上传正方形图片；JPG、PNG、WebP，单张不超过 {{ sharedMode ? '4MB' : '10MB' }}</p><MediaUploadTile :source="cover" label="上传主图" @change="upload($event, true)" /></div>
  <div class="media-field"><div class="field-title">商品图片 / 视频</div><p>最多 5 个，{{ sharedMode ? '单个图片或 MP4 不超过 4MB，保存后两端可见' : '图片不超过 10MB，MP4 不超过 100MB' }}</p><div class="gallery"><div v-for="(image, i) in images" :key="image" class="gallery-item"><div class="media-preview"><DemoMedia :source="image" fit="contain" /><button type="button" class="preview-action" aria-label="预览媒体" @click="previewSource=image"><Eye :size="22" /></button><button type="button" class="remove-action" aria-label="删除媒体" @click="images.splice(i, 1)"><X :size="15" /></button></div></div><label v-if="images.length < 5" class="add-media"><ImagePlus :size="21"/><span>{{ uploading ? '正在上传…' : '添加图片 / 视频' }}</span><input type="file" multiple :disabled="uploading" aria-label="添加商品图片或视频" accept="image/jpeg,image/png,image/webp,video/mp4" @change="upload($event, false)" /></label></div></div>
  <ElDialog :model-value="!!previewSource" title="媒体预览" width="min(760px, 90vw)" destroy-on-close @close="previewSource=''"><div class="large-preview"><DemoMedia v-if="previewSource" :source="previewSource" fit="contain" /></div></ElDialog>
</template>
<style scoped>
.media-field{margin:18px 0 24px}.field-title{font-size:13px;font-weight:600;color:#34445c}.field-title b{color:#d34b40}.media-field p{margin:7px 0 10px;font-size:12px;color:#596a80}.media-field :deep(.media-upload-tile){width:120px;height:120px}.gallery{display:flex;flex-wrap:wrap;gap:12px}.gallery-item{display:grid;justify-items:center}.gallery-item .media-preview{position:relative}.preview-action{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(17,24,39,.45);color:white;border:0;opacity:0;cursor:pointer;transition:opacity .15s}.media-preview:hover .preview-action,.preview-action:focus-visible{opacity:1}.remove-action{position:absolute;top:5px;right:5px;display:grid;place-items:center;width:24px;height:24px;border:0;border-radius:50%;background:rgba(25,35,52,.72);color:#fff;cursor:pointer}.large-preview{height:min(65vh,600px);background:#f5f7fb}.media-preview,.add-media{width:120px;height:120px;border:1px solid #e0e7f2;border-radius:8px;overflow:hidden}.add-media{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;border-style:dashed;background:#f7f9fd;color:#3c5cbb;font-size:12px;cursor:pointer;box-sizing:border-box}.add-media:hover{border-color:#5578d0;background:#f0f5ff}.add-media input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
</style>
