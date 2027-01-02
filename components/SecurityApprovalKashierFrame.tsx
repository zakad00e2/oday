"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, LoaderCircle } from "lucide-react";
import { getApprovalTokenFromReturnUrl, type ApprovalHostedCheckout } from "@/lib/security-approval-service";

export default function SecurityApprovalKashierFrame({
    session, lang, onClose,
}: {
    session: ApprovalHostedCheckout;
    lang: "ar" | "en";
    onClose: () => void;
}) {
    const frame = useRef<HTMLIFrameElement>(null);
    const title = useRef<HTMLHeadingElement>(null);
    const leaving = useRef(false);
    const [loaded, setLoaded] = useState(false);
    const [returnUnavailable, setReturnUnavailable] = useState(false);
    const { sessionUrl, trackingToken } = session;
    const statusUrl = `/${lang}/airport-coordination/payment/`;
    const isAr = lang === "ar";

    useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);

    useEffect(() => {
        const checkoutOrigin = new URL(sessionUrl).origin;
        function onMessage(event: MessageEvent<unknown>) {
            if (leaving.current || event.origin !== checkoutOrigin || event.source !== frame.current?.contentWindow) return;
            if (!event.data || typeof event.data !== "object") return;
            const { message, params } = event.data as { message?: unknown; params?: { redirectUrl?: unknown } };
            if (message === "contentLoaded") setLoaded(true);
            if (message === "closeIframe") onClose();

            const isReturn = message === "urlRedirection" || message === "merchantStoreRedirect";
            if (!isReturn && !(message === "paymentSuccess" && trackingToken)) return;
            const token = trackingToken ?? getApprovalTokenFromReturnUrl(params?.redirectUrl, window.location.origin);
            if (!token) {
                setReturnUnavailable(true);
                return;
            }
            // The status page verifies payment with our API, regardless of the frame's message.
            leaving.current = true;
            window.location.assign(statusUrl + token);
        }
        window.addEventListener("message", onMessage);
        return () => window.removeEventListener("message", onMessage);
    }, [onClose, sessionUrl, statusUrl, trackingToken]);

    return (
        <section className="min-w-0 p-4 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h2 id="approval-checkout-title" ref={title} tabIndex={-1} className="text-xl font-bold">{isAr ? "إتمام الدفع" : "Complete payment"}</h2>
                <a href={sessionUrl} className="inline-flex items-center gap-1.5 rounded-sm text-sm font-semibold text-sky-800 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-700">
                    {isAr ? "فتح صفحة كاشير مباشرة" : "Open Kashier directly"}
                    <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                </a>
            </div>
            <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                {!loaded && (
                    <p role="status" className="pointer-events-none absolute inset-x-0 top-6 flex items-center justify-center gap-2 text-sm text-slate-600">
                        <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                        {isAr ? "جارٍ فتح نموذج الدفع…" : "Loading payment form…"}
                    </p>
                )}
                <iframe
                    ref={frame}
                    src={sessionUrl}
                    title={isAr ? "نموذج دفع كاشير" : "Kashier payment form"}
                    allow="payment"
                    referrerPolicy="strict-origin"
                    onLoad={() => setLoaded(true)}
                    className="block h-[clamp(35rem,72dvh,48rem)] w-full border-0"
                />
            </div>
            {returnUnavailable && (
                <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                    {isAr ? "تعذّر فتح صفحة المتابعة تلقائياً. افتح صفحة كاشير مباشرةً لمراجعة الجلسة." : "We couldn't open the tracking page automatically. Open Kashier directly to check the session."}
                </p>
            )}
            {trackingToken && (
                <Link prefetch={false} href={statusUrl + trackingToken} className="mt-3 inline-block rounded-sm text-sm font-semibold text-sky-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-700">
                    {isAr ? "متابعة حالة الدفع" : "Track payment"}
                </Link>
            )}
        </section>
    );
}
