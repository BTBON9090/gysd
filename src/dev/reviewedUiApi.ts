import { useOnboardingStore } from '../stores/onboarding'

type Row = { id:string; version:number; [key:string]:unknown }
type DemoState = { brands:Row[]; members:Row[]; invitations:Row[]; received:Row[] }
const userId='preview-supplier-user'
function context() {
  const ob=useOnboardingStore(), id=ob.activeId || 'preview-supplier'
  return {id,name:ob.draft.entityName || '集采供应商（演示）',key:'gysd-reviewed-ui:'+id,ob}
}
function read():DemoState {
  const {key}=context()
  try {const value=JSON.parse(localStorage.getItem(key)||'null');if(value?.brands && value?.members && value?.invitations && value?.received)return value}catch{/* Start a local preview. */}
  const stamp=new Date().toISOString()
  return {
    brands:[{id:'preview-brand-approved',version:1,name:'示例工业',english:'Example',initial:'E',description:'演示品牌',status:'approved',submittedAt:stamp,reviewedAt:stamp},{id:'preview-brand-pending',version:1,name:'待审核品牌',status:'pending',submittedAt:stamp},{id:'preview-brand-rejected',version:1,name:'退回补充品牌',status:'rejected',reason:'请补充品牌描述',submittedAt:stamp}],
    members:[{id:'preview-owner',version:1,userId,username:'preview_supplier',displayName:'周启明',role:'owner',enabled:true,isSelf:true},{id:'preview-member',version:1,userId:'preview-operator',username:'demo_operator',displayName:'王敏',role:'operator',enabled:true,isSelf:false}],
    invitations:[],received:[{id:'preview-invitation',version:1,supplierId:'preview-team',supplierName:'园区示例供应商',role:'operator',status:'pending'}],
  }
}
function save(state:DemoState){localStorage.setItem(context().key,JSON.stringify(state))}
function change(rows:Row[],id:string,body:Record<string,unknown>,patch:Record<string,unknown>){const item=rows.find(row=>row.id===id);if(!item)throw Error('记录不存在');if(body.version!==undefined && item.version!==body.version)throw Error('记录已更新，请刷新后重试');Object.assign(item,patch,{version:item.version+1});return item}
/** Local-only adapter for the reviewed screens. No network, no catch-all success. */
export async function demoRequest<T>(path:string,init:RequestInit={}):Promise<T>{
  const {id,name,ob}=context(),state=read(),method=init.method||'GET'
  const body:Record<string,unknown>=typeof init.body==='string'?JSON.parse(init.body):{}
  let result:unknown
  if(path==='/brands' && method==='GET')result={brands:[...ob.draft.brands.map(b=>({id:b.id,name:b.name})),...state.brands.filter(b=>b.status==='approved'),{id:'3m',name:'3M'}]}
  else if(path==='/supplier/brand-applications'){
    if(method==='POST'){if(!String(body.name||'').trim())throw Error('请填写品牌名称');state.brands.unshift({...body,id:crypto.randomUUID(),version:1,status:'pending',submittedAt:new Date().toISOString()})}
    result={applications:state.brands}
  } else if(/^\/supplier\/brand-applications\/[^/]+\/withdraw$/.test(path)){change(state.brands,decodeURIComponent(path.split('/')[3]),body,{status:'withdrawn'});result={}}
  else if(path==='/supplier/team')result={supplier:{id,name},currentRole:'owner',members:state.members,invitations:state.invitations}
  else if(path==='/supplier/team/invitations' && method==='POST'){
    if(state.invitations.some(i=>i.username===body.username && i.status==='pending'))throw Error('该账号已有待确认邀请')
    state.invitations.push({id:crypto.randomUUID(),version:1,username:body.username,displayName:body.username,role:body.role,status:'pending'});result={}
  } else if(/^\/supplier\/team\/members\/[^/]+$/.test(path) && method==='PUT'){
    const patch:Record<string,unknown>={};if(body.role!==undefined)patch.role=body.role;if(body.enabled!==undefined)patch.enabled=body.enabled
    change(state.members,decodeURIComponent(path.split('/')[4]),body,patch);result={}
  } else if(/^\/supplier\/team\/invitations\/[^/]+\/cancel$/.test(path)){change(state.invitations,decodeURIComponent(path.split('/')[4]),body,{status:'cancelled'});result={}}
  else if(path==='/me/supplier-invitations')result={invitations:state.received,memberships:state.received.filter(i=>i.status==='accepted').map(i=>({...i,available:false}))}
  else if(/^\/me\/supplier-invitations\/[^/]+\/respond$/.test(path)){change(state.received,decodeURIComponent(path.split('/')[3]),body,{status:body.decision==='accept'?'accepted':'declined'});result={}}
  else if(path==='/supplier/team/leave'){state.received=state.received.filter(i=>i.supplierId!==body.supplierId);result={}}
  else throw Error('此原型操作尚未提供本地模拟：'+path)
  save(state);return structuredClone(result) as T
}
export function reviewDemoBrand(id:string,status:'approved'|'rejected'){
  const state=read();change(state.brands,id,{}, {status,reviewedAt:new Date().toISOString(),reason:status==='rejected'?'演示驳回：请补充品牌资料':''});save(state)
}
