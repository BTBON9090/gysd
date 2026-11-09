import { uatMode } from '@/api/uat'
import { sharedMode } from '@/api/shared'
import { useOnboardingStore } from '@/stores/onboarding'
import { useAcceptanceStore } from '@/stores/acceptance'
import { useCommerceStore } from '@/stores/commerce'
import { watch } from 'vue'
import { hasApprovedApplication } from '@/utils/onboardingAccess'

/** Keep shared-demo access in sync without changing the user's application. */
export function initializeSharedDemo() {
  if (!sharedMode || uatMode) return
  const ob = useOnboardingStore()
  const acc = useAcceptanceStore()
  // Repair an old empty "approved" application by returning it to the entity
  // gate. Preserve every field and historical event; never invent approval.
  if (ob.status === 'approved' && !hasApprovedApplication(ob)) {
    ob.status = 'draft'
    ob.entityVerified = false
    ob.maxStep = 1
    ob.persist()
  }
  watch(() => [ob.activeId, ob.status, ob.entityVerified, ob.draft.entityName, ob.draft.creditCode, acc.entryStatus], () => {
    const next = hasApprovedApplication(ob) ? 'approved' : 'pending'
    if (acc.entryStatus !== next) acc.setEntryStatus(next)
  }, { immediate: true, flush: 'sync' })
  const commerce = useCommerceStore()
  void commerce.refreshParks()
}
