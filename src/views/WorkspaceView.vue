<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { uatMode } from '@/api/uat'
import { useSessionStore } from '@/stores/session'
import { useOnboardingStore } from '@/stores/onboarding'
import { useAcceptanceStore } from '@/stores/acceptance'
import WorkspaceReady from '@/components/workspace/WorkspaceReady.vue'
import WorkspaceSkeleton from '@/components/workspace/WorkspaceSkeleton.vue'
import WorkspaceEmpty from '@/components/workspace/WorkspaceEmpty.vue'
import WorkspaceError from '@/components/workspace/WorkspaceError.vue'
import WorkspaceProto from '@/components/workspace/WorkspaceProto.vue'
import TypeSelectView from '@/views/onboarding/TypeSelectView.vue'

defineProps<{ pageTitle?: string }>()

const acc = useAcceptanceStore()
const session=useSessionStore(),ob=useOnboardingStore(),loading=ref(uatMode),error=ref('')
async function load(){loading.value=true;error.value='';try{await ob.loadCloud()}catch(e){error.value=e instanceof Error?e.message:'入驻资料读取失败'}finally{loading.value=false}}
onMounted(()=>{if(uatMode)void load()})
const skin = computed(() => (!uatMode && acc.isPrototypeSkin ? 'proto' : 'live'))
</script>

<template>
  <div class="workspace" :class="[`skin-${skin}`, `state-${acc.dataState}`]">
    <WorkspaceSkeleton v-if="uatMode && loading"/><div v-else-if="uatMode && error" class="biz-empty"><h3>资料读取失败</h3><p>{{error}}</p><button class="el-button" @click="load">重新读取</button></div><TypeSelectView v-else-if="uatMode ? !session.canManageSupplier : acc.entryStatus === 'pending'" />
    <!-- 原型参考版：灰阶回退，便于版本对比 -->
    <WorkspaceProto v-else-if="!uatMode && acc.isPrototypeSkin" />
    <template v-else>
      <WorkspaceSkeleton v-if="acc.dataState === 'loading'" />
      <WorkspaceEmpty v-else-if="acc.dataState === 'empty'" />
      <WorkspaceError v-else-if="acc.dataState === 'error'" />
      <WorkspaceReady v-else />
    </template>
  </div>
</template>

<style scoped>
.workspace {
  min-height: 100%;
}
</style>
