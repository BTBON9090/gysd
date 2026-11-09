<script setup lang="ts">
import { ref } from 'vue'
import { uatMode } from '@/api/uat'
import { useRouter } from 'vue-router'
import { ElButton, ElInput } from 'element-plus'
import { ArrowRight, ShieldCheck } from 'lucide-vue-next'
import { useSessionStore } from '@/stores/session'
import { useAcceptanceStore } from '@/stores/acceptance'

const router = useRouter()
const session = useSessionStore()
const username=ref(''),password=ref(''),busy=ref(false),error=ref('')
async function login(){if(busy.value)return;busy.value=true;error.value='';try{await session.login(username.value.trim(),password.value);password.value='';await router.replace('/workspace')}catch(e){error.value=e instanceof Error?e.message:'登录失败'}finally{busy.value=false}}
function resume() { session.resume(); router.replace(useAcceptanceStore().entryStatus === 'approved' ? '/park' : '/workspace') }
</script>

<template>
  <main class="login-page">
    <div class="login-card">
      <img src="/zqyq-logo-all.png" alt="万联易达集团" />
      <span class="state"><ShieldCheck :size="17" /> 供应商端账号登录</span>
      <h1>登录供应商端</h1><form @submit.prevent="login"><label>用户名<ElInput v-model="username" autocomplete="username" maxlength="40" placeholder="请输入用户名"/></label><label>密码<ElInput v-model="password" type="password" autocomplete="current-password" maxlength="128" show-password placeholder="请输入密码"/></label><p v-if="error || session.error" role="alert" class="login-error">{{error || session.error}}</p><ElButton type="primary" native-type="submit" :loading="busy">登录 <ArrowRight :size="16"/></ElButton></form>
      <ElButton v-if="!uatMode" text @click="username='preview_supplier';password='DemoPreview123!'">演示填入</ElButton><ElButton v-if="!uatMode" text @click="resume">继续体验 <ArrowRight :size="16" /></ElButton>
    </div>
  </main>
</template>

<style scoped>
.login-page{min-height:100vh;display:grid;place-items:center;padding:24px;background:#f7f9fc}.login-card{width:min(100%,430px);padding:34px;border:1px solid #e3e9f2;border-radius:16px;background:#fff}.login-card img{display:block;width:155px;height:auto;padding:6px;background:#17233b;border-radius:6px;margin-bottom:36px}.state{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:#0d876e;background:#e8f8f3;border-radius:7px;padding:6px 9px}.login-card h1{font-size:25px;color:#17233b;margin:16px 0 9px}.login-card p{font-size:14px;line-height:1.7;color:#5c6980;margin:0 0 26px}.login-card :deep(.el-button){height:38px;border-radius:8px}.login-card :deep(svg){margin-left:5px}
</style>

<style scoped>.login-card form{margin-top:24px}.login-card label{display:grid;gap:8px;margin:16px 0;font-size:13px;color:#33445f}.login-card .login-error{margin:12px 0;color:#b43f36;background:#fff2ef;padding:10px;border-radius:6px;font-size:13px}.login-card form :deep(.el-input__wrapper){min-height:38px}</style>
