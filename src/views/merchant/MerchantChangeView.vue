<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMerchantChangeStore } from '@/stores/merchantChange'
import StepView from '@/views/onboarding/StepView.vue'
import { uatMode } from '@/api/uat'
const change=useMerchantChangeStore(),router=useRouter(), ready=ref(!uatMode || !!change.current()),error=ref('')
onMounted(async()=>{if(ready.value)return;try{await change.load();if(!change.current()){await router.replace('/merchant');return}ready.value=true}catch(e){error.value=e instanceof Error?e.message:'读取变更草稿失败'}})
</script>
<template><StepView v-if="ready" change-mode /><div v-else class="biz-empty">{{error || '正在读取变更草稿…'}} <button v-if="error" type="button" @click="router.push('/merchant')">返回商户档案</button></div></template>
