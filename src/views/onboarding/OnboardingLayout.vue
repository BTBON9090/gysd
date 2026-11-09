<script setup lang="ts">
import {onMounted,watch} from 'vue'
import {ElAlert,ElButton,ElSkeleton} from 'element-plus'
import {uatMode} from '@/api/uat'
import {useOnboardingStore} from '@/stores/onboarding'
const ob=useOnboardingStore()
async function load(){try{await ob.loadCloud()}catch{/* Show the real request error below. */}}
onMounted(load)
watch(()=>ob.ownerId,()=>{void load()})
</script>
<template>
  <div v-if="uatMode && !ob.ready" class="biz-page">
    <ElSkeleton v-if="ob.loading" :rows="8" animated />
    <template v-else><ElAlert :title="ob.cloudError || '入驻资料尚未加载'" type="error" :closable="false" show-icon /><ElButton @click="load">重新加载</ElButton></template>
  </div>
  <router-view v-else />
</template>
