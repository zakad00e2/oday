import SecurityApprovalRequests from "@/components/admin/SecurityApprovalRequests";
import { SECURITY_APPROVAL_DEMO } from "@/lib/security-approval-demo";

export default function SecurityApprovalRequestsPage() {
  return (
    <div className="w-full" dir="rtl">
      {SECURITY_APPROVAL_DEMO && (
        <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          هذه نسخة تجريبية. الطلبات والملفات مؤقتة وتُحذف عند إيقاف خادم التجربة.
        </p>
      )}
      <SecurityApprovalRequests />
    </div>
  );
}
