import { ref, shallowRef } from 'vue'
import { SharedApiError, sharedRequest } from '@/api/shared'
import type { Versioned } from '@/api/uat'

export function useCloudState<T>(path: string, empty: () => T) {
  const value = shallowRef<T>(empty()), version = ref(0), loaded = ref(false), busy = ref(false), conflict = ref(false), error = ref('')
  async function load() {
    if (busy.value) return false
    busy.value = true; error.value = ''
    try { const result = await sharedRequest<Versioned<T>>(path); value.value = result.value ?? empty(); version.value = result.version; loaded.value = true; conflict.value = false; return true }
    catch(e) { error.value = e instanceof Error ? e.message : '读取失败，请重试'; return false }
    finally { busy.value = false }
  }
  async function save(next: T) {
    if (busy.value || !loaded.value) return false
    if (conflict.value) { error.value = '资料已在其他设备更新。请保留本次修改内容，重新读取后再编辑。'; return false }
    busy.value = true; error.value = ''
    try { const result = await sharedRequest<Versioned<T>>(path, { method: 'PUT', body: JSON.stringify({value: next, version: version.value}) }); value.value = result.value ?? empty(); version.value = result.version; return true }
    catch(e) { conflict.value = e instanceof SharedApiError && e.status === 409; error.value = conflict.value ? '资料已在其他设备更新。本次修改尚未保存，请保留内容并重新读取后再编辑。' : e instanceof Error ? e.message : '保存失败，请重试'; return false }
    finally { busy.value = false }
  }
  return { value, version, loaded, busy, conflict, error, load, save }
}
