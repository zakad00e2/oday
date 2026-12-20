import { AIRLINES, NATIONALITY_OPTIONS } from "./airport-config";
import { broadcastUnauthorizedSession, createAuthorizedHeaders } from "./auth-service";

export const SECURITY_APPROVAL_API_BASE =
  process.env.NEXT_PUBLIC_SECURITY_APPROVAL_API_BASE ??
  "https://oday-tourisim-production.up.railway.app/security-approval";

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
  constructor(message: string, public status: number) {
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

async function requestJson<T>(path: string, init: RequestInit, admin: boolean): Promise<T> {
  const headers = admin ? createAuthorizedHeaders() : new Headers();
  if (init.body) headers.set("Content-Type", "application/json");

  const response = await fetch(SECURITY_APPROVAL_API_BASE + path, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (response.status === 401 && headers.has("Authorization")) {
    broadcastUnauthorizedSession();
  }

  const body = await response.text();
  const isJson = response.headers.get("content-type")?.includes("json");
  if (response.ok) return (body && isJson ? JSON.parse(body) : body || undefined) as T;

  let message = "تعذّر إكمال الطلب (" + response.status + ")";
  if (body && isJson) {
    const detail = JSON.parse(body)?.message;
    if (typeof detail === "string" && detail) message = detail;
    if (Array.isArray(detail) && detail.every((item) => typeof item === "string")) {
      message = detail.join("، ") || message;
    }
  }
  throw new SecurityApprovalServiceError(message, response.status);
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
