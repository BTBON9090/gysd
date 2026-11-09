export function uatRouteTarget(path: string, loggedIn: boolean, isAdmin: boolean, canManageSupplier = isAdmin): string | undefined {
  if (!loggedIn) return path === '/login' ? undefined : '/login'
  if (path === '/login') return '/workspace'
  if (path === '/onboarding' || path.startsWith('/onboarding/')) return
  if (['/workspace','/settings','/application','/settings/invitations'].includes(path)) return
  const matches = (prefix: string) => path === prefix || path.startsWith(prefix + '/')
  if (matches('/applications')) return isAdmin ? undefined : '/workspace'
  if (matches('/settings/member')) return canManageSupplier ? undefined : '/workspace'
  const supplierPage = ['/product','/procurement','/shop','/park','/service','/order','/aftersale','/invoice','/wallet','/review','/merchant','/brand'].some(matches)
  if (!supplierPage || !canManageSupplier) return '/workspace'
}

export function previewRoute(path:string):boolean { return ['/shop/cases','/service','/order','/aftersale','/invoice','/wallet','/review'].some(prefix=>path===prefix||path.startsWith(prefix+'/')) }
