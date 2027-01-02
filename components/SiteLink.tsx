"use client";

import type { ComponentPropsWithoutRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isSecurityApprovalPaymentPath } from "@/lib/security-approval-routes";

export default function SiteLink(props: ComponentPropsWithoutRef<"a"> & { href: string }) {
  const currentPaymentPage = isSecurityApprovalPaymentPath(usePathname() ?? "");
  const targetPaymentPage = isSecurityApprovalPaymentPath(props.href);
  // Entering or leaving the protected area needs a new document and its own HTTP policy.
  if (currentPaymentPage !== targetPaymentPage) return <a {...props} />;
  return <Link {...props} />;
}
