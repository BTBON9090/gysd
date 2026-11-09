import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { sharedRequest } from '@/api/shared'
import { uatMode } from '@/api/uat'
import { useOnboardingStore } from './onboarding'
import { useCommerceStore } from './commerce'
import { useProductsStore } from './products'
import { useSessionStore } from './session'
export interface SupplierOrderSummary {id:string;status:string;created:string;paidAt?:string;paidAmount?:number;refunded?:number;freight?:number;items:{id:string;productId?:string;parkId?:string;name:string;quantity:number;price:number;shipped:number}[]}
export const useSupplierOverviewStore=defineStore('supplier-overview',()=>{
 const session=useSessionStore()
 const orders=ref<SupplierOrderSummary[]>([]),loading=ref(false),loaded=ref(false),error=ref('')
 let inFlight:{scope:string;task:Promise<void>}|undefined
 function load():Promise<void>{
  if(!uatMode) {
   return import('../dev/procurementOrderSamples').then(({createDemoOrders})=>{
    const ob=useOnboardingStore(),commerce=useCommerceStore();
    let rows=createDemoOrders(useProductsStore().products);
    try { const saved=JSON.parse(localStorage.getItem(`gysd-procurement-orders-${ob.activeId}`)||'null');if(Array.isArray(saved))rows=saved; } catch { /* Use preview samples. */ }
    orders.value=rows.map(o=>({...o,items:o.items.map(i=>({...i,quantity:i.qty,parkId:commerce.joinedParks.find(p=>p.name===o.park)?.id}))}));loaded.value=true;
   })
  }
  if(!session.canManageSupplier){orders.value=[];loaded.value=false;return Promise.resolve()}
  const scope=session.supplierScope
  if(inFlight?.scope===scope)return inFlight.task
  loading.value=true;error.value=''
  let task!:Promise<void>
    task=(async()=>{try{const result=await sharedRequest<SupplierOrderSummary[]>(uatMode ? '/supplier/orders?scope=current' : '/supplier/orders');if(scope!==session.supplierScope)return;orders.value=result;loaded.value=true}catch(e){if(scope===session.supplierScope)error.value=e instanceof Error?e.message:'订单数据读取失败'}finally{if(inFlight?.task===task){loading.value=false;inFlight=undefined}}})()
  inFlight={scope,task};return task
 }
 watch(()=>session.supplierScope,()=>{orders.value=[];loading.value=false;loaded.value=false;error.value=''},{flush:'sync'})
 return {orders,loading,loaded,error,load}
})
