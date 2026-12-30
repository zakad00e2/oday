import type { Metadata } from "next";
import SecurityApprovalPaymentStatus from "@/components/SecurityApprovalPaymentStatus";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  alternates: null,
};

export default async function PaymentReturnPage({
  params,
}: {
  params: Promise<{ trackingToken: string }>;
}) {
  const { trackingToken } = await params;
  return <SecurityApprovalPaymentStatus key={trackingToken} trackingToken={trackingToken} />;
}
