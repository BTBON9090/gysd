<script setup lang="ts">
import { watch, onBeforeUnmount } from 'vue'
import { ElButton, ElMessage } from 'element-plus'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { safeProductHtml } from './productRichHtml'

const model = defineModel<string>({ default: '' })
const editor = useEditor({
  content: safeProductHtml(model.value),
  extensions: [StarterKit.configure({ heading: false, blockquote: false, codeBlock: false, code: false, horizontalRule: false, link: false }), Image.configure({ allowBase64: true })],
  editorProps: { attributes: { 'aria-label': '商品详情', role: 'textbox', 'aria-multiline': 'true' } },
  onUpdate: ({ editor: current }) => { model.value = safeProductHtml(current.getHTML()) },
})
watch(model, value => {
  if (editor.value && safeProductHtml(editor.value.getHTML()) !== safeProductHtml(value)) editor.value.commands.setContent(safeProductHtml(value), { emitUpdate: false })
})
onBeforeUnmount(() => editor.value?.destroy())
function upload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 1024 * 1024) { ElMessage.warning('详情图片支持 JPG、PNG、WebP，单张不超过 1MB'); input.value = ''; return }
  if ((model.value.match(/data:image\//g) || []).length >= 2) { ElMessage.warning('详情最多插入 2 张图片，其他图片请添加到商品图片 / 视频'); input.value = ''; return }
  const reader = new FileReader()
  reader.onload = () => editor.value?.chain().focus().setImage({ src: String(reader.result), alt: '商品详情图片' }).run()
  reader.readAsDataURL(file)
  input.value = ''
}
</script>
<template>
  <div class="rich-editor">
    <div v-if="editor" class="toolbar" aria-label="编辑工具栏">
      <ElButton size="small" :type="editor.isActive('bold') ? 'primary' : 'default'" plain @click="editor.chain().focus().toggleBold().run()"><b>加粗</b></ElButton>
      <ElButton size="small" :type="editor.isActive('italic') ? 'primary' : 'default'" plain @click="editor.chain().focus().toggleItalic().run()"><i>斜体</i></ElButton>
      <ElButton size="small" :type="editor.isActive('underline') ? 'primary' : 'default'" plain @click="editor.chain().focus().toggleUnderline().run()"><u>下划线</u></ElButton>
      <ElButton size="small" :type="editor.isActive('bulletList') ? 'primary' : 'default'" plain @click="editor.chain().focus().toggleBulletList().run()">无序列表</ElButton>
      <ElButton size="small" :type="editor.isActive('orderedList') ? 'primary' : 'default'" plain @click="editor.chain().focus().toggleOrderedList().run()">有序列表</ElButton>
      <label class="insert">插入图片<input type="file" accept="image/jpeg,image/png,image/webp" @change="upload" /></label>
      <ElButton size="small" :disabled="!editor.can().undo()" @click="editor.chain().focus().undo().run()">撤销</ElButton>
      <ElButton size="small" :disabled="!editor.can().redo()" @click="editor.chain().focus().redo().run()">重做</ElButton>
    </div>
    <EditorContent :editor="editor" class="content" />
  </div>
</template>
<style scoped>
.rich-editor{border:1px solid #dce4ef;border-radius:7px;overflow:hidden}.toolbar{display:flex;flex-wrap:wrap;gap:6px;padding:8px;background:#f8fafc;border-bottom:1px solid #e3eaf3}.toolbar :deep(.el-button){margin:0}.insert{position:relative;display:inline-flex;align-items:center;padding:4px 10px;border:1px solid #d5deea;border-radius:5px;font-size:12px;color:#3658ac;cursor:pointer;overflow:hidden;background:white}.insert input{position:absolute;inset:0;opacity:0;cursor:pointer}.content :deep(.tiptap){min-height:160px;padding:12px;outline:none;line-height:1.7;font-size:14px}.content :deep(.tiptap p){margin:0 0 .5em}.content :deep(.tiptap img){max-width:100%;height:auto}
</style>
