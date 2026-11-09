import { clientUrl, sharedRequest } from '@/api/shared'
import { uatMode, type UatUser, type Versioned } from '@/api/uat'
import { useSessionStore } from '@/stores/session'
let navigating=false
export async function enterClientPark(parkId?:string){
 if(navigating)return
 navigating=true
 try{
  if(uatMode&&parkId){
   const session=useSessionStore()
   if(!session.user)throw new Error('请先登录')
   if(!session.user.parkIds.includes(parkId)){const result=await sharedRequest<{user:UatUser}>(`/me/parks/${encodeURIComponent(parkId)}/join`,{method:'POST'});session.user=result.user}
   const current=await sharedRequest<Versioned<{currentParkId:string}>>('/me/state/preferences')
   if(current.value?.currentParkId!==parkId)await sharedRequest('/me/state/preferences',{method:'PUT',body:JSON.stringify({value:{currentParkId:parkId},version:current.version})})
   if(session.user)session.user.currentParkId=parkId
  }
  const target=uatMode&&clientUrl==='/customer-demo'?'/client/':clientUrl
  window.location.assign(target+(parkId?'?park='+encodeURIComponent(parkId):''))
 }finally{navigating=false}
}
