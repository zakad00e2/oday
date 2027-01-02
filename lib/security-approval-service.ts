import { AIRLINES, NATIONALITY_OPTIONS } from "./airport-config";
import { broadcastUnauthorizedSession, createAuthorizedHeaders } from "./auth-service";
import { SECURITY_APPROVAL_DEMO, SECURITY_APPROVAL_DEMO_API_ORIGIN } from "./security-approval-demo";
import { KASHIER_CHECKOUT_ORIGIN, SECURITY_APPROVAL_API_BASE } from "./security-approval-routes";

const apiKeyAliases = new Map([
  ["iraqi-document", "IRAQ_DOCUMENT"],
  ["saint-kitts-dominica-group", "SAINT_KITTS_AND_NEVIS"],
  ["qatar", "QATAR_AIRWAYS"],
  ["turkish", "TURKISH_AIRLINES"],
  ["oman", "OMAN_AIR"],
]);
const frontendKeyAliases = new Map(
  Array.from(apiKeyAliases, ([key, apiKey]) => [apiKey, key]),
);

function toApiKey(key: string): string {
  return apiKeyAliases.get(key) ?? key.toUpperCase().replace(/-/g, "_");
}

function fromApiKey(key: string): string {
  return frontendKeyAliases.get(key) ?? key.toLowerCase().replace(/_/g, "-");
}

export function normalizeApprovalKey(value: string): string {
  const slug = value.normalize("NFKD").replace(/\p{M}/gu, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return fromApiKey(toApiKey(slug));
}

export type ApprovalCatalogKind = "nationality" | "airline";

export interface ApprovalCatalogEntry {
  id: string | null;
  key: string;
  labelAr: string;
  labelEn: string;
  prices: number[];
}

export interface ApprovalCatalog {
  managed: boolean;
  entries: ApprovalCatalogEntry[];
}

type ApiPrice = string | number;

type ApiRecord = {
  id: string;
  name_ar?: string;
  name_en?: string;
  is_deleted?: boolean;
} & (
  | { nationality: string; price_24h: ApiPrice; price_72h: ApiPrice }
  | { airline: string; price: ApiPrice }
);

const pricingPaths = {
  nationality: "/nationality-pricing",
  airline: "/airline-pricing",
};

const legacyEntries: Record<ApprovalCatalogKind, ApprovalCatalogEntry[]> = {
  nationality: NATIONALITY_OPTIONS.map(({ id: key, labelAr, labelEn, price24, price72 }) => ({
    id: null, key, labelAr, labelEn, prices: [price24, price72],
  })),
  airline: AIRLINES.map(({ id: key, labelAr, labelEn }) => ({
    id: null, key, labelAr, labelEn, prices: [0],
  })),
};

export class SecurityApprovalServiceError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
    this.name = "SecurityApprovalServiceError";
  }
}

function sortCatalogEntries(entries: ApprovalCatalogEntry[]): ApprovalCatalogEntry[] {
  // Keep the free-text "other" option last regardless of creation order.
  return entries.sort((a, b) => Number(a.key === "other") - Number(b.key === "other"));
}

function mapRecord(record: ApiRecord, managed: boolean): ApprovalCatalogEntry {
  const key = fromApiKey("nationality" in record ? record.nationality : record.airline);
  const prices = ("nationality" in record ? [record.price_24h, record.price_72h] : [record.price])
    .map((price) => String(price ?? "").trim() ? Number(price) : NaN);
  const labelAr = record.name_ar?.trim();
  const labelEn = record.name_en?.trim();

  if (managed && (!record.id || !key || !labelAr || !labelEn ||
    prices.some((price) => !Number.isFinite(price) || price < 0))) {
    throw new Error("Invalid security approval catalog record");
  }

  return {
    id: record.id,
    key,
    labelAr: labelAr || key,
    labelEn: labelEn || key,
    prices: managed ? prices : prices.map((price) => Number.isFinite(price) ? price : 0),
  };
}

