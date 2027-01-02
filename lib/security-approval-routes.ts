export const KASHIER_CHECKOUT_ORIGIN = "https://payments.kashier.io";

export const SECURITY_APPROVAL_API_BASE =
  process.env.NEXT_PUBLIC_SECURITY_APPROVAL_API_BASE ??
  "https://oday-tourisim-production.up.railway.app/security-approval";

export function isSecurityApprovalFormPath(path: string): boolean {
  return /^\/(?:ar|en)\/airport-coordination\/?$/.test(path);
}

export function isSecurityApprovalPaymentPath(path: string): boolean {
  return isSecurityApprovalFormPath(path) || /^\/(?:ar|en)\/airport-coordination\/payment(?:\/|$)/.test(path);
}
