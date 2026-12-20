import { parsePrice } from "./visitor-pricing";
import { DESTINATION_OPTIONS as HOTEL_DESTINATION_OPTIONS } from "./destinations";
import {
  broadcastUnauthorizedSession,
  createAuthorizedHeaders,
} from "./auth-service";
import { clearHotelClientCache, writeHotelDetailCache } from "./hotel-client-cache";
import { groupHotelChildAgeRates, hotelChildPricingFieldMatches, hotelChildPricingFields, hotelChildPricingKeys, normalizeHotelChildAgeRates,
  normalizeHotelChildRate, pickHotelChildPricing, validateHotelChildAgeRates, validateHotelChildPricing,
  validateHotelChildFeePolicy, type HotelChildAgeRate, type HotelChildExemptionSlots, type HotelChildFeePolicy,
  type HotelChildPricing } from "./hotel-child-pricing";
import { isHotelChildAgeSlotLimit, sameHotelChildAgeSlots, validateHotelChildAgeSlots,
  type HotelChildAgeSlots } from "./hotel-child-occupancy";

export const HOTEL_API_BASE =
  process.env.NEXT_PUBLIC_HOTEL_API_BASE ??
  "https://oday-tourisim-production.up.railway.app/hotel";

export type HotelLanguage = "ar" | "en";
export type HotelStarsValue = "ONE" | "TWO" | "THREE" | "FOUR" | "FIVE";
export type HotelRatingValue = string;
export type HotelDestination = string;
export type HotelMealPlan =
  | "ALL_INCLUSIVE"
  | "BREAKFAST_ONLY"
  | "BREAKFAST_AND_DINNER"
  | "NO_MEALS";

export const HOTEL_MEAL_PLAN_OPTIONS: Array<{
  value: HotelMealPlan;
  labelAr: string;
  labelEn: string;
}> = [
  {
    value: "ALL_INCLUSIVE",
    labelAr: "إقامة كاملة",
    labelEn: "All inclusive",
  },
  {
    value: "BREAKFAST_ONLY",
    labelAr: "فطار فقط",
    labelEn: "Breakfast only",
  },
  {
    value: "BREAKFAST_AND_DINNER",
    labelAr: "شامل فطار وعشاء",
    labelEn: "Breakfast and dinner",
  },
  {
    value: "NO_MEALS",
    labelAr: "بدون وجبات",
    labelEn: "No meals",
  },
];