async function requestApproval(path: string, init: RequestInit, admin: boolean): Promise<Response> {
  const headers = admin ? createAuthorizedHeaders(init.headers) : new Headers(init.headers);
  if (typeof init.body === "string") headers.set("Content-Type", "application/json");

  const response = await fetch(SECURITY_APPROVAL_API_BASE + path, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (response.status === 401 && headers.has("Authorization")) {
    broadcastUnauthorizedSession();
  }
  return response;
}

async function requestJson<T>(path: string, init: RequestInit, admin: boolean): Promise<T> {
  const response = await requestApproval(path, init, admin);
  const body = await response.text();
  const isJson = response.headers.get("content-type")?.includes("json");
  if (response.ok) return (body && isJson ? JSON.parse(body) : body || undefined) as T;

  let message = "تعذّر إكمال الطلب (" + response.status + ")";
  let code: string | undefined;
  if (body && isJson) {
    const error = JSON.parse(body);
    const detail = error?.message;
    if (typeof error?.code === "string") code = error.code;
    if (typeof detail === "string" && detail) message = detail;
    if (Array.isArray(detail) && detail.every((item) => typeof item === "string")) {
      message = detail.join("، ") || message;
    }
  }
  throw new SecurityApprovalServiceError(message, response.status, code);
}

export async function listApprovalCatalog(
  kind: ApprovalCatalogKind,
  { signal, admin = false }: { signal?: AbortSignal; admin?: boolean } = {},
): Promise<ApprovalCatalog> {
  const payload = await requestJson<ApiRecord[] | { data: ApiRecord[] }>(
    pricingPaths[kind] + "?view=catalog", { method: "GET", signal }, admin,
  );

  if (!Array.isArray(payload)) {
    if (!Array.isArray(payload?.data)) throw new Error("Invalid security approval catalog");
    return {
      managed: true,
      entries: sortCatalogEntries(
        payload.data.filter((record) => !record.is_deleted).map((record) => mapRecord(record, true)),
      ),
    };
  }

  const entries = new Map(legacyEntries[kind].map((entry) => [entry.key, entry]));
  for (const record of payload) {
    if (record.is_deleted) continue;
    const entry = mapRecord(record, false);
    if (kind === "airline" && entry.key === "egyptair") continue;
    const legacy = entries.get(entry.key);
    entries.set(entry.key, legacy ? { ...legacy, id: entry.id, prices: entry.prices } : entry);
  }
  return { managed: false, entries: sortCatalogEntries(Array.from(entries.values())) };
}

export async function saveApprovalCatalogEntry(
  kind: ApprovalCatalogKind,
  entry: ApprovalCatalogEntry,
  managed: boolean,
): Promise<ApprovalCatalogEntry> {
  const body: Record<string, string> = kind === "nationality"
    ? { price_24h: String(entry.prices[0]), price_72h: String(entry.prices[1]) }
    : { price: String(entry.prices[0]) };

  if (!entry.id) body[kind] = toApiKey(entry.key);
  if (managed) {
    body.name_ar = entry.labelAr;
    body.name_en = entry.labelEn;
  }

  const path = pricingPaths[kind] + (entry.id ? "/" + encodeURIComponent(entry.id) : "");
  const record = await requestJson<ApiRecord>(path, {
    method: entry.id ? "PATCH" : "POST",
    body: JSON.stringify(body),
  }, true);

  const saved = mapRecord(record, managed);
  return managed ? saved : { ...saved, labelAr: entry.labelAr, labelEn: entry.labelEn };
}

export async function deleteApprovalCatalogEntry(kind: ApprovalCatalogKind, id: string): Promise<void> {
  await requestJson(pricingPaths[kind] + "/" + encodeURIComponent(id), { method: "DELETE" }, true);
}

const passportExtensions = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["application/pdf", "pdf"],
]);
const passportMaxBytes = 10 * 1024 * 1024;

export const APPROVAL_PASSPORT_ACCEPT = Array.from(passportExtensions.keys()).join(",");

export function approvalPassportExtension(type: string): string | undefined {
  return passportExtensions.get(type);
}

export function approvalPassportIssue(file: Pick<File, "type" | "size"> | null): "missing" | "type" | "size" | null {
  if (!file?.size) return "missing";
  if (!passportExtensions.has(file.type)) return "type";
  if (file.size > passportMaxBytes) return "size";
  return null;
}

export type ApprovalServiceType = "24h" | "72h";

export type ApprovalHostedCheckout = { sessionUrl: string; trackingToken?: string };

export interface ApprovalCheckoutInput {
  nationalityKey: string;
  airlineKey: string;
  customAirlineName: string;
  flightTicketNumber: string | null;
  serviceType: ApprovalServiceType;
  departureCountry: string;
  departureAirport: string;
  travelDate: string;
  fullName: string;
  whatsapp: string;
  email: string;
  notes: string;
  lang: "ar" | "en";
  expectedAmount: string;
  passport: File;
  extraPassport?: File | null;
}

export async function startApprovalCheckout(
  input: ApprovalCheckoutInput, idempotencyKey: string, signal?: AbortSignal,
): Promise<string> {
  const session = await createApprovalPayment(input, idempotencyKey, signal);
  return session.sessionUrl;
}

