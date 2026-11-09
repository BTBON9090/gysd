import {uatMode} from '@/api/uat'
type ApplicationState = {
  status: string
  entityVerified: boolean
  draft: { entityName: string; creditCode: string; supplierType: string }
}

/** Business approval only. UAT authorization always comes from session.user.role. */
export function hasApprovedApplication(application: ApplicationState): boolean {
  return application.status === 'approved' && application.entityVerified
    && Boolean(application.draft.entityName.trim() && application.draft.creditCode.trim())
}

export function isEntryRoute(path: string): boolean {
  return ['/login', '/workspace', '/settings', '/customer-demo'].includes(path) || path.startsWith('/onboarding/')
}

export function applicationHome(application: ApplicationState): string {
  if(uatMode)return '/workspace'
  return hasApprovedApplication(application)
    ? application.draft.supplierType === 'procurement' ? '/product' : '/park'
    : '/workspace'
}