export interface ApiHotelAsset {
  id?: string;
  url: string;
  kind?: string;
  fileType?: string;
  fileSizeInKB?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApiHotelTranslation {
  id?: string;
  hotel_id?: string;
  language: HotelLanguage;
  name: string;
  slug: string;
  description: string;
  Facilities?: string[];
}

export interface ApiHotelRoomTranslation {
  id?: string;
  room_id?: string;
  language: HotelLanguage;
  name: string;
  description?: string;
}

export type HotelOptionPhoto = { id: string; url: string };
export type HotelOptionPhotoDraft = HotelOptionPhoto | { file: File; url: string };

type ApiHotelChildAgeRate = {
  age: number;
  nightly_rate: string | number | null;
  nightly_rate_egp: string | number | null;
};

type ApiHotelChildFeePolicy = {
  free_under_by_slot: HotelChildExemptionSlots;
  nightly_rate: string | number | null;
  nightly_rate_egp: string | number | null;
};

export interface ApiHotelRoom {
  photos?: HotelOptionPhoto[];
  id?: string;
  capacity: string | number | null;
  adult_capacity?: number | null;
  child_capacity?: number | null;
  child_age_slots?: number[];
  children_under_3_capacity?: number | null;
  // The API field covers the independent age band from 3 through 5.
  children_under_6_capacity?: number | null;
  children_6_to_12_capacity?: number | null;
  free_child_count?: number | null;
  extra_child_nightly_rate?: string | number | null;
  extra_child_nightly_rate_egp?: string | number | null;
  child_age_rates?: ApiHotelChildAgeRate[];
  child_fee_policy?: ApiHotelChildFeePolicy | null;
  price: string;
  price_egp?: string | number | null;
  hotel_id?: string;
  is_deleted?: boolean;
  created_at?: string;
  updated_at?: string;
  translations?: ApiHotelRoomTranslation[];
}

export interface ApiHotelAddonTranslation {
  id?: string;
  addon_id?: string;
  language: HotelLanguage;
  name: string;
  description: string;
}

export interface ApiHotelAddon {
  photos?: HotelOptionPhoto[];
  id?: string;
  price: string;
  price_egp?: string | number | null;
  hotel_id?: string;
  is_deleted?: boolean;
  created_at?: string;
  updated_at?: string;
  translations?: ApiHotelAddonTranslation[];
}

export interface ApiHotel {
  id: string;
  destination: HotelDestination;
  initial_price: string;
  initial_price_egp?: string | number | null;
  meal_plan?: string | null;
  stars: HotelStarsValue;
  rating: HotelRatingValue;
  is_discounted: boolean;
  discount_percentage: string;
  original_price: string;
  original_price_egp?: string | number | null;
  youtube_video_url?: string;
  is_deleted?: boolean;
  created_at?: string;
  updated_at?: string;
  assets?: ApiHotelAsset[];
  translations?: ApiHotelTranslation[];
  rooms?: ApiHotelRoom[];
  addons?: ApiHotelAddon[];
}

export interface ApiHotelListResponse {
  data: ApiHotel[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface HotelRoomRecord extends HotelChildPricing {
  photos?: HotelOptionPhoto[];
  id: string;
  idIsSynthetic?: boolean;
  capacity: number;
  adultCapacity?: number;
  childCapacity?: number;
  childAgeSlots?: HotelChildAgeSlots;
  childrenUnder3Capacity?: number;
  childrenUnder6Capacity?: number;
  children6To12Capacity?: number;
  price: number;
  priceEgp?: number | null;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
}

export interface HotelAddonRecord {
  photos?: HotelOptionPhoto[];
  id: string;
  idIsSynthetic?: boolean;
  price: number;
  priceEgp?: number | null;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
}

export interface HotelRecord {
  id: string;
  slug: string;
  slugAr: string;
  slugEn: string;
  destination: HotelDestination;
  destinationLabelAr: string;
  destinationLabelEn: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  mealPlan: HotelMealPlan | null;
  facilitiesAr: string[];
  facilitiesEn: string[];
  mainImages: string[];
  mainImage: string;
  gallery: string[];
  initialPrice: number;
  initialPriceEgp?: number | null;
  originalPrice: number | null;
  originalPriceEgp?: number | null;
  isDiscounted: boolean;
  discountPercentage: number | null;
  stars: number;
  starsValue: HotelStarsValue;
  ratingValue: HotelRatingValue;
  youtubeVideoUrl: string;
  rooms: HotelRoomRecord[];
  addons: HotelAddonRecord[];
  imageAssetIdsByUrl: Record<string, string[]>;
  createdAt: string;
  updatedAt: string;
}

export interface HotelMutationRoomInput extends HotelChildPricing {
  photoOrder?: HotelOptionPhotoDraft[];
  id?: string;
  capacity?: number;
  adultCapacity?: number;
  childCapacity?: number;
  childAgeSlots?: HotelChildAgeSlots;
  childrenUnder3Capacity?: number | null;
  childrenUnder6Capacity?: number | null;
  children6To12Capacity?: number | null;
  price: number;
  priceEgp?: number | null;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
}

export interface HotelMutationAddonInput {
  photoOrder?: HotelOptionPhotoDraft[];
  id?: string;
  price: number;
  priceEgp?: number | null;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
}

export interface HotelMutationInput {
  destination: HotelDestination;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  mealPlan: HotelMealPlan | null;
  facilitiesAr: string[];
  facilitiesEn: string[];
  mainImage: string;
  gallery: string[];
  initialPrice: number;
  initialPriceEgp?: number | null;
  originalPrice: number | null;
  originalPriceEgp?: number | null;
  isDiscounted: boolean;
  discountPercentage: number | null;
  stars: HotelStarsValue;
  rating: HotelRatingValue;
  youtubeVideoUrl: string;
  rooms: HotelMutationRoomInput[];
  addons: HotelMutationAddonInput[];
}

export interface HotelCreateMediaInput {
  mainImageFiles?: File[];
  galleryFiles?: File[];
  deleteAssetIds?: string[];
}

export class HotelServiceError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = "HotelServiceError";
    this.status = status;
  }
}

export { DESTINATION_OPTIONS as HOTEL_DESTINATION_OPTIONS } from "./destinations";

const destinationLabels: Record<string, { ar: string; en: string }> = Object.fromEntries(
  HOTEL_DESTINATION_OPTIONS.map((destination) => [
    destination.value,
    { ar: destination.labelAr, en: destination.labelEn },
  ]),
);

const hotelStarsMap: Record<HotelStarsValue, number> = {
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5,
};

const HOTEL_MEAL_PLAN_MARKER = "__ODAY_MEAL_PLAN__:";

const HOTEL_MEAL_PLAN_VALUE_ALIASES: Record<string, HotelMealPlan> = {
  ALL_INCLUSIVE: "ALL_INCLUSIVE",
  BREAKFAST_ONLY: "BREAKFAST_ONLY",
  BREAKFAST_AND_DINNER: "BREAKFAST_AND_DINNER",
  BREAKFAST_DINNER: "BREAKFAST_AND_DINNER",
  NO_MEALS: "NO_MEALS",
  ROOM_ONLY: "NO_MEALS",
};

const HOTEL_MEAL_PLAN_STORAGE_ALIASES: Record<HotelMealPlan, string> = {
  ALL_INCLUSIVE: "ALL_INCLUSIVE",
  BREAKFAST_ONLY: "BREAKFAST_ONLY",
  BREAKFAST_AND_DINNER: "BREAKFAST_DINNER",
  NO_MEALS: "ROOM_ONLY",
};

const arabicCharacterPattern = /[\u0600-\u06FF]/;
const mojibakeCharacterPattern = /[ÃØÙÂÐâï¿]/g;

function parseNumber(value: string | number | null | undefined, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function dedupe(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

function appendAssetIdByUrl(
  collection: Record<string, string[]>,
  url: string,
  assetId: string | undefined,
) {
  if (!url || !assetId) return;

  collection[url] = [...(collection[url] ?? []), assetId];
}

function textScore(value: string) {
  const arabicMatches = value.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  const latinMatches = value.match(/[A-Za-z0-9]/g)?.length ?? 0;
  const mojibakeMatches = value.match(mojibakeCharacterPattern)?.length ?? 0;
  const replacementMatches = value.match(/\uFFFD/g)?.length ?? 0;

  return arabicMatches * 3 + latinMatches - mojibakeMatches * 4 - replacementMatches * 6;
}

function repairText(value: string | null | undefined) {
  if (!value) return "";

  const normalizedValue = value.trim();
  if (!normalizedValue) return "";

  const hasArabic = arabicCharacterPattern.test(normalizedValue);
  const looksBroken = mojibakeCharacterPattern.test(normalizedValue);

  if (hasArabic || !looksBroken) {
    mojibakeCharacterPattern.lastIndex = 0;
    return normalizedValue;
  }

  mojibakeCharacterPattern.lastIndex = 0;

  try {
    const bytes = Uint8Array.from(
      Array.from(normalizedValue, (character) => character.codePointAt(0) ?? 0).map(
        (codePoint) => codePoint & 0xff,
      ),
    );
    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes).trim();

    if (!decoded || decoded.includes("\uFFFD")) {
      return normalizedValue;
    }

    return textScore(decoded) > textScore(normalizedValue) ? decoded : normalizedValue;
  } catch {
    return normalizedValue;
  }
}

function repairTextList(values: string[] | undefined) {
  return (values ?? []).map((value) => repairText(value)).filter(Boolean);
}

function normalizeMealPlanLabel(value: string) {
  return repairText(value)
    .toLowerCase()
    .trim()
    .replace(/[()]/g, "")
    .replace(/\s+/g, " ");
}

const hotelMealPlanLabelMap = new Map<
  string,
  HotelMealPlan | "BREAKFAST_DINNER" | "ROOM_ONLY"
>([
  ["شامل جميع الوجبات", "ALL_INCLUSIVE"],
  ["all inclusive", "ALL_INCLUSIVE"],
  ["إقامة كاملة", "ALL_INCLUSIVE"],
  ["اقامة كاملة", "ALL_INCLUSIVE"],
  ["شامل جميع الوجبات", "ALL_INCLUSIVE"],
  ["شامل الافطار", "BREAKFAST_ONLY"],
  ["شامل الإفطار", "BREAKFAST_ONLY"],
  ["breakfast included", "BREAKFAST_ONLY"],
  ["breakfast only", "BREAKFAST_ONLY"],
  ["فطار فقط", "BREAKFAST_ONLY"],
  ["إفطار فقط", "BREAKFAST_ONLY"],
  ["افطار فقط", "BREAKFAST_ONLY"],
  ["شامل الافطار والعشاء", "BREAKFAST_DINNER"],
  ["شامل الإفطار والعشاء", "BREAKFAST_DINNER"],
  ["breakfast and dinner", "BREAKFAST_AND_DINNER"],
  ["breakfast & dinner", "BREAKFAST_AND_DINNER"],
  ["شامل فطار وعشاء", "BREAKFAST_AND_DINNER"],
  ["شامل إفطار وعشاء", "BREAKFAST_AND_DINNER"],
  ["بدون وجبات", "ROOM_ONLY"],
  ["room only", "NO_MEALS"],
  ["no meals", "NO_MEALS"],
  ["بدون وجبات", "NO_MEALS"],
]);

function parseHotelMealPlan(value: string | null | undefined): HotelMealPlan | null {
  if (!value) return null;

  const repairedValue = repairText(value)
    .trim()
    .replace(/^['"]+|['"]+$/g, "");
  if (!repairedValue) return null;

  if (repairedValue.startsWith(HOTEL_MEAL_PLAN_MARKER)) {
    const mealPlan = repairedValue
      .slice(HOTEL_MEAL_PLAN_MARKER.length)
      .trim()
      .toUpperCase();
    return HOTEL_MEAL_PLAN_VALUE_ALIASES[mealPlan] ?? null;
  }

  const directValue = HOTEL_MEAL_PLAN_VALUE_ALIASES[repairedValue.toUpperCase()];
  if (directValue) {
    return directValue;
  }

  const labelValue = hotelMealPlanLabelMap.get(normalizeMealPlanLabel(repairedValue));
  if (!labelValue) {
    return null;
  }

  return HOTEL_MEAL_PLAN_VALUE_ALIASES[labelValue] ?? null;
}

function withHotelMealPlan(values: string[], mealPlan: HotelMealPlan | null) {
  const cleanedValues = values.filter((value) => !parseHotelMealPlan(value));

  if (!mealPlan) {
    return cleanedValues;
  }

  const storedMealPlan = HOTEL_MEAL_PLAN_STORAGE_ALIASES[mealPlan] ?? mealPlan;
  return [...cleanedValues, `${HOTEL_MEAL_PLAN_MARKER}${storedMealPlan}`];
}

function extractHotelMealPlan(
  facilitiesAr: string[] | undefined,
  facilitiesEn: string[] | undefined,
) {
  const repairedFacilitiesAr = repairTextList(facilitiesAr);
  const repairedFacilitiesEn = repairTextList(facilitiesEn);
  const mealPlan =
    [...repairedFacilitiesAr, ...repairedFacilitiesEn]
      .map((value) => parseHotelMealPlan(value))
      .find((value): value is HotelMealPlan => value !== null) ?? null;

  return {
    mealPlan,
    facilitiesAr: repairedFacilitiesAr.filter((value) => !parseHotelMealPlan(value)),
    facilitiesEn: repairedFacilitiesEn.filter((value) => !parseHotelMealPlan(value)),
  };
}

export function getHotelMealPlanLabel(mealPlan: HotelMealPlan, language: HotelLanguage) {
  const labels: Record<HotelMealPlan, { ar: string; en: string }> = {
    ALL_INCLUSIVE: { ar: "إقامة كاملة", en: "All inclusive" },
    BREAKFAST_ONLY: { ar: "فطار فقط", en: "Breakfast only" },
    BREAKFAST_AND_DINNER: { ar: "شامل فطار وعشاء", en: "Breakfast and dinner" },
    NO_MEALS: { ar: "بدون وجبات", en: "No meals" },
  };

  return labels[mealPlan]?.[language] ?? "";
}

export function getGuestHotelMealPlanLabel(mealPlan: HotelMealPlan, language: HotelLanguage) {
  return mealPlan === "BREAKFAST_AND_DINNER" && language === "ar"
    ? "إقامة كاملة"
    : getHotelMealPlanLabel(mealPlan, language);
}

function titleCase(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function normalizeHotelSearch(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase().trim();
}

export function slugifyHotel(value: string) {
  const normalized = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  return normalized || `hotel-${Date.now()}`;
}

function getDestinationLabels(destination: HotelDestination) {
  const known = destinationLabels[destination];
  if (known) return known;

  return {
    ar: titleCase(destination),
    en: titleCase(destination),
  };
}

function getTranslation(
  translations: ApiHotelTranslation[] | undefined,
  language: HotelLanguage,
) {
  return translations?.find((translation) => translation.language === language);
}

function getRoomTranslation(
  translations: ApiHotelRoomTranslation[] | undefined,
  language: HotelLanguage,
) {
  return translations?.find((translation) => translation.language === language);
}

function getAddonTranslation(
  translations: ApiHotelAddonTranslation[] | undefined,
  language: HotelLanguage,
) {
  return translations?.find((translation) => translation.language === language);
}

function isMainHotelAsset(asset: ApiHotelAsset) {
  return asset.kind === "HOTEL_MAIN_IMAGE" || asset.kind === "MAIN";
}

function isGalleryHotelAsset(asset: ApiHotelAsset) {
  return asset.kind === "HOTEL_GALLERY_IMAGE" || asset.kind === "GALLERY";
}

export function createHotelRecord(apiHotel: ApiHotel): HotelRecord {
  const ar = getTranslation(apiHotel.translations, "ar");
  const en = getTranslation(apiHotel.translations, "en");
  const assets = apiHotel.assets ?? [];
  const imageAssetIdsByUrl: Record<string, string[]> = {};

  for (const asset of assets) {
    appendAssetIdByUrl(imageAssetIdsByUrl, asset.url, asset.id);
  }

  const explicitMainAssets = assets.filter(isMainHotelAsset);
  const explicitGalleryAssets = assets.filter(isGalleryHotelAsset);
  const fallbackAssets = assets.filter(
    (asset) => !isMainHotelAsset(asset) && !isGalleryHotelAsset(asset),
  );
  const mainImages = dedupe(
    explicitMainAssets.map((asset) => asset.url).filter(Boolean),
  );
  const fallbackImage = fallbackAssets[0]?.url || explicitGalleryAssets[0]?.url || "";
  const mainImage = mainImages[0] || fallbackImage;
  const gallery = dedupe(
    [
      ...explicitGalleryAssets.map((asset) => asset.url),
      ...fallbackAssets
        .map((asset) => asset.url)
        .filter((url) => url && !mainImages.includes(url) && url !== mainImage),
    ].filter(Boolean),
  );
  const labels = getDestinationLabels(apiHotel.destination);
  const repairedNameAr = repairText(ar?.name || en?.name || "");
  const repairedNameEn = repairText(en?.name || ar?.name || "");
  const repairedDescriptionAr = repairText(ar?.description || en?.description || "");
  const repairedDescriptionEn = repairText(en?.description || ar?.description || "");
  const extractedMealPlan = extractHotelMealPlan(ar?.Facilities, en?.Facilities);
  const mealPlan = parseHotelMealPlan(apiHotel.meal_plan) ?? extractedMealPlan.mealPlan;

  return {
    id: apiHotel.id,
    slug: en?.slug || ar?.slug || apiHotel.id,
    slugAr: ar?.slug || en?.slug || apiHotel.id,
    slugEn: en?.slug || ar?.slug || apiHotel.id,
    destination: apiHotel.destination,
    destinationLabelAr: repairText(labels.ar),
    destinationLabelEn: repairText(labels.en),
    nameAr: repairedNameAr,
    nameEn: repairedNameEn || repairedNameAr,
    descriptionAr: repairedDescriptionAr,
    descriptionEn: repairedDescriptionEn || repairedDescriptionAr,
    mealPlan,
    facilitiesAr: extractedMealPlan.facilitiesAr,
    facilitiesEn: extractedMealPlan.facilitiesEn,
    mainImages: mainImages.length > 0 ? mainImages : mainImage ? [mainImage] : [],
    mainImage,
    gallery,
    initialPrice: parsePrice(apiHotel.initial_price) ?? Number.NaN,
    initialPriceEgp: parsePrice(apiHotel.initial_price_egp),
    originalPrice: parsePrice(apiHotel.original_price),
    originalPriceEgp: parsePrice(apiHotel.original_price_egp),
    isDiscounted: Boolean(apiHotel.is_discounted),
    discountPercentage: apiHotel.discount_percentage ? parseNumber(apiHotel.discount_percentage) : null,
    stars: hotelStarsMap[apiHotel.stars] ?? 0,
    starsValue: apiHotel.stars,
    ratingValue: apiHotel.rating,
    youtubeVideoUrl: apiHotel.youtube_video_url ?? "",
    rooms: (apiHotel.rooms ?? []).map((room, index) => ({
      photos: readOptionPhotos(room.photos),
      id: room.id ?? `room-${index + 1}`,
      idIsSynthetic: !room.id,
      capacity: parseNumber(room.capacity),
      adultCapacity: room.adult_capacity ?? undefined,
      childCapacity: room.child_capacity ?? undefined,
      childAgeSlots: readHotelChildAgeSlots(room.child_age_slots, room.child_capacity),
      childrenUnder3Capacity: room.children_under_3_capacity ?? undefined,
      childrenUnder6Capacity: room.children_under_6_capacity ?? undefined,
      children6To12Capacity: room.children_6_to_12_capacity ?? undefined,
      freeChildCount: room.free_child_count ?? undefined,
      extraChildNightlyRate: normalizeHotelChildRate(room.extra_child_nightly_rate),
      extraChildNightlyRateEgp: normalizeHotelChildRate(room.extra_child_nightly_rate_egp),
      childAgeRates: readHotelChildAgeRates(room.child_age_rates),
      childFeePolicy: readHotelChildFeePolicy(room.child_fee_policy, room.child_capacity ?? null),
      price: parsePrice(room.price) ?? Number.NaN,
      priceEgp: parsePrice(room.price_egp),
      nameAr: repairText(
        getRoomTranslation(room.translations, "ar")?.name ||
          getRoomTranslation(room.translations, "en")?.name ||
          "",
      ),
      nameEn: repairText(
        getRoomTranslation(room.translations, "en")?.name ||
          getRoomTranslation(room.translations, "ar")?.name ||
          "",
      ),
      descriptionAr: repairText(
        getRoomTranslation(room.translations, "ar")?.description ||
          getRoomTranslation(room.translations, "en")?.description ||
          "",
      ),
      descriptionEn: repairText(
        getRoomTranslation(room.translations, "en")?.description ||
          getRoomTranslation(room.translations, "ar")?.description ||
          "",
      ),
    })),
    addons: (apiHotel.addons ?? []).map((addon, index) => ({
      photos: readOptionPhotos(addon.photos),
      id: addon.id ?? `addon-${index + 1}`,
      idIsSynthetic: !addon.id,
      price: parsePrice(addon.price) ?? Number.NaN,
      priceEgp: parsePrice(addon.price_egp),
      nameAr: repairText(
        getAddonTranslation(addon.translations, "ar")?.name ||
          getAddonTranslation(addon.translations, "en")?.name ||
          "",
      ),
      nameEn: repairText(
        getAddonTranslation(addon.translations, "en")?.name ||
          getAddonTranslation(addon.translations, "ar")?.name ||
          "",
      ),
      descriptionAr: repairText(
        getAddonTranslation(addon.translations, "ar")?.description ||
          getAddonTranslation(addon.translations, "en")?.description ||
          "",
      ),
      descriptionEn: repairText(
        getAddonTranslation(addon.translations, "en")?.description ||
          getAddonTranslation(addon.translations, "ar")?.description ||
          "",
      ),
    })),
    imageAssetIdsByUrl,
    createdAt: apiHotel.created_at ?? "",
    updatedAt: apiHotel.updated_at ?? "",
  };
}

async function parseResponse(response: Response) {
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    return response.json();
  }

  return response.text();
}

async function requestJson<T>(path = "", init?: RequestInit): Promise<T> {
  const headers = init?.method === "GET" ? new Headers(init.headers) : createAuthorizedHeaders(init?.headers);
  if (!(init?.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${HOTEL_API_BASE}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  const payload = await parseResponse(response);

  if (
    (response.status === 401 || response.status === 403) &&
    headers.has("Authorization")
  ) {
    broadcastUnauthorizedSession();
  }

  if (!response.ok) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "message" in payload &&
      typeof payload.message === "string"
        ? payload.message
        : `Request failed with status ${response.status}`;

    throw new HotelServiceError(message, response.status);
  }

  return payload as T;
}

type HotelUpdateOptions = {
  deleteRoomIds: string[];
  previousAddons?: HotelMutationAddonInput[];
};

function serializeAddon(addon: HotelMutationAddonInput, byId = false) {
  return {
    ...(byId && addon.id ? { id: addon.id } : {}),
    price: Math.max(0, addon.price),
    price_egp: parsePrice(addon.priceEgp),
    translations: [
      { language: "ar", name: addon.nameAr.trim(), description: addon.descriptionAr.trim() },
      { language: "en", name: addon.nameEn.trim(), description: addon.descriptionEn.trim() },
    ],
  };
}

function readOptionPhotos(photos: HotelOptionPhoto[] | undefined) {
  return Array.isArray(photos) ? photos.filter(photo => photo && typeof photo.id === "string" && photo.id &&
    typeof photo.url === "string" && /^(https?:\/\/|\/(?!\/))/i.test(photo.url)) : undefined;
}

function writeOptionPhotos(formData: FormData, photos: HotelOptionPhotoDraft[] | undefined, prefix: string) {
  return photos?.map((photo, index) => {
    if ("id" in photo) return { asset_id: photo.id };
    const uploadField = `${prefix}[${index}]`;
    formData.append(uploadField, photo.file, photo.file.name);
    return { upload_field: uploadField };
  });
}

function setAddonFormFields(formData: FormData, addons: HotelMutationAddonInput[], previous?: HotelMutationAddonInput[]) {
  const serializeWrite = (addon: HotelMutationAddonInput, index: number) => ({
    ...serializeAddon(addon, previous !== undefined),
    photo_order: writeOptionPhotos(formData, addon.photoOrder, `addonPhotos[${index}]`),
  });
  if (!previous) {
    formData.set("addons", JSON.stringify(addons.map(serializeWrite)));
    return;
  }

  const unchanged = previous.length === addons.length && addons.every(addon => addon.photoOrder === undefined) && previous.every((addon, index) =>
    JSON.stringify(serializeAddon(addon, true)) === JSON.stringify(serializeAddon(addons[index], true)),
  );
  if (unchanged) return;

  if (previous.some(addon => !addon.id)) {
    throw new HotelServiceError("تعذّر تعديل الترقيات لأن بعض معرّفاتها غير موجودة. أعد تحميل الفندق قبل المحاولة.", 400);
  }

  const previousById = new Map(previous.map(addon => [addon.id, JSON.stringify(serializeAddon(addon, true))]));
  const currentIds = new Set(addons.map(addon => addon.id));
  const updates = addons.filter(addon => !addon.id || addon.photoOrder !== undefined ||
    previousById.get(addon.id) !== JSON.stringify(serializeAddon(addon, true)),
  );
  const deletions = previous.filter(addon => !currentIds.has(addon.id)).map(addon => addon.id);
  if (!updates.length && !deletions.length) return;

  formData.set("addons_write_mode", "by_id");
  if (updates.length) formData.set("addons", JSON.stringify(updates.map(serializeWrite)));
  if (deletions.length) formData.set("delete_addon_ids", JSON.stringify(deletions));
}

function buildCreateFormData(
  input: HotelMutationInput,
  media?: HotelCreateMediaInput,
  roomUpdate?: HotelUpdateOptions,
) {
  for (const room of input.rooms) {
    const issue = validateHotelChildAgeSlots(room.childAgeSlots, room.childCapacity ?? null) || validateHotelChildPricing(room);
    if (issue) throw new HotelServiceError(issue, 400);
  }
  const baseSlug = slugifyHotel(input.slug || input.nameEn || input.nameAr);
  const enSlug = baseSlug;
  const arSlug = `${baseSlug}-ar`;
  const facilitiesAr = withHotelMealPlan(input.facilitiesAr, input.mealPlan);
  const facilitiesEn = withHotelMealPlan(input.facilitiesEn, input.mealPlan);
  const translations = [
    {
      language: "ar",
      name: input.nameAr.trim(),
      slug: arSlug,
      description: input.descriptionAr.trim(),
      Facilities: facilitiesAr,
    },
    {
      language: "en",
      name: input.nameEn.trim(),
      slug: enSlug,
      description: input.descriptionEn.trim(),
      Facilities: facilitiesEn,
    },
  ];
  const formData = new FormData();
  const rooms = input.rooms.map((room, index) => ({
    photo_order: writeOptionPhotos(formData, room.photoOrder, `roomPhotos[${index}]`),
    ...(roomUpdate && room.id ? { id: room.id } : {}),
    capacity: room.capacity === undefined ? undefined : String(Math.max(1, room.capacity)),
    adult_capacity: room.adultCapacity,
    child_capacity: room.childCapacity,
    child_age_slots: room.childAgeSlots,
    children_under_3_capacity: room.childrenUnder3Capacity,
    children_under_6_capacity: room.childrenUnder6Capacity,
    children_6_to_12_capacity: room.children6To12Capacity,
    ...serializeHotelChildPricing(room),
    price: Math.max(0, room.price),
    price_egp: parsePrice(room.priceEgp),
    translations: [
      {
        language: "ar",
        name: room.nameAr.trim(),
        description: room.descriptionAr.trim() || undefined,
      },
      {
        language: "en",
        name: room.nameEn.trim(),
        description: room.descriptionEn.trim() || undefined,
      },
    ],
  }));
  formData.set("slug", enSlug);
  formData.set("destination", input.destination);
  formData.set("initial_price", String(Math.max(0, input.initialPrice)));
  formData.set("initial_price_egp", String(parsePrice(input.initialPriceEgp) ?? ""));
  formData.set("original_price_egp", String(parsePrice(input.originalPriceEgp) ?? ""));
  formData.set("stars", input.stars);
  formData.set("rating", input.rating);
  formData.set("is_discounted", String(input.isDiscounted));
  formData.set(
    "discount_percentage",
    String(Math.max(0, input.discountPercentage ?? 0)),
  );
  formData.set(
    "original_price",
    String(Math.max(0, input.originalPrice ?? input.initialPrice)),
  );
  formData.set("youtube_video_url", input.youtubeVideoUrl.trim());
  formData.set("translations", JSON.stringify(translations));
  formData.set("rooms", JSON.stringify(rooms));
  if (roomUpdate) {
    formData.set("rooms_write_mode", "by_id");
    formData.set("delete_room_ids", JSON.stringify(roomUpdate.deleteRoomIds));
  }
  setAddonFormFields(formData, input.addons, roomUpdate?.previousAddons);

  for (const file of media?.mainImageFiles ?? []) {
    formData.append("mainImages", file, file.name);
  }

  for (const file of media?.galleryFiles ?? []) {
    formData.append("subImages", file, file.name);
  }

  for (const [index, assetId] of (media?.deleteAssetIds ?? []).entries()) {
    if (!assetId) continue;
    formData.append(`deleteAssetIds[${index}]`, assetId);
  }

  return formData;
}

export function createEmptyHotelInput(): HotelMutationInput {
  return {
    destination: "SHARM_EL_SHEIKH",
    slug: "",
    nameAr: "",
    nameEn: "",
    descriptionAr: "",
    descriptionEn: "",
    mealPlan: null,
    facilitiesAr: [],
    facilitiesEn: [],
    mainImage: "",
    gallery: [],
    initialPrice: 0,
    originalPrice: null,
    isDiscounted: false,
    discountPercentage: 0,
    stars: "FIVE",
    rating: "UNRATED",
    youtubeVideoUrl: "",
    rooms: [],
    addons: [],
  };
}

export function toHotelMutationInput(hotel: HotelRecord): HotelMutationInput {
  return {
    destination: hotel.destination,
    slug: hotel.slugEn || hotel.slugAr || hotel.slug,
    nameAr: hotel.nameAr,
    nameEn: hotel.nameEn,
    descriptionAr: hotel.descriptionAr,
    descriptionEn: hotel.descriptionEn,
    mealPlan: hotel.mealPlan,
    facilitiesAr: [...hotel.facilitiesAr],
    facilitiesEn: [...hotel.facilitiesEn],
    mainImage: hotel.mainImages[0] || hotel.mainImage,
    gallery: hotel.gallery.filter((url) => url !== hotel.mainImage),
    initialPrice: hotel.initialPrice,
    initialPriceEgp: hotel.initialPriceEgp,
    originalPrice: hotel.originalPrice,
    originalPriceEgp: hotel.originalPriceEgp,
    isDiscounted: hotel.isDiscounted,
    discountPercentage: hotel.discountPercentage,
    stars: hotel.starsValue,
    rating: hotel.ratingValue,
    youtubeVideoUrl: hotel.youtubeVideoUrl,
    rooms: hotel.rooms.map((room) => ({
      capacity: room.capacity,
      adultCapacity: room.adultCapacity, childCapacity: room.childCapacity,
      childAgeSlots: room.childAgeSlots,
      childrenUnder3Capacity: room.childrenUnder3Capacity, childrenUnder6Capacity: room.childrenUnder6Capacity, children6To12Capacity: room.children6To12Capacity,
      ...pickHotelChildPricing(room),
      price: room.price,
      priceEgp: room.priceEgp,
      nameAr: room.nameAr,
      nameEn: room.nameEn,
      descriptionAr: room.descriptionAr,
      descriptionEn: room.descriptionEn,
    })),
    addons: hotel.addons.map((addon) => ({
      price: addon.price,
      priceEgp: addon.priceEgp,
      nameAr: addon.nameAr,
      nameEn: addon.nameEn,
      descriptionAr: addon.descriptionAr,
      descriptionEn: addon.descriptionEn,
    })),
  };
}

export async function listHotels(options?: {
  page?: number;
  limit?: number;
  destination?: string;
  signal?: AbortSignal;
}) {
  const search = new URLSearchParams();

  if (options?.page) search.set("page", String(options.page));
  if (options?.limit) search.set("limit", String(options.limit));
  if (options?.destination) search.set("destination", options.destination);

  const query = search.toString();
  const payload = await requestJson<ApiHotelListResponse>(
    query ? `?${query}` : "",
    {
      method: "GET",
      signal: options?.signal,
    },
  );

  return {
    hotels: payload.data.filter((hotel) => !hotel.is_deleted).map(createHotelRecord),
    meta: payload.meta,
  };
}

export async function getHotelById(id: string, signal?: AbortSignal) {
  const payload = await requestJson<ApiHotel>(`/${id}`, {
    method: "GET",
    signal,
  });

  return createHotelRecord(payload);
}

export async function getHotelBySlug(slug: string, signal?: AbortSignal) {
  let page = 1;
  const limit = 100;

  while (true) {
    const result = await listHotels({ page, limit, signal });
    const found = result.hotels.find((hotel) =>
      [hotel.slug, hotel.slugAr, hotel.slugEn].includes(slug),
    );

    if (found) return found;
    if (page >= result.meta.totalPages) return null;
    page += 1;
  }
}

export async function createHotel(
  input: HotelMutationInput,
  media?: HotelCreateMediaInput,
) {
  const payload = await requestJson<ApiHotel>("", {
    method: "POST",
    body: buildCreateFormData(input, media),
  });

  const hotel = createHotelRecord(payload);
  clearHotelClientCache();
  writeHotelDetailCache(hotel);
  return hotel;
}

export async function updateHotel(
  id: string,
  input: HotelMutationInput,
  media?: HotelCreateMediaInput,
  roomUpdate?: HotelUpdateOptions,
) {
  const payload = await requestJson<ApiHotel>(`/${id}`, {
    method: "PATCH",
    body: buildCreateFormData(input, media, roomUpdate),
  });

  const hotel = createHotelRecord(payload);
  clearHotelClientCache();
  writeHotelDetailCache(hotel);
  return hotel;
}

export const MAX_HOTEL_ROOM_CAPACITY = 50;

const roomOccupancyApiFields = {
  capacity: "capacity",
  adultCapacity: "adult_capacity",
  childCapacity: "child_capacity",
  childrenUnder3Capacity: "children_under_3_capacity",
  childrenUnder6Capacity: "children_under_6_capacity",
  children6To12Capacity: "children_6_to_12_capacity",
} as const;

export type HotelRoomOccupancyChange = { capacity?: number; childAgeSlots?: HotelChildAgeSlots } &
  Partial<Record<Exclude<keyof typeof roomOccupancyApiFields, "capacity">, number | null>> & HotelChildPricing;

function readHotelChildAgeSlots(slots: number[] | undefined, childCapacity: number | null | undefined) {
  if (!Array.isArray(slots) || !slots.every(isHotelChildAgeSlotLimit) ||
      validateHotelChildAgeSlots(slots, childCapacity ?? null)) return undefined;
  return [...slots].sort((a, b) => a - b);
}

function readHotelChildAgeRates(rules: ApiHotelChildAgeRate[] | undefined) {
  if (!Array.isArray(rules)) return undefined;
  const result: HotelChildAgeRate[] = [];
  for (const rule of rules) {
    if (!rule || rule.nightly_rate === undefined || rule.nightly_rate_egp === undefined) return undefined;
    const nightlyRate = normalizeHotelChildRate(rule.nightly_rate);
    const nightlyRateEgp = normalizeHotelChildRate(rule.nightly_rate_egp);
    if ((rule.nightly_rate !== null && nightlyRate === undefined) ||
        (rule.nightly_rate_egp !== null && nightlyRateEgp === undefined)) return undefined;
    result.push({ age: rule.age, nightlyRate: nightlyRate ?? null, nightlyRateEgp: nightlyRateEgp ?? null });
  }
  return validateHotelChildAgeRates(result) ? undefined : groupHotelChildAgeRates(result);
}

function readHotelChildFeePolicy(data: ApiHotelChildFeePolicy | null | undefined, childCapacity: number | null) {
  if (data == null) return data;
  const nightlyRate = normalizeHotelChildRate(data.nightly_rate);
  const nightlyRateEgp = normalizeHotelChildRate(data.nightly_rate_egp);
  if ((data.nightly_rate !== null && nightlyRate === undefined) ||
      (data.nightly_rate_egp !== null && nightlyRateEgp === undefined)) return undefined;
  const policy: HotelChildFeePolicy = {
    freeUnderBySlot: data.free_under_by_slot, nightlyRate: nightlyRate ?? null, nightlyRateEgp: nightlyRateEgp ?? null,
  };
  return validateHotelChildFeePolicy(policy, childCapacity) ? undefined : policy;
}

function serializeHotelChildPricing(pricing: HotelChildPricing & { childCapacity?: number | null }) {
  const issue = validateHotelChildFeePolicy(pricing.childFeePolicy, pricing.childCapacity) ||
    validateHotelChildAgeRates(pricing.childAgeRates ?? []);
  if (issue) throw new HotelServiceError(issue, 400);
  return Object.fromEntries(hotelChildPricingKeys.flatMap<[string, unknown]>(key => {
    if (key === "childFeePolicy") {
      const policy = pricing.childFeePolicy;
      if (policy === undefined) return [];
      return [[hotelChildPricingFields[key], policy && {
        free_under_by_slot: policy.freeUnderBySlot,
        nightly_rate: normalizeHotelChildRate(policy.nightlyRate) ?? null,
        nightly_rate_egp: normalizeHotelChildRate(policy.nightlyRateEgp) ?? null,
      }]];
    }
    const value = pricing[key];
    if (value === undefined) return [];
    const serialized = Array.isArray(value) ? normalizeHotelChildAgeRates(value).map(rule => ({
      age: rule.age, nightly_rate: rule.nightlyRate, nightly_rate_egp: rule.nightlyRateEgp,
    })) : typeof value === "string" ? normalizeHotelChildRate(value) : value;
    if (serialized === undefined) throw new HotelServiceError("أدخل رسومًا غير سالبة بمنزلتين عشريتين كحد أقصى.", 400);
    return [[hotelChildPricingFields[key], serialized]];
  }));
}

export async function updateHotelRoomOccupancy(hotelId: string, roomId: string, changes: HotelRoomOccupancyChange) {
  const keys = Object.keys(roomOccupancyApiFields) as (keyof typeof roomOccupancyApiFields)[];
  const fields = keys.flatMap(key => {
    const value = changes[key];
    if (value === undefined) return [];
    const min = key === "capacity" || key === "adultCapacity" ? 1 : 0;
    if (value !== null && (!Number.isInteger(value) || value < min || value > MAX_HOTEL_ROOM_CAPACITY)) {
      throw new HotelServiceError("أدخل حدود سعة صحيحة ضمن النطاق المحدد لكل حقل.", 400);
    }
    return [[roomOccupancyApiFields[key], value] as const];
  });

  const { freeChildCount } = changes;
  if (freeChildCount != null && (!Number.isSafeInteger(freeChildCount) || freeChildCount < 0 || freeChildCount > MAX_HOTEL_ROOM_CAPACITY)) {
    throw new HotelServiceError("أدخل عددًا صحيحًا للأطفال المجانيين ضمن سعة الأطفال للغرفة.", 400);
  }
  const pricing = serializeHotelChildPricing(changes);
  const slotIssue = validateHotelChildAgeSlots(changes.childAgeSlots, changes.childCapacity);
  if (slotIssue) throw new HotelServiceError(slotIssue, 400);

  const body = new FormData();
  body.set("rooms_write_mode", "by_id");
  body.set("rooms", JSON.stringify([{
    id: roomId, ...Object.fromEntries(fields), child_age_slots: changes.childAgeSlots, ...pricing,
  }]));
  await requestJson<unknown>(`/${encodeURIComponent(hotelId)}`, { method: "PATCH", body });
  clearHotelClientCache();

  const hotel = await getHotelById(hotelId);
  const room = hotel.rooms.find(room => room.id === roomId && !room.idIsSynthetic);
  if (room && (hotelChildPricingKeys.some(key => changes[key] !== undefined &&
    !hotelChildPricingFieldMatches(room, changes, key)) ||
    (freeChildCount === null && (room.extraChildNightlyRate != null || room.extraChildNightlyRateEgp != null)))) {
    throw new HotelServiceError("لم يؤكد الخادم حفظ رسوم الأطفال. أعد تحميل بيانات الفندق قبل المحاولة.", 409);
  }
  if (!room || keys.some(key => changes[key] !== undefined && (room[key] ?? null) !== changes[key]) ||
      (changes.childAgeSlots !== undefined && !sameHotelChildAgeSlots(room.childAgeSlots, changes.childAgeSlots))) {
    throw new HotelServiceError("لم يؤكد الخادم حفظ سعة الغرفة. أعد تحميل بيانات الفندق قبل المحاولة.", 409);
  }
  writeHotelDetailCache(hotel);
  return room;
}

export async function updateHotelRoomCapacity(hotelId: string, roomId: string, capacity: number) {
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_HOTEL_ROOM_CAPACITY) {
    throw new HotelServiceError("أدخل سعة من ١ إلى ٥٠ ضيفًا للغرفة.", 400);
  }

  return (await updateHotelRoomOccupancy(hotelId, roomId, { capacity })).capacity;
}

export async function deleteHotel(id: string) {
  await requestJson<unknown>(`/${id}`, {
    method: "DELETE",
  });
  clearHotelClientCache();
}