export async function createApprovalPayment(
  input: ApprovalCheckoutInput, idempotencyKey: string, signal?: AbortSignal,
): Promise<ApprovalHostedCheckout> {
  const body = new FormData();
  const fields = {
    nationality: toApiKey(input.nationalityKey),
    airline: toApiKey(input.airlineKey),
    custom_airline_name: input.customAirlineName,
    service_type: input.serviceType,
    departure_country: input.departureCountry,
    departure_airport: input.departureAirport,
    travel_date: input.travelDate,
    full_name: input.fullName,
    whatsapp: input.whatsapp,
    email: input.email,
    notes: input.notes,
    lang: input.lang,
    expected_amount: input.expectedAmount,
    expected_currency: "USD",
    agreed_to_policies: "true",
  };
  for (const [name, value] of Object.entries(fields)) {
    if (value) body.set(name, value);
  }
  body.set("flight_ticket_number", input.flightTicketNumber ?? "");
  body.set("passport", input.passport);
  if (input.extraPassport) body.set("passport_extra", input.extraPassport);

  const timeout = AbortSignal.timeout(45_000);
  const payload = await requestJson<{ sessionUrl?: unknown; trackingToken?: unknown }>("/requests", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body,
    redirect: "error",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  }, false);
  const sessionUrl = payload?.sessionUrl;
  const url = typeof sessionUrl === "string" && URL.canParse(sessionUrl) ? new URL(sessionUrl) : null;
  if (!url || url.username || url.password) throw new Error("Invalid Kashier checkout URL");
  const isHosted = url.origin === KASHIER_CHECKOUT_ORIGIN && (
    /^\/session\/[\w-]+\/?$/.test(url.pathname) ||
    (/^\/sessions\/[\w-]+\/?$/.test(url.pathname) && /^#kcs_(?:test|live)_[\w-]+$/.test(url.hash))
  );
  const isLocalDemo = SECURITY_APPROVAL_DEMO && typeof window !== "undefined" &&
    ["localhost", "127.0.0.1"].includes(window.location.hostname) &&
    url.origin === SECURITY_APPROVAL_DEMO_API_ORIGIN && /^\/demo-kashier\/session\/[\w-]+$/.test(url.pathname);
  if (!isHosted && !isLocalDemo) {
    throw new Error("Invalid Kashier checkout URL");
  }
  const trackingToken = payload?.trackingToken;
  return typeof trackingToken === "string" && isApprovalTrackingToken(trackingToken)
    ? { sessionUrl: url.href, trackingToken }
    : { sessionUrl: url.href };
}

const approvalPaymentStatuses = ["pending", "paid", "failed", "expired"] as const;
export type ApprovalPaymentStatus = (typeof approvalPaymentStatuses)[number];

export function isApprovalPaymentStatus(status: unknown): status is ApprovalPaymentStatus {
  return approvalPaymentStatuses.some((value) => value === status);
}

export function isApprovalTrackingToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{32,128}$/.test(token);
}

export function getApprovalTokenFromReturnUrl(value: unknown, currentOrigin: string): string | null {
  if (typeof value !== "string" || !URL.canParse(value, currentOrigin)) return null;
  const url = new URL(value, currentOrigin);
  // Older test sessions use the production merchantRedirect. Keep the status page on the current site.
  if (url.username || url.password || ![currentOrigin, "https://www.odaytourism.com", "https://odaytourism.com"].includes(url.origin)) return null;
  const token = /^\/(?:ar|en)\/airport-coordination\/payment\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  return token && isApprovalTrackingToken(token) ? token : null;
}

export async function getApprovalPaymentStatus(token: string, signal?: AbortSignal): Promise<ApprovalPaymentStatus> {
  if (!isApprovalTrackingToken(token)) throw new Error("Invalid payment reference");
  const payload = await requestJson<{ status?: unknown }>("/payments/" + token, {
    method: "GET", signal, redirect: "error",
  }, false);
  if (!isApprovalPaymentStatus(payload?.status)) throw new Error("Invalid payment status");
  return payload.status;
}

export interface ApprovalRequest {
  id: string;
  created_at: string;
  full_name: string;
  whatsapp: string;
  email: string | null;
  nationality_label: string;
  service_type: ApprovalServiceType;
  departure_country: string;
  departure_airport: string;
  travel_date: string | null;
  airline_label: string;
  flight_ticket_number?: string | null;
  notes: string | null;
  amount: string;
  currency: string;
  payment_status: ApprovalPaymentStatus;
  has_passport: boolean;
  has_extra_passport?: boolean;
}

export const APPROVAL_REQUEST_PAGE_SIZE = 20;

export async function listApprovalRequests(page: number, signal?: AbortSignal): Promise<{ data: ApprovalRequest[]; total: number }> {
  const payload = await requestJson<{ data: ApprovalRequest[]; total: number }>(
    `/admin/requests?page=${page}&limit=${APPROVAL_REQUEST_PAGE_SIZE}`,
    { method: "GET", signal, redirect: "error" },
    true,
  );
  if (!Array.isArray(payload?.data) || !Number.isSafeInteger(payload.total) || payload.total < 0) {
    throw new Error("Invalid security approval requests");
  }
  return payload;
}

export async function getApprovalPassport(id: string, signal?: AbortSignal, document: 1 | 2 = 1): Promise<Blob> {
  const query = document === 2 ? "?document=2" : "";
  const response = await requestApproval(`/admin/requests/${encodeURIComponent(id)}/passport${query}`, {
    method: "GET", signal, redirect: "error",
  }, true);
  if (!response.ok) throw new SecurityApprovalServiceError("Unable to download passport", response.status);
  if (!passportExtensions.has(response.headers.get("Content-Type") ?? "")) throw new Error("Invalid passport type");
  const file = await response.blob();
  if (approvalPassportIssue(file)) throw new Error("Invalid passport file");
  return file;
}
