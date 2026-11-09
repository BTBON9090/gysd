import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { uatMode, type Versioned } from '@/api/uat'
import { SharedApiError, sharedRequest } from '@/api/shared'
import { useSessionStore } from './session'

const PROFILE_KEY = 'gysd-demo-profile'
const PASSWORD_KEY = 'gysd-demo-password-hash'
type StoredProfile = { name:string; mobile:string; avatar:string; registeredParks:string[] }
function loadProfile(): StoredProfile {
  const fallback:StoredProfile={name:uatMode?'':'周启明',mobile:uatMode?'':'13800008000',avatar:'',registeredParks:uatMode?[]:['上海临港新片区智能制造产业园']}
  if(uatMode)return fallback
  try{const stored=JSON.parse(localStorage.getItem(PROFILE_KEY)||'{}');return {...fallback,...stored}}catch{return fallback}
}
async function digest(value:string){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('')}
export const useProfileStore=defineStore('profile',()=>{
  const session=useSessionStore(),initial=loadProfile()
  const name=ref(initial.name||session.user?.displayName||''),mobile=ref(initial.mobile),avatar=ref(initial.avatar),registeredParks=ref(initial.registeredParks)
  const passwordRecord=ref(uatMode?'':localStorage.getItem(PASSWORD_KEY)||'')
  const hasPassword=computed(()=>session.loggedIn)
  const loaded=ref(!uatMode),loading=ref(false),saving=ref(false),cloudError=ref(''),conflict=ref(false),version=ref(0)
  let inFlight:Promise<void>|null=null
  async function loadCloud(force=false){
    if(!uatMode||loaded.value&&!force)return
    if(inFlight)return inFlight
    const owner=session.user?.id;if(!owner)return
    loading.value=true;cloudError.value=''
    inFlight=(async()=>{try{const result=await sharedRequest<Versioned<Partial<StoredProfile>>>('/me/state/profile');if(session.user?.id!==owner)return;name.value=result.value?.name||session.user?.displayName||'';mobile.value=result.value?.mobile||'';avatar.value=result.value?.avatar||'';version.value=result.version;conflict.value=false;loaded.value=true;const parks=await sharedRequest<{id:string;name:string}[]>('/parks');if(session.user?.id===owner)registeredParks.value=parks.filter(p=>session.user?.parkIds.includes(p.id)).map(p=>p.name)}catch(e){cloudError.value=e instanceof Error?e.message:'个人资料读取失败';throw e}finally{loading.value=false;inFlight=null}})()
    return inFlight
  }
  async function persist(patch:Partial<Pick<StoredProfile,'name'|'mobile'|'avatar'>>){
    if(!uatMode){if(patch.name!==undefined)name.value=patch.name;if(patch.mobile!==undefined)mobile.value=patch.mobile;if(patch.avatar!==undefined)avatar.value=patch.avatar;localStorage.setItem(PROFILE_KEY,JSON.stringify({name:name.value,mobile:mobile.value,avatar:avatar.value,registeredParks:registeredParks.value}));return}
    await loadCloud();if(!loaded.value)throw new Error('请先读取个人资料');if(saving.value)throw new Error('资料正在保存，请稍候');if(conflict.value)throw new Error('资料已在其他设备更新，请重新读取后再编辑')
    const owner=session.user?.id;saving.value=true;cloudError.value=''
    try{const result=await sharedRequest<Versioned<StoredProfile>>('/me/state/profile',{method:'PUT',body:JSON.stringify({value:{name:name.value,mobile:mobile.value,avatar:avatar.value,...patch},version:version.value})});if(session.user?.id!==owner)return;name.value=result.value?.name||'';mobile.value=result.value?.mobile||'';avatar.value=result.value?.avatar||'';version.value=result.version;if(session.user)session.user.displayName=name.value}
    catch(e){conflict.value=e instanceof SharedApiError&&e.status===409;cloudError.value=conflict.value?'资料已在其他设备更新，本次修改尚未保存。请保留修改内容，重新读取后再编辑。':e instanceof Error?e.message:'资料保存失败';throw new Error(cloudError.value)}finally{saving.value=false}
  }
  const setName=(value:string)=>persist({name:value.trim()})
  const setAvatar=(value:string)=>persist({avatar:value})
  const setMobile=(value:string)=>persist({mobile:value})
  async function verifyPassword(value:string){
    if(uatMode){await sharedRequest('/auth/verify-password',{method:'POST',body:JSON.stringify({password:value})});return true}
    if(!passwordRecord.value)return value==='DemoPreview123!';const [salt,hash]=passwordRecord.value.split(':');return Boolean(salt&&hash&&await digest(`${salt}:${value}`)===hash)
  }
  async function setPassword(value:string,currentPassword=''){
    if(uatMode){await sharedRequest('/auth/password',{method:'POST',body:JSON.stringify({currentPassword,newPassword:value})});return}
    const salt=crypto.randomUUID();passwordRecord.value=`${salt}:${await digest(`${salt}:${value}`)}`;localStorage.setItem(PASSWORD_KEY,passwordRecord.value)
  }
  if(uatMode)watch(()=>session.user?.id,()=>{loaded.value=false;name.value=session.user?.displayName||'';mobile.value='';avatar.value='';registeredParks.value=[];version.value=0;conflict.value=false;cloudError.value=''})
  return {name,mobile,avatar,registeredParks,hasPassword,loaded,loading,saving,cloudError,conflict,loadCloud,setName,setAvatar,setMobile,verifyPassword,setPassword}
})
