"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import FlexibleImage from "@/components/FlexibleImage";
import FileUpload, { type FileUploadItem } from "@/components/admin/FileUpload";
import DualPriceInputs from "@/components/admin/DualPriceInputs";
import HotelRoomCalendar from "@/components/admin/HotelRoomCalendar";
import HotelRoomCapacityDialog from "@/components/admin/HotelRoomCapacityDialog";
import HotelRoomChildSettings from "@/components/admin/HotelRoomChildSettings";
import HotelCapacityInput from "@/components/admin/HotelCapacityInput";
import HotelOptionPhotoFields from "@/components/admin/HotelOptionPhotoFields";
import { fitHotelChildFeePolicy, hotelChildPricingFieldMatches, hotelChildPricingKeys, legacyHotelChildPricingKeys, matchSavedHotelRooms,
  pickHotelChildPricing, restoreHotelRoomChildSettingsDraft, validateHotelChildPricing, type HotelChildPricing } from "@/lib/hotel-child-pricing";
import { fitLegacyHotelChildLimits, sameHotelChildAgeSlots,
  unrestrictedHotelChildOccupancy, type HotelChildAgeSlots } from "@/lib/hotel-child-occupancy";
import { hotelAvailabilityDemo, hotelCalendarEnabled as calendarEnabled } from "@/lib/hotel-availability-service";
import { demoHotel } from "@/lib/hotel-availability-demo";
import { isValidPriceInput, hasRetainedEgpPrices } from "@/lib/visitor-pricing";
import { formatPrice } from "@/lib/currency";
import {
  HOTEL_DESTINATION_OPTIONS,
  HOTEL_MEAL_PLAN_OPTIONS,
  MAX_HOTEL_ROOM_CAPACITY,
  HotelServiceError,
  createHotelRecord,
  createHotel,
  deleteHotel,
  getHotelMealPlanLabel,
  getHotelById,
  listHotels,
  normalizeHotelSearch,
  slugifyHotel,
  updateHotel,
  type HotelDestination,
  type HotelMealPlan,
  type HotelMutationAddonInput,
  type HotelMutationInput,
  type HotelOptionPhotoDraft,
  type HotelRecord,
  type HotelRoomRecord,
} from "@/lib/hotel-service";

interface Room extends HotelChildPricing {
  photos?: HotelOptionPhotoDraft[];
  id?: string;
  capacity?: number;
  adultCapacity?: number;
  childCapacity?: number;
  childAgeSlots?: HotelChildAgeSlots;
  childrenUnder3Capacity?: number | null;
  childrenUnder6Capacity?: number | null;
  children6To12Capacity?: number | null;
  nameAr: string;
  nameEn: string;
  price: number;
  priceEgp?: number | null;
  descriptionAr: string;
  descriptionEn: string;
}

const roomCapacityKeys = ["adultCapacity", "childCapacity", "childrenUnder3Capacity", "childrenUnder6Capacity", "children6To12Capacity"] as const;

interface RoomAddOn {
  photos?: HotelOptionPhotoDraft[];
  id?: string;
  nameAr: string;
  nameEn: string;
  price: number;
  priceEgp?: number | null;
  descriptionAr: string;
  descriptionEn: string;
}

interface Amenity {
  labelAr: string;
  labelEn: string;
}

interface Hotel {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  cityAr: string;
  cityEn: string;
  descriptionAr: string;
  descriptionEn: string;
  mealPlan: HotelMealPlan | null;
  mainImages: string[];
  gallery: string[];
  youtubeUrl: string;
  stars: number;
  price: number;
  priceEgp?: number | null;
  filterTag?: "most_booked" | "highest_rated" | "lowest_price" | null;
  discount?: string;
  originalPrice?: number;
  originalPriceEgp?: number | null;
  amenities: Amenity[];
  rooms: Room[];
  roomAddOns: RoomAddOn[];
  imageAssetIdsByUrl?: Record<string, string[]>;
}

const MAX_MAIN_IMAGES = 5;
const MAX_GALLERY_IMAGES = 10;

const mockHotels: Hotel[] = [
  {
    id: "1",
    slug: "rixos-sharm",
    nameAr: "Rixos Sharm Resort",
    nameEn: "Rixos Sharm Resort",
    cityAr: "Sharm El Sheikh",
    cityEn: "Sharm El Sheikh",
    descriptionAr:
      "Luxury beachfront resort with private beach access, multiple pools, and premium family-friendly amenities.",
    descriptionEn:
      "Luxury beachfront resort with private beach access, multiple pools, and premium family-friendly amenities.",
    mealPlan: "ALL_INCLUSIVE",
    mainImages: [
      "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1920&q=80",
      "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1920&q=80",
    ],
    gallery: [
      "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=1920&q=80",
      "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=1920&q=80",
    ],
    youtubeUrl: "https://www.youtube.com/embed/oQziT2AN8nE",
    stars: 5,
    price: 120,
    filterTag: "most_booked",
    discount: "20%",
    originalPrice: 150,
    amenities: [
      { labelAr: "Infinity pool", labelEn: "Infinity pool" },
      { labelAr: "Private beach", labelEn: "Private beach" },
      { labelAr: "Spa", labelEn: "Spa" },
    ],
    rooms: [
      { nameAr: "Luxury Double Room", nameEn: "Luxury Double Room", price: 120, descriptionAr: "2 guests", descriptionEn: "2 guests" },
      { nameAr: "Sea View Room", nameEn: "Sea View Room", price: 160, descriptionAr: "2 guests + 1 child", descriptionEn: "2 guests + 1 child" },
    ],
    roomAddOns: [
      { nameAr: "Sea View", nameEn: "Sea View", price: 40, descriptionAr: "Direct sea view", descriptionEn: "Direct sea view" },
      { nameAr: "Front Row", nameEn: "Front Row", price: 60, descriptionAr: "Closer to the beach", descriptionEn: "Closer to the beach" },
    ],
  },
  {
    id: "2",
    slug: "stella-hurghada",
    nameAr: "Stella Hurghada Hotel",
    nameEn: "Stella Hurghada Hotel",
    cityAr: "Hurghada",
    cityEn: "Hurghada",
    descriptionAr:
      "Upscale Red Sea stay with private beach access and a broad range of water activities.",
    descriptionEn:
      "Upscale Red Sea stay with private beach access and a broad range of water activities.",
    mealPlan: "BREAKFAST_AND_DINNER",
    mainImages: ["https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=1920&q=80"],
    gallery: [],
    youtubeUrl: "",
    stars: 4,
    price: 80,
    filterTag: "lowest_price",
    amenities: [
      { labelAr: "Multiple pools", labelEn: "Multiple pools" },
      { labelAr: "Private beach", labelEn: "Private beach" },
      { labelAr: "Kids club", labelEn: "Kids club" },
    ],
    rooms: [
      { nameAr: "Double Room", nameEn: "Double Room", price: 80, descriptionAr: "2 guests", descriptionEn: "2 guests" },
      { nameAr: "Family Room", nameEn: "Family Room", price: 120, descriptionAr: "4 guests + 2 children", descriptionEn: "4 guests + 2 children" },
    ],
    roomAddOns: [{ nameAr: "Pool View", nameEn: "Pool View", price: 20, descriptionAr: "Outdoor pool view", descriptionEn: "Outdoor pool view" }],
  },
  {
    id: "3",
    slug: "movenpick-ain-sokhna",
    nameAr: "Movenpick Ain Sokhna Hotel",
    nameEn: "Movenpick Ain Sokhna Hotel",
    cityAr: "Ain Sokhna",
    cityEn: "Ain Sokhna",
    descriptionAr:
      "Peaceful Red Sea escape suited for weekend breaks close to Cairo.",
    descriptionEn:
      "Peaceful Red Sea escape suited for weekend breaks close to Cairo.",
    mealPlan: "BREAKFAST_ONLY",
    mainImages: ["https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1920&q=80"],
    gallery: [],
    youtubeUrl: "",
    stars: 5,
    price: 100,
    filterTag: "most_booked",
    discount: "20%",
    originalPrice: 125,
    amenities: [
      { labelAr: "Heated pool", labelEn: "Heated pool" },
      { labelAr: "Fitness center", labelEn: "Fitness center" },
      { labelAr: "Free parking", labelEn: "Free parking" },
    ],
    rooms: [
      { nameAr: "Double Room", nameEn: "Double Room", price: 100, descriptionAr: "2 guests", descriptionEn: "2 guests" },
      { nameAr: "Family Suite", nameEn: "Family Suite", price: 180, descriptionAr: "4 guests + 1 child", descriptionEn: "4 guests + 1 child" },
    ],
    roomAddOns: [],
  },
  {
    id: "4",
    slug: "kempinski-soma-bay",
    nameAr: "Kempinski Soma Bay Hotel",
    nameEn: "Kempinski Soma Bay Hotel",
    cityAr: "Hurghada",
    cityEn: "Hurghada",
    descriptionAr:
      "High-end resort experience combining premium hospitality with natural coastal scenery.",
    descriptionEn:
      "High-end resort experience combining premium hospitality with natural coastal scenery.",
    mealPlan: "NO_MEALS",
    mainImages: ["https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=1920&q=80"],
    gallery: [],
    youtubeUrl: "",
    stars: 5,
    price: 150,
    filterTag: "highest_rated",
    amenities: [
      { labelAr: "Diving center", labelEn: "Diving center" },
      { labelAr: "Golf course", labelEn: "Golf course" },
      { labelAr: "World-class spa", labelEn: "World-class spa" },
    ],
    rooms: [
      { nameAr: "Deluxe Room", nameEn: "Deluxe Room", price: 150, descriptionAr: "2 guests", descriptionEn: "2 guests" },
      { nameAr: "Private Villa", nameEn: "Private Villa", price: 400, descriptionAr: "6 guests", descriptionEn: "6 guests" },
    ],
    roomAddOns: [{ nameAr: "Suite Upgrade", nameEn: "Suite Upgrade", price: 90, descriptionAr: "Larger room with better view", descriptionEn: "Larger room with better view" }],
  },
];

const emptyHotel: Omit<Hotel, "id"> = {
  slug: "",
  nameAr: "",
  nameEn: "",
  cityAr: "شرم الشيخ",
  cityEn: "Sharm El Sheikh",
  descriptionAr: "",
  descriptionEn: "",
  mealPlan: null,
  mainImages: [],
  gallery: [],
  youtubeUrl: "",
  stars: 5,
  price: Number.NaN,
  priceEgp: null,
  filterTag: null,
  discount: "",
  originalPrice: undefined,
  amenities: [],
  rooms: [],
  roomAddOns: [],
  imageAssetIdsByUrl: {},
};

const emptyAmenityInput: Amenity = {
  labelAr: "",
  labelEn: "",
};

const emptyRoomInput: Room = {
  capacity: 2,
  nameAr: "",
  nameEn: "",
  price: Number.NaN,
  priceEgp: null,
  descriptionAr: "",
  descriptionEn: "",
};

const emptyRoomAddOnInput: RoomAddOn = {
  nameAr: "",
  nameEn: "",
  price: Number.NaN,
  priceEgp: null,
  descriptionAr: "",
  descriptionEn: "",
};

function makeSlug(value: string) {
  const normalized = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");

  return normalized || `hotel-${Date.now()}`;
}

function cloneHotel(hotel: Omit<Hotel, "id"> | Hotel): Omit<Hotel, "id"> {
  const rest = { ...hotel } as Partial<Hotel>;
  delete rest.id;

  return {
    ...(rest as Omit<Hotel, "id">),
    mainImages: [...(rest.mainImages ?? [])],
    gallery: [...(rest.gallery ?? [])],
    amenities: (rest.amenities ?? []).map((amenity) => ({ ...amenity })),
    rooms: (rest.rooms ?? []).map((room) => ({ ...room })),
    roomAddOns: (rest.roomAddOns ?? []).map((addOn) => ({ ...addOn })),
    imageAssetIdsByUrl: Object.fromEntries(
      Object.entries(rest.imageAssetIdsByUrl ?? {}).map(([url, assetIds]) => [url, [...assetIds]]),
    ),
  };
}

function getCoverImage(hotel: Pick<Hotel, "mainImages" | "gallery">) {
  return hotel.mainImages[0] || hotel.gallery[0] || "";
}

const DESTINATION_OPTIONS: Array<{
  value: HotelDestination;
  aliases: string[];
}> = HOTEL_DESTINATION_OPTIONS.map((option) => ({
  value: option.value,
  aliases: [...option.aliases, option.labelAr, option.labelEn],
}));

function normalizeValue(value: string) {
  return value.toLowerCase().trim().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

function resolveDestination(cityAr: string, cityEn: string): HotelDestination | null {
  const normalizedValues = [cityAr, cityEn].map(normalizeValue).filter(Boolean);
  const destination = DESTINATION_OPTIONS.find((option) =>
    option.aliases.some((alias) => normalizedValues.includes(normalizeValue(alias))),
  );

  return destination?.value ?? null;
}

const DESTINATION_SELECT_OPTIONS: Array<{
  value: HotelDestination;
  labelAr: string;
  labelEn: string;
}> = HOTEL_DESTINATION_OPTIONS.map((option) => ({
  value: option.value,
  labelAr: option.labelAr,
  labelEn: option.labelEn,
}));

function getDestinationOption(cityAr: string, cityEn: string) {
  const destination = resolveDestination(cityAr, cityEn);

  return (
    DESTINATION_SELECT_OPTIONS.find((option) => option.value === destination) ??
    DESTINATION_SELECT_OPTIONS[0]
  );
}

function capacityLabel(capacity: number, language: "ar" | "en") {
  return language === "ar" ? `${capacity} أشخاص` : `${capacity} guests`;
}

function extractCapacity(...values: string[]) {
  for (const value of values) {
    const match = value.match(/\d+/);
    if (!match) continue;
    const parsed = Number(match[0]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }

  return 2;
}

function mapHotelRoomRecordToRoom(room: HotelRoomRecord): Room {
  return {
    photos: room.photos,
    ...pickHotelChildPricing(room),
    id: room.idIsSynthetic ? undefined : room.id,
    capacity: room.capacity,
    adultCapacity: room.adultCapacity,
    childCapacity: room.childCapacity,
    childAgeSlots: room.childAgeSlots,
    childrenUnder3Capacity: room.childrenUnder3Capacity,
    childrenUnder6Capacity: room.childrenUnder6Capacity,
    children6To12Capacity: room.children6To12Capacity,
    nameAr: room.nameAr,
    nameEn: room.nameEn,
    price: room.price,
    priceEgp: room.priceEgp,
    descriptionAr: room.descriptionAr || capacityLabel(room.capacity, "ar"),
    descriptionEn: room.descriptionEn || capacityLabel(room.capacity, "en"),
  };
}

function mapHotelRecordToHotel(hotel: HotelRecord): Hotel {
  return {
    id: hotel.id,
    slug: hotel.slugEn || hotel.slug || hotel.id,
    nameAr: hotel.nameAr,
    nameEn: hotel.nameEn,
    cityAr: hotel.destinationLabelAr,
    cityEn: hotel.destinationLabelEn,
    descriptionAr: hotel.descriptionAr,
    descriptionEn: hotel.descriptionEn,
    mealPlan: hotel.mealPlan,
    mainImages: [...hotel.mainImages],
    gallery: [...hotel.gallery],
    youtubeUrl: hotel.youtubeVideoUrl,
    stars: hotel.stars,
    price: hotel.initialPrice,
    priceEgp: hotel.initialPriceEgp,
    filterTag:
      hotel.ratingValue === "MOST_BOOKED"
        ? "most_booked"
        : hotel.ratingValue === "TOP_RATED"
          ? "highest_rated"
          : hotel.ratingValue === "LOWEST_PRICE"
            ? "lowest_price"
            : null,
    discount: hotel.discountPercentage ? `${hotel.discountPercentage}%` : "",
    originalPrice: hotel.originalPrice ?? undefined,
    originalPriceEgp: hotel.originalPriceEgp,
    amenities: hotel.facilitiesAr.map((labelAr, index) => ({
      labelAr,
      labelEn: hotel.facilitiesEn[index] ?? "",
    })),
    rooms: hotel.rooms.map(mapHotelRoomRecordToRoom),
    roomAddOns: hotel.addons.map((addon) => ({
      photos: addon.photos,
      id: addon.idIsSynthetic ? undefined : addon.id,
      nameAr: addon.nameAr,
      nameEn: addon.nameEn,
      price: addon.price,
      priceEgp: addon.priceEgp,
      descriptionAr: addon.descriptionAr,
      descriptionEn: addon.descriptionEn,
    })),
    imageAssetIdsByUrl: Object.fromEntries(
      Object.entries(hotel.imageAssetIdsByUrl ?? {}).map(([url, assetIds]) => [url, [...assetIds]]),
    ),
  };
}

function removePendingFile(files: Record<string, File>, url: string): Record<string, File> {
  if (!(url in files)) return files;

  const nextFiles = { ...files };
  delete nextFiles[url];

  if (url.startsWith("blob:")) {
    URL.revokeObjectURL(url);
  }

  return nextFiles;
}

function collectRemovedAssetIds(
  assetIdsByUrl: Record<string, string[]> | undefined,
  currentUrls: string[],
) {
  const currentUrlSet = new Set(currentUrls);

  return Array.from(
    new Set(
      Object.entries(assetIdsByUrl ?? {})
        .filter(([url]) => !currentUrlSet.has(url))
        .flatMap(([, assetIds]) => assetIds),
    ),
  );
}

function mapAddonToMutationInput(addOn: RoomAddOn): HotelMutationAddonInput {
  return {
    id: addOn.id,
    price: Math.max(0, addOn.price),
    priceEgp: addOn.priceEgp,
    nameAr: addOn.nameAr.trim(),
    nameEn: addOn.nameEn.trim() || addOn.nameAr.trim(),
    descriptionAr: addOn.descriptionAr.trim(),
    descriptionEn: addOn.descriptionEn.trim() || addOn.descriptionAr.trim(),
  };
}

function changedPhotoOrder(option: Room | RoomAddOn, previous?: Room | RoomAddOn) {
  const photos = option.photos ?? [];
  const original = previous?.photos ?? [];
  const same = photos.length === original.length && photos.every((photo, index) => {
    const saved = original[index];
    return photo === saved || ("id" in photo && "id" in saved && photo.id === saved.id);
  });
  return same ? undefined : photos;
}

function optionPhotosRetained(
  changes: HotelMutationInput["rooms"] | HotelMutationInput["addons"],
  saved: (Room | RoomAddOn)[],
  previous: (Room | RoomAddOn)[] = [],
) {
  return changes.every(({ photoOrder, id, nameAr, nameEn }) => {
    if (!photoOrder) return true;
    const matches = saved.filter(option => id ? option.id === id : option.nameAr === nameAr && option.nameEn === nameEn);
    const photos = matches[0]?.photos;
    const previousPhotos = id ? previous.find(option => option.id === id)?.photos ?? [] : [];
    const previousIds = new Set(previousPhotos.flatMap(photo => "id" in photo ? [photo.id] : []));
    const distinct = new Set(photos?.flatMap(photo => "id" in photo ? [photo.id] : [])).size;
    return matches.length === 1 && photos?.length === photoOrder.length && distinct === photoOrder.length && photos.every((photo, index) => {
      const expected = photoOrder[index];
      return "id" in photo && ("id" in expected ? photo.id === expected.id : !previousIds.has(photo.id));
    });
  });
}

function mapHotelToMutationInput(hotel: Omit<Hotel, "id">): HotelMutationInput | null {
  const destination = resolveDestination(hotel.cityAr, hotel.cityEn);
  if (!destination) return null;

  const parsedDiscount = Number.parseInt((hotel.discount ?? "").replace(/[^\d]/g, ""), 10);
  const discountPercentage =
    Number.isFinite(parsedDiscount) && parsedDiscount > 0 ? parsedDiscount : null;
  const mainImage = hotel.mainImages[0] ?? hotel.gallery[0] ?? "";
  const gallery = [
    ...hotel.mainImages.slice(1, MAX_MAIN_IMAGES),
    ...hotel.gallery.slice(0, MAX_GALLERY_IMAGES),
  ].filter(Boolean);

  return {
    destination,
    slug: slugifyHotel(hotel.slug || hotel.nameEn || hotel.nameAr),
    nameAr: hotel.nameAr.trim(),
    nameEn: hotel.nameEn.trim() || hotel.nameAr.trim(),
    descriptionAr: hotel.descriptionAr.trim(),
    descriptionEn: hotel.descriptionEn.trim() || hotel.descriptionAr.trim(),
    mealPlan: hotel.mealPlan,
    facilitiesAr: hotel.amenities.map((amenity) => amenity.labelAr.trim()).filter(Boolean),
    facilitiesEn: hotel.amenities.map((amenity) => amenity.labelEn.trim()).filter(Boolean),
    mainImage,
    gallery,
    initialPrice: Math.max(0, hotel.price),
    initialPriceEgp: hotel.priceEgp,
    originalPriceEgp: hotel.originalPriceEgp,
    originalPrice: hotel.originalPrice && hotel.originalPrice > 0 ? hotel.originalPrice : null,
    isDiscounted: Boolean(discountPercentage),
    discountPercentage,
    stars:
      hotel.stars <= 1
        ? "ONE"
        : hotel.stars === 2
          ? "TWO"
          : hotel.stars === 3
            ? "THREE"
            : hotel.stars === 4
              ? "FOUR"
              : "FIVE",
    rating:
      hotel.filterTag === "most_booked"
        ? "MOST_BOOKED"
        : hotel.filterTag === "highest_rated"
          ? "TOP_RATED"
          : hotel.filterTag === "lowest_price"
            ? "LOWEST_PRICE"
            : "UNRATED",
    youtubeVideoUrl: hotel.youtubeUrl.trim(),
    rooms: hotel.rooms.map((room) => ({
      ...pickHotelChildPricing(room),
      id: room.id,
      capacity: room.capacity ?? extractCapacity(room.descriptionAr, room.descriptionEn),
      adultCapacity: room.adultCapacity, childCapacity: room.childCapacity,
      childAgeSlots: room.childAgeSlots,
      childrenUnder3Capacity: room.childrenUnder3Capacity, childrenUnder6Capacity: room.childrenUnder6Capacity, children6To12Capacity: room.children6To12Capacity,
      price: Math.max(0, room.price),
      priceEgp: room.priceEgp,
      nameAr: room.nameAr.trim(),
      nameEn: room.nameEn.trim() || room.nameAr.trim(),
      descriptionAr: room.descriptionAr.trim(),
      descriptionEn: room.descriptionEn.trim() || room.descriptionAr.trim(),
    })),
    addons: hotel.roomAddOns.map(mapAddonToMutationInput),
  };
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof HotelServiceError || error instanceof Error) {
    return error.message;
  }

  return fallback;
}

export default function AdminHotels() {
  const [hotels, setHotels] = useState<Hotel[]>(() => hotelAvailabilityDemo ? [mapHotelRecordToHotel(createHotelRecord(demoHotel))] : calendarEnabled ? [] : mockHotels);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [calendarHotel, setCalendarHotel] = useState<Hotel | null>(null);
  const [capacityHotelId, setCapacityHotelId] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const optionPreviewUrls = useRef(new Set<string>());
  useEffect(() => {
    if (!showModal) return;
    const urls = optionPreviewUrls.current;
    return () => {
      urls.forEach(url => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, [showModal]);
  const [editing, setEditing] = useState<Hotel | null>(null);
  const [form, setForm] = useState<Omit<Hotel, "id">>(cloneHotel(emptyHotel));
  const [amenityInput, setAmenityInput] = useState<Amenity>(emptyAmenityInput);
  const [roomInput, setRoomInput] = useState<Room>(emptyRoomInput);
  const [roomAddOnInput, setRoomAddOnInput] = useState<RoomAddOn>(emptyRoomAddOnInput);
  const [editingRoomIndex, setEditingRoomIndex] = useState<number | null>(null);
  const [editingRoomAddOnIndex, setEditingRoomAddOnIndex] = useState<number | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [mainImagesKey, setMainImagesKey] = useState(0);
  const [galleryKey, setGalleryKey] = useState(0);
  const [mainImageFiles, setMainImageFiles] = useState<Record<string, File>>({});
  const [galleryFiles, setGalleryFiles] = useState<Record<string, File>>({});
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalNeedsReload, setModalNeedsReload] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);

  const capacityHotel = hotels.find(hotel => hotel.id === capacityHotelId);
  const [firstCapacityRoom, ...otherCapacityRooms] = capacityHotel?.rooms.flatMap(room => room.id ? [{ ...room, id: room.id }] : []) ?? [];
  const localizedHotels = hotels.filter((hotel) => hotel.nameEn.trim() && hotel.descriptionEn.trim()).length;
  const totalRooms = hotels.reduce((sum, hotel) => sum + hotel.rooms.length, 0);
  const totalAmenities = hotels.reduce((sum, hotel) => sum + hotel.amenities.length, 0);
  const totalRoomAddOns = hotels.reduce((sum, hotel) => sum + hotel.roomAddOns.length, 0);
  const normalizedQuery = normalizeHotelSearch(searchQuery);
  const visibleHotels = normalizedQuery
    ? hotels.filter((hotel) =>
        [hotel.nameAr, hotel.nameEn, hotel.cityAr, hotel.cityEn].some((value) =>
          normalizeHotelSearch(value).includes(normalizedQuery),
        ),
      )
    : hotels;

  useEffect(() => {
    let mounted = true;

    const loadHotels = async () => {
      try {
        const response = await listHotels({ page: 1, limit: 100 });
        if (!mounted) return;
        const loaded = response.hotels.map(mapHotelRecordToHotel);
        setHotels(hotelAvailabilityDemo ? [mapHotelRecordToHotel(createHotelRecord(demoHotel)), ...loaded.filter(hotel => hotel.id !== demoHotel.id)] : loaded);
      } catch (error) {
        if (!mounted) return;
        setNotice({
          tone: "error",
          message: getErrorMessage(error, "تعذر تحميل الفنادق من الخادم."),
        });
      }
    };

    void loadHotels();

    return () => {
      mounted = false;
    };
  }, []);

  const resetFormState = () => {
    setForm(cloneHotel(emptyHotel));
    setAmenityInput(emptyAmenityInput);
    setRoomInput(emptyRoomInput);
    setRoomAddOnInput(emptyRoomAddOnInput);
    setEditingRoomIndex(null);
    setEditingRoomAddOnIndex(null);
    setMainImageFiles({});
    setGalleryFiles({});
    setMainImagesKey((value) => value + 1);
    setGalleryKey((value) => value + 1);
    setModalError(null);
    setModalNeedsReload(false);
  };

  const openAdd = () => {
    setEditing(null);
    resetFormState();
    setForm(cloneHotel(emptyHotel));
    setModalError(null);
    setShowModal(true);
  };

  const openEdit = (hotel: Hotel) => {
    setModalNeedsReload(false);
    setEditing(hotel);
    setForm(cloneHotel(hotel));
    setAmenityInput(emptyAmenityInput);
    setRoomInput(emptyRoomInput);
    setRoomAddOnInput(emptyRoomAddOnInput);
    setEditingRoomIndex(null);
    setEditingRoomAddOnIndex(null);
    setMainImageFiles({});
    setGalleryFiles({});
    setMainImagesKey((value) => value + 1);
    setGalleryKey((value) => value + 1);
    setModalError(null);
    setShowModal(true);
  };

  const addAmenity = () => {
    if (!amenityInput.labelAr.trim()) return;

    setForm((current) => ({
      ...current,
      amenities: [
        ...current.amenities,
        {
          labelAr: amenityInput.labelAr.trim(),
          labelEn: amenityInput.labelEn.trim(),
        },
      ],
    }));
    setAmenityInput(emptyAmenityInput);
  };

  const addRoom = () => {
    if (!isValidPriceInput(roomInput.price) || !isValidPriceInput(roomInput.priceEgp)) { setModalError("أدخل سعر الدولار وسعر الجنيه بقيم صحيحة غير سالبة."); return; }
    if (!roomInput.nameAr.trim()) return;
    if (!Number.isSafeInteger(roomInput.capacity) || roomInput.capacity! < 1) { setModalError("أدخل سعة صحيحة لا تقل عن ضيف واحد."); return; }
    if (!Number.isSafeInteger(roomInput.adultCapacity) || !Number.isSafeInteger(roomInput.childCapacity) ||
        roomInput.adultCapacity! < 1 || roomInput.adultCapacity! > roomInput.capacity! ||
        roomInput.childCapacity! < 0 || roomInput.childCapacity! > Math.min(roomInput.capacity!, MAX_HOTEL_ROOM_CAPACITY)) {
      setModalError("راجع الحد الأقصى للضيوف والبالغين والأطفال في إعدادات الغرفة."); return;
    }
    const previousRoom = editingRoomIndex === null ? undefined : form.rooms[editingRoomIndex];
    const legacyLimits = fitLegacyHotelChildLimits(previousRoom, roomInput.capacity!, roomInput.childCapacity);
    const childFeePolicy = fitHotelChildFeePolicy(roomInput.childFeePolicy, roomInput.childCapacity);
    const pricing = {
      ...roomInput,
      ...legacyLimits,
      childFeePolicy: childFeePolicy === null && previousRoom?.childFeePolicy === undefined ? undefined : childFeePolicy,
    };
    const pricingIssue = validateHotelChildPricing(pricing);
    if (pricingIssue) { setModalError(pricingIssue); return; }
    setModalError(null);
    const newRoom = {
      photos: roomInput.photos,
      ...pickHotelChildPricing(pricing),
      id: roomInput.id,
      capacity: roomInput.capacity,
      adultCapacity: roomInput.adultCapacity, childCapacity: roomInput.childCapacity,
      childrenUnder3Capacity: pricing.childrenUnder3Capacity, childrenUnder6Capacity: pricing.childrenUnder6Capacity, children6To12Capacity: pricing.children6To12Capacity,
      ...unrestrictedHotelChildOccupancy(roomInput, roomInput.childCapacity),
      nameAr: roomInput.nameAr.trim(),
      nameEn: roomInput.nameEn.trim(),
      price: roomInput.price,
      priceEgp: roomInput.priceEgp,
      descriptionAr: roomInput.descriptionAr.trim(),
      descriptionEn: roomInput.descriptionEn.trim(),
    };

    if (editingRoomIndex !== null) {
      setForm((current) => ({
        ...current,
        rooms: current.rooms.map((r, i) => (i === editingRoomIndex ? newRoom : r)),
      }));
      setEditingRoomIndex(null);
    } else {
      setForm((current) => ({
        ...current,
        rooms: [...current.rooms, newRoom],
      }));
    }
    setRoomInput(emptyRoomInput);
  };

  const removeRoom = (index: number) => {
    if (editingRoomIndex === index) cancelEditRoom();
    else if (editingRoomIndex !== null && editingRoomIndex > index) setEditingRoomIndex(editingRoomIndex - 1);
    setForm(current => ({ ...current, rooms: current.rooms.filter((_, itemIndex) => itemIndex !== index) }));
  };

  const startEditRoom = (index: number) => {
    const room = form.rooms[index];
    setRoomInput({ ...room });
    setEditingRoomIndex(index);
  };

  const cancelEditRoom = () => {
    setRoomInput(emptyRoomInput);
    setEditingRoomIndex(null);
  };

  const addRoomAddOn = () => {
    if (!isValidPriceInput(roomAddOnInput.price) || !isValidPriceInput(roomAddOnInput.priceEgp)) { setModalError("أدخل سعر الدولار وسعر الجنيه بقيم صحيحة غير سالبة."); return; }
    if (!roomAddOnInput.nameAr.trim()) return;
    const newAddOn = {
      photos: roomAddOnInput.photos,
      id: roomAddOnInput.id,
      nameAr: roomAddOnInput.nameAr.trim(),
      nameEn: roomAddOnInput.nameEn.trim(),
      price: roomAddOnInput.price,
      priceEgp: roomAddOnInput.priceEgp,
      descriptionAr: roomAddOnInput.descriptionAr.trim(),
      descriptionEn: roomAddOnInput.descriptionEn.trim(),
    };

    if (editingRoomAddOnIndex !== null) {
      setForm((current) => ({
        ...current,
        roomAddOns: current.roomAddOns.map((a, i) => (i === editingRoomAddOnIndex ? newAddOn : a)),
      }));
      setEditingRoomAddOnIndex(null);
    } else {
      setForm((current) => ({
        ...current,
        roomAddOns: [...current.roomAddOns, newAddOn],
      }));
    }
    setRoomAddOnInput(emptyRoomAddOnInput);
  };

  const startEditRoomAddOn = (index: number) => {
    const addOn = form.roomAddOns[index];
    setRoomAddOnInput({ ...addOn });
    setEditingRoomAddOnIndex(index);
  };

  const cancelEditRoomAddOn = () => {
    setRoomAddOnInput(emptyRoomAddOnInput);
    setEditingRoomAddOnIndex(null);
  };

  const removeRoomAddOn = (index: number) => {
    if (editingRoomAddOnIndex === index) cancelEditRoomAddOn();
    else if (editingRoomAddOnIndex !== null && editingRoomAddOnIndex > index) {
      setEditingRoomAddOnIndex(editingRoomAddOnIndex - 1);
    }
    setForm(current => ({ ...current, roomAddOns: current.roomAddOns.filter((_, itemIndex) => itemIndex !== index) }));
  };

  const appendMainImages = (items: FileUploadItem[]) => {
    const remainingSlots = Math.max(MAX_MAIN_IMAGES - form.mainImages.length, 0);
    const acceptedItems = items.slice(0, remainingSlots);

    if (acceptedItems.length > 0) {
      setForm((current) => ({
        ...current,
        mainImages: [...current.mainImages, ...acceptedItems.map((item) => item.url)],
      }));
      setMainImageFiles((current) => {
        const nextFiles = { ...current };

        acceptedItems.forEach((item) => {
          nextFiles[item.url] = item.file;
        });

        return nextFiles;
      });
    }

    if (acceptedItems.length < items.length) {
      setModalError(
        remainingSlots === 0
          ? "Main image limit reached."
          : `Only ${remainingSlots} more main image${remainingSlots === 1 ? "" : "s"} can be added.`,
      );
    } else {
      setModalError(null);
    }

    setMainImagesKey((value) => value + 1);
  };

  const appendGalleryImages = (items: FileUploadItem[]) => {
    const remainingSlots = Math.max(MAX_GALLERY_IMAGES - form.gallery.length, 0);
    const acceptedItems = items.slice(0, remainingSlots);

    if (acceptedItems.length > 0) {
      setForm((current) => ({
        ...current,
        gallery: [...current.gallery, ...acceptedItems.map((item) => item.url)],
      }));
      setGalleryFiles((current) => {
        const nextFiles = { ...current };

        acceptedItems.forEach((item) => {
          nextFiles[item.url] = item.file;
        });

        return nextFiles;
      });
    }

    if (acceptedItems.length < items.length) {
      setModalError(
        remainingSlots === 0
          ? "Gallery image limit reached."
          : `Only ${remainingSlots} more gallery image${remainingSlots === 1 ? "" : "s"} can be added.`,
      );
    } else {
      setModalError(null);
    }

    setGalleryKey((value) => value + 1);
  };

  const handleSave = async () => {
    if (isSaving || modalNeedsReload) return;
    setModalError(null);
    const savedRoomInput = editingRoomIndex === null ? emptyRoomInput : form.rooms[editingRoomIndex];
    if (changedPhotoOrder(roomInput, savedRoomInput) ||
        changedPhotoOrder(roomAddOnInput, editingRoomAddOnIndex === null ? undefined : form.roomAddOns[editingRoomAddOnIndex])) {
      setModalError("احفظ تعديل الغرفة أو الترقية أولًا لإرفاق صورها بالفندق.");
      return;
    }
    if (!sameHotelChildAgeSlots(savedRoomInput.childAgeSlots, roomInput.childAgeSlots) ||
        roomCapacityKeys.some(key => savedRoomInput[key] !== roomInput[key]) ||
        hotelChildPricingKeys.some(key => !hotelChildPricingFieldMatches(savedRoomInput, roomInput, key))) {
      setModalError("احفظ إعدادات الغرفة أولًا، ثم احفظ الفندق.");
      return;
    }
    const entries = [{ price: form.price, priceEgp: form.priceEgp }, ...form.rooms, ...form.roomAddOns];
    if (entries.some(entry => !isValidPriceInput(entry.price) || !isValidPriceInput(entry.priceEgp))) {
      setModalError("أدخل سعر الدولار وسعر الجنيه للفندق وجميع الغرف والإضافات. يمكن إدخال صفر للإضافات المجانية.");
      return;
    }
    if (form.discount && (!isValidPriceInput(form.originalPrice) || !isValidPriceInput(form.originalPriceEgp) || form.originalPrice! <= form.price || form.originalPriceEgp! <= form.priceEgp!)) {
      setModalError("أدخل السعر الأصلي بكل عملة بقيمة أكبر من السعر الحالي.");
      return;
    }

    if (!form.nameAr.trim()) {
      setModalError("Hotel name is required.");
      return;
    }

    if (!form.mealPlan) {
      setModalError("Meal plan is required.");
      return;
    }

    const payload: Omit<Hotel, "id"> = {
      ...form,
      slug: form.slug.trim() || makeSlug(form.nameEn || form.nameAr),
      nameAr: form.nameAr.trim(),
      nameEn: form.nameEn.trim(),
      cityAr: form.cityAr.trim(),
      cityEn: form.cityEn.trim(),
      descriptionAr: form.descriptionAr.trim(),
      descriptionEn: form.descriptionEn.trim(),
      mealPlan: form.mealPlan,
      youtubeUrl: form.youtubeUrl.trim(),
      mainImages: form.mainImages.slice(0, MAX_MAIN_IMAGES),
      gallery: form.gallery.slice(0, MAX_GALLERY_IMAGES),
      amenities: form.amenities.map((amenity) => ({
        labelAr: amenity.labelAr.trim(),
        labelEn: amenity.labelEn.trim(),
      })),
      rooms: form.rooms.map((room) => ({
        photos: room.photos,
        ...pickHotelChildPricing(room),
        id: room.id,
        capacity: room.capacity,
        adultCapacity: room.adultCapacity, childCapacity: room.childCapacity,
        childrenUnder3Capacity: room.childrenUnder3Capacity, childrenUnder6Capacity: room.childrenUnder6Capacity, children6To12Capacity: room.children6To12Capacity,
        ...unrestrictedHotelChildOccupancy(room, room.childCapacity),
        nameAr: room.nameAr.trim(),
        nameEn: room.nameEn.trim(),
        price: room.price,
      priceEgp: room.priceEgp,
        descriptionAr: room.descriptionAr.trim(),
        descriptionEn: room.descriptionEn.trim(),
      })),
      roomAddOns: form.roomAddOns.map((addOn) => ({
        photos: addOn.photos,
        id: addOn.id,
        nameAr: addOn.nameAr.trim(),
        nameEn: addOn.nameEn.trim(),
        price: addOn.price,
      priceEgp: addOn.priceEgp,
        descriptionAr: addOn.descriptionAr.trim(),
        descriptionEn: addOn.descriptionEn.trim(),
      })),
    };

    if (calendarEnabled && editing?.rooms.some(room => !room.id)) {
      setModalError("تعذّر حفظ أنواع الغرف لأن بياناتها لا تحتوي على المعرّفات المطلوبة. أعد تحميل الفندق قبل المحاولة.");
      return;
    }
    if (calendarEnabled && payload.rooms.some(room => !Number.isSafeInteger(room.capacity) || room.capacity! < 1)) {
      setModalError("راجع سعة كل نوع غرفة قبل الحفظ.");
      return;
    }
    const mutationInput = mapHotelToMutationInput(payload);

    if (!mutationInput) {
      setModalError("Selected city is not supported.");
      setNotice({ tone: "error", message: "Unable to resolve the hotel destination." });
      return;
    }

    mutationInput.rooms.forEach((room, index) => {
      room.photoOrder = changedPhotoOrder(payload.rooms[index], editing?.rooms.find(saved => saved.id && saved.id === room.id));
    });
    mutationInput.addons.forEach((addon, index) => {
      addon.photoOrder = changedPhotoOrder(payload.roomAddOns[index], editing?.roomAddOns.find(saved => saved.id && saved.id === addon.id));
    });
    const optionImages = [...mutationInput.rooms, ...mutationInput.addons].some(option => option.photoOrder !== undefined) ||
      [...(editing?.rooms ?? []), ...(editing?.roomAddOns ?? [])].some(option => option.photos?.length);
    const hasChildAgeSettings = [...mutationInput.rooms, ...(editing?.rooms ?? [])]
      .some(room => room.childAgeRates?.length || room.childAgeSlots !== undefined || room.childFeePolicy !== undefined);
    const updateById = calendarEnabled || optionImages || hasChildAgeSettings;
    if (optionImages && editing && [...editing.rooms, ...editing.roomAddOns].some(option => !option.id)) {
      setModalError("يلزم وجود معرّف لكل غرفة وترقية لحفظ صورها. أعد تحميل الفندق قبل المحاولة.");
      return;
    }
    if (hasChildAgeSettings && editing?.rooms.some(room => !room.id)) {
      setModalError("يلزم وجود معرّف لكل غرفة لحفظ إعدادات أعمار الأطفال. أعد تحميل الفندق قبل المحاولة.");
      return;
    }

    if (updateById && editing) {
      mutationInput.rooms = mutationInput.rooms.map(room => {
        const previous = room.id ? editing.rooms.find(saved => saved.id === room.id) : undefined;
        if (!previous) return room;
        const changedRoom = { ...room };
        if (sameHotelChildAgeSlots(previous.childAgeSlots, room.childAgeSlots)) delete changedRoom.childAgeSlots;
        const legacyPricingChanged = legacyHotelChildPricingKeys.some(key =>
          room[key] !== undefined && !hotelChildPricingFieldMatches(previous, room, key));
        for (const key of hotelChildPricingKeys) {
          const unchanged = key === "childAgeRates" || key === "childFeePolicy"
            ? hotelChildPricingFieldMatches(previous, room, key) : !legacyPricingChanged;
          if (unchanged) delete changedRoom[key];
        }
        return changedRoom;
      });
    }
    const roomChildSettingsWrites = mutationInput.rooms.filter(room =>
      room.childAgeSlots !== undefined || hotelChildPricingKeys.some(key => room[key] !== undefined));

    setIsSaving(true);
    let photoWriteAccepted = false;

    try {
      const currentImageUrls = [...payload.mainImages, ...payload.gallery];
      const removedAssetIds = editing
        ? collectRemovedAssetIds(editing.imageAssetIdsByUrl, currentImageUrls)
        : [];
      const media = {
        mainImageFiles: Object.values(mainImageFiles),
        galleryFiles: Object.values(galleryFiles),
        deleteAssetIds: removedAssetIds,
      };

      const savedHotel = editing
        ? await updateHotel(editing.id, mutationInput, media, updateById ? {
            deleteRoomIds: editing.rooms.flatMap(room => room.id && !payload.rooms.some(next => next.id === room.id) ? [room.id] : []),
            previousAddons: editing.roomAddOns.map(mapAddonToMutationInput),
          } : undefined)
        : await createHotel(mutationInput, media);
      photoWriteAccepted = [...mutationInput.rooms, ...mutationInput.addons].some(option => option.photoOrder !== undefined);

      const nextHotel = mapHotelRecordToHotel(
        editing ? await getHotelById(editing.id) : savedHotel,
      );

      setHotels((current) =>
        editing
          ? current.map((hotel) => (hotel.id === editing.id ? nextHotel : hotel))
          : [nextHotel, ...current],
      );

      if (!optionPhotosRetained(mutationInput.rooms, nextHotel.rooms, editing?.rooms) ||
          !optionPhotosRetained(mutationInput.addons, nextHotel.roomAddOns, editing?.roomAddOns)) {
        setModalNeedsReload(true);
        setModalError("استقبل الخادم الطلب لكن لم يؤكد حفظ الصور. أعد فتح الفندق للتحقق من الصور المحفوظة قبل المحاولة مجددًا.");
        return;
      }

      const pricesRetained = nextHotel.priceEgp === payload.priceEgp
        && (!payload.discount || nextHotel.originalPriceEgp === payload.originalPriceEgp)
        && hasRetainedEgpPrices(payload.rooms, nextHotel.rooms)
        && hasRetainedEgpPrices(payload.roomAddOns, nextHotel.roomAddOns);
      if (!pricesRetained) {
        setModalError("استقبل الخادم الطلب لكنه لم يؤكد حفظ أسعار الجنيه. يلزم تحديث الباك إند؛ احتفظ بالقيم المدخلة لحين الربط.");
        return;
      }
      const matchedRooms = matchSavedHotelRooms(nextHotel.rooms, mutationInput.rooms, updateById);
      const capacitiesRetained = mutationInput.rooms.every(room => {
        if (!roomCapacityKeys.some(key => room[key] !== undefined)) return true;
        const saved = matchedRooms.get(room);
        return saved && roomCapacityKeys.every(key => room[key] === undefined || (saved[key] ?? null) === room[key]);
      });
      if (!capacitiesRetained) {
        setModalError("لم يؤكد الخادم حفظ حدود سعة البالغين والأطفال. يلزم تحديث الباك إند قبل اعتمادها؛ القيم ما زالت في النموذج.");
        return;
      }
      const childSettingsRetained = roomChildSettingsWrites.every(room => {
        const saved = matchedRooms.get(room);
        return saved && (room.childAgeSlots === undefined || sameHotelChildAgeSlots(saved.childAgeSlots, room.childAgeSlots)) &&
          hotelChildPricingKeys.every(key => room[key] === undefined || hotelChildPricingFieldMatches(saved, room, key));
      });
      if (!childSettingsRetained) {
        const rooms = restoreHotelRoomChildSettingsDraft(nextHotel.rooms, roomChildSettingsWrites, updateById);
        if (!rooms) {
          setModalNeedsReload(true);
          setModalError("تم حفظ الفندق ولم يتأكد حفظ إعدادات الأطفال. أعد فتح الفندق لمراجعة معرّفات الغرف قبل إعادة المحاولة.");
          return;
        }
        resetFormState();
        setEditing(nextHotel);
        setForm({ ...cloneHotel(nextHotel), rooms });
        setModalError("لم يؤكد الخادم حفظ إعدادات الأطفال. القيم ما زالت في النموذج.");
        return;
      }
      setNotice({
        tone: "success",
        message: editing ? "Hotel changes saved successfully." : "Hotel added successfully.",
      });
      setShowModal(false);
      resetFormState();
      setEditing(null);
    } catch (error) {
      if (photoWriteAccepted) setModalNeedsReload(true);
      const fallbackMessage = editing
        ? "Unable to save hotel changes right now."
        : "Unable to add the hotel right now.";
      const message = getErrorMessage(error, fallbackMessage);

      setModalError(
        message === "Internal server error"
          ? editing
            ? "Server rejected the update request. Check the fields and images, then try again."
            : "Server rejected the create request. Check the required fields, then try again."
          : message,
      );
      setNotice({
        tone: "error",
        message: getErrorMessage(error, fallbackMessage),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;

    try {
      await deleteHotel(deleteId);
      setHotels((current) => current.filter((hotel) => hotel.id !== deleteId));
      setDeleteId(null);
      setNotice({ tone: "success", message: "Deleted hotel successfully." });
    } catch (error) {
      setNotice({
        tone: "error",
        message: getErrorMessage(error, "Unable to delete the hotel right now."),
      });
    }
  };

  const renderStars = (count: number) =>
    "\u2605".repeat(Math.max(0, Math.min(5, count))) +
    "\u2606".repeat(Math.max(0, 5 - Math.min(5, count)));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#111]">الفنادق</h1>
          <p className="text-sm text-[#6B7280] mt-1">إدارة الفنادق والمنتجعات مع محتوى عربي وإنجليزي وصور متعددة وإضافات الغرف.</p>
        </div>
        <button onClick={openAdd} className="flex items-center justify-center gap-2 bg-[#111] text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-[#333] transition-colors">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
          إضافة فندق
        </button>
      </div>

      {notice && (
        <div className={`rounded-2xl border px-4 py-3 text-sm ${notice.tone === "success" ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]" : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"}`}>
          {notice.message}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#F3F4F6] p-5">
          <p className="text-sm text-[#6B7280]">إجمالي الفنادق</p>
          <p className="text-3xl font-bold text-[#111] mt-2">{hotels.length}</p>
          <p className="text-xs text-[#9CA3AF] mt-2">فنادق قابلة للتحرير من لوحة التحكم</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#F3F4F6] p-5">
          <p className="text-sm text-[#6B7280]">محتوى مترجم</p>
          <p className="text-3xl font-bold text-[#111] mt-2">{localizedHotels}</p>
          <p className="text-xs text-[#9CA3AF] mt-2">فنادق تحتوي على اسم ووصف بالإنجليزية</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#F3F4F6] p-5">
          <p className="text-sm text-[#6B7280]">التهيئات</p>
          <p className="text-3xl font-bold text-[#111] mt-2">{totalRooms + totalAmenities + totalRoomAddOns}</p>
          <p className="text-xs text-[#9CA3AF] mt-2">{totalRooms} غرفة + {totalAmenities} مرفق + {totalRoomAddOns} إضافة</p>
        </div>
      </div>

      <div className="relative w-full sm:max-w-md">
        <Search aria-hidden="true" className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-[#6B7280]" />
        <input
          ref={searchInputRef}
          type="search"
          aria-label="البحث عن فندق"
          placeholder="ابحث باسم الفندق أو المدينة"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          className="w-full rounded-xl border border-[#E5E7EB] bg-white py-2.5 ps-10 pe-12 text-sm text-[#111] placeholder:text-[#6B7280] focus:border-[#6B7280] focus:outline-2 focus:outline-offset-2 focus:outline-[#6B7280] [&::-webkit-search-cancel-button]:hidden"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label="مسح البحث"
            onClick={() => {
              setSearchQuery("");
              searchInputRef.current?.focus();
            }}
            className="absolute end-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111] focus-visible:outline-2 focus-visible:outline-[#6B7280]"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {normalizedQuery && visibleHotels.length === 0 && (
          <p role="status" className="col-span-full rounded-2xl border border-[#F3F4F6] bg-white px-4 py-8 text-center text-sm text-[#6B7280]">
            لا توجد فنادق تطابق البحث.
          </p>
        )}
        {visibleHotels.map((hotel) => {
          const coverImage = getCoverImage(hotel);

          return (
            <div key={hotel.id} className="bg-white rounded-2xl border border-[#F3F4F6] overflow-hidden group hover:shadow-lg transition-all duration-300">
              <div className="relative h-44 overflow-hidden bg-[#F3F4F6]">
                {coverImage ? (
                  <FlexibleImage src={coverImage} alt={hotel.nameAr} fill sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-sm text-[#9CA3AF]">لا توجد صورة</div>
                )}
                <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm rounded-full px-2.5 py-0.5 text-xs font-medium text-[#F59E0B]">
                  {renderStars(hotel.stars)}
                </div>
                {hotel.cityAr && (
                  <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm rounded-full px-2.5 py-0.5 text-xs font-medium text-[#374151]">
                    {hotel.cityAr}
                  </div>
                )}
              </div>
              <div className="p-5">
                <div className="flex items-start justify-between gap-3 mb-1">
                  <div>
                    <h3 className="font-bold text-[#111] leading-snug">{hotel.nameAr}</h3>
                    <p className="text-[11px] text-[#9CA3AF] mt-0.5" dir="ltr">{hotel.nameEn || "—"}</p>
                  </div>
                  <span className="text-sm font-semibold text-[#111] shrink-0">
                    {formatPrice(hotel.price, "ar")}<span className="block text-xs text-[#64748b]">{formatPrice(hotel.priceEgp ?? Number.NaN, "ar", "EGP")}</span><span className="text-[10px] text-[#9CA3AF] font-normal">/ليلة</span>
                  </span>
                </div>
                <p className="text-xs text-[#6B7280] mb-3 line-clamp-2">{hotel.descriptionAr}</p>
                <p className="text-[11px] text-[#9CA3AF] mb-3 line-clamp-2" dir="ltr">{hotel.descriptionEn || "No English description yet"}</p>
                <div className="flex flex-wrap gap-2 text-[11px] text-[#6B7280] mb-4">
                  <span>{hotel.mainImages.length} صور رئيسية</span>
                  <span>·</span>
                  <span>{hotel.gallery.length} صور معرض</span>
                  <span>·</span>
                  <span>{hotel.roomAddOns.length} إضافات غرف</span>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {hotel.mealPlan && (
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-medium text-sky-700">
                      {getHotelMealPlanLabel(hotel.mealPlan, "ar")}
                    </span>
                  )}
                  {hotel.filterTag && (() => {
                    const tagMap = {
                      most_booked: { label: "🔥 الأكثر حجزاً", cls: "bg-orange-100 text-orange-700" },
                      highest_rated: { label: "⭐ الأعلى تقييماً", cls: "bg-yellow-100 text-yellow-700" },
                      lowest_price: { label: "💰 الأقل سعراً", cls: "bg-emerald-100 text-emerald-700" },
                    };
                    const tag = tagMap[hotel.filterTag];
                    return tag ? <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${tag.cls}`}>{tag.label}</span> : null;
                  })()}
                  {hotel.discount && (
                    <span className="bg-red-100 text-red-600 rounded-full px-2.5 py-0.5 text-[10px] font-medium">خصم {hotel.discount}</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {calendarEnabled && hotel.rooms.some(room => room.id) && <button type="button" onClick={() => setCalendarHotel(hotel)} className="flex-1 whitespace-nowrap rounded-xl border border-sky-200 px-2 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-50">تقويم التوافر</button>}
                  {!(hotelAvailabilityDemo && hotel.id === demoHotel.id) && hotel.rooms.some(room => room.id) && (
                    <button type="button" aria-haspopup="dialog" onClick={() => setCapacityHotelId(hotel.id)}
                      className="flex-1 whitespace-nowrap rounded-xl border border-sky-200 px-2 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-50">
                      السعة والرسوم
                    </button>
                  )}
                  {!(hotelAvailabilityDemo && hotel.id === demoHotel.id) && <><button onClick={() => openEdit(hotel)} className="flex-1 py-2 border border-[#E5E7EB] rounded-xl text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] transition-colors">تعديل</button>
                  <button onClick={() => setDeleteId(hotel.id)} className="py-2 px-3 border border-[#E5E7EB] rounded-xl text-[#EF4444] hover:bg-[#FEF2F2] hover:border-[#FEF2F2] transition-colors">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" /></svg>
                  </button></>}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {calendarHotel && <HotelRoomCalendar key={calendarHotel.id} hotelId={calendarHotel.id} hotelName={calendarHotel.nameAr}
        rooms={calendarHotel.rooms.flatMap(room => room.id ? [{ id: room.id, name: room.nameAr || room.nameEn, capacity: room.capacity }] : [])}
        onCapacitySaved={(roomId, capacity) => {
          const updateCapacity = (hotel: Hotel) => hotel.id === calendarHotel.id
            ? { ...hotel, rooms: hotel.rooms.map(room => room.id === roomId ? { ...room, capacity } : room) }
            : hotel;
          setHotels(current => current.map(updateCapacity));
          setCalendarHotel(current => current && updateCapacity(current));
        }}
        onClose={() => setCalendarHotel(null)} />}

      {capacityHotel && firstCapacityRoom && (
        <HotelRoomCapacityDialog
          key={capacityHotel.id}
          hotelId={capacityHotel.id}
          hotelName={capacityHotel.nameAr || capacityHotel.nameEn}
          rooms={[firstCapacityRoom, ...otherCapacityRooms]}
          onClose={() => setCapacityHotelId(null)}
          onSaved={savedRoom => {
            const nextRoom = mapHotelRoomRecordToRoom(savedRoom);
            setHotels(current => current.map(hotel => hotel.id === capacityHotel.id
              ? { ...hotel, rooms: hotel.rooms.map(room => room.id === savedRoom.id ? nextRoom : room) }
              : hotel));
          }}
        />
      )}

      {showModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowModal(false)} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-[#111]">{editing ? "تعديل الفندق" : "إضافة فندق جديد"}</h2>
              <button onClick={() => setShowModal(false)} className="p-1 rounded-lg hover:bg-[#F3F4F6] text-[#6B7280]">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <div className="space-y-6">
              {modalError && (
                <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
                  {modalError}
                </div>
              )}

              <section>
                <p className="text-[10px] font-semibold text-[#9CA3AF] uppercase tracking-wider mb-3">المعلومات الأساسية</p>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1.5">اسم الفندق بالعربي *</label>
                    <input value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} className="w-full border border-[#E5E7EB] rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1.5">Hotel name in English</label>
                    <input value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} dir="ltr" className="w-full border border-[#E5E7EB] rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1.5">المدينة</label>
                    <select
                      value={getDestinationOption(form.cityAr, form.cityEn).value}
                      onChange={(e) => {
                        const option = DESTINATION_SELECT_OPTIONS.find(
                          (item) => item.value === e.target.value,
                        );
                        if (!option) return;
                        setForm({
                          ...form,
                          cityAr: option.labelAr,
                          cityEn: option.labelEn,
                        });
                      }}
                      className="w-full border border-[#E5E7EB] rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors bg-white"
                    >
                      {DESTINATION_SELECT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.labelAr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1.5">City in English</label>
                    <input value={getDestinationOption(form.cityAr, form.cityEn).labelEn} readOnly dir="ltr" className="w-full border border-[#E5E7EB] rounded-xl px-4 py-2.5 text-sm bg-[#F9FAFB] text-[#6B7280] focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1.5">Slug (رابط)</label>
                    <input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="hotel-name-slug" dir="ltr" className="w-full border border-[#E5E7EB] rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                  </div>
                  <div>
                    <DualPriceInputs label="السعر الابتدائي / ليلة" usd={form.price} egp={form.priceEgp} onChange={(price, priceEgp) => setForm({ ...form, price, priceEgp })} />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1.5">نظام الوجبات</label>
                    <select
                      value={form.mealPlan ?? ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          mealPlan: e.target.value ? (e.target.value as HotelMealPlan) : null,
                        })
                      }
                      className="w-full border border-[#E5E7EB] rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors bg-white"
                    >
                      <option value="">اختر نظام الوجبات</option>
                      {HOTEL_MEAL_PLAN_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {getHotelMealPlanLabel(option.value, "ar")}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[11px] text-[#9CA3AF]">
                      سيظهر هذا الخيار داخل بطاقة الفندق في الواجهة.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1.5">الوصف بالعربي</label>
                    <textarea value={form.descriptionAr} onChange={(e) => setForm({ ...form, descriptionAr: e.target.value })} rows={5} className="w-full border border-[#E5E7EB] rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors resize-none" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1.5">Description in English</label>
                    <textarea value={form.descriptionEn} onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })} dir="ltr" rows={5} className="w-full border border-[#E5E7EB] rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors resize-none" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1.5">التقييم (نجوم)</label>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((count) => (
                        <button key={count} type="button" onClick={() => setForm({ ...form, stars: count })} className={`text-2xl transition-colors ${count <= form.stars ? "text-[#F59E0B]" : "text-[#E5E7EB]"}`}>
                          ★
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              <section>
                <p className="text-[10px] font-semibold text-[#9CA3AF] uppercase tracking-wider mb-3">التصنيف والخصم</p>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-2">تصنيف الفندق في الفلتر</label>
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { value: null, label: "بدون تصنيف", color: "bg-[#F3F4F6]", activeColor: "bg-[#111] text-white", textColor: "text-[#6B7280]" },
                        { value: "most_booked", label: "🔥 الأكثر حجزاً", color: "bg-orange-50 border-orange-200", activeColor: "bg-orange-500 text-white border-orange-500", textColor: "text-orange-700" },
                        { value: "highest_rated", label: "⭐ الأعلى تقييماً", color: "bg-yellow-50 border-yellow-200", activeColor: "bg-yellow-500 text-white border-yellow-500", textColor: "text-yellow-700" },
                        { value: "lowest_price", label: "💰 الأقل سعراً", color: "bg-emerald-50 border-emerald-200", activeColor: "bg-emerald-500 text-white border-emerald-500", textColor: "text-emerald-700" },
                      ] as const).map((option) => {
                        const isActive = form.filterTag === option.value;

                        return (
                          <button
                            key={String(option.value)}
                            type="button"
                            onClick={() => setForm({ ...form, filterTag: option.value })}
                            className={`px-3 py-2 rounded-xl text-xs font-medium border transition-all ${isActive ? `${option.activeColor} border-transparent` : `${option.color} ${option.textColor} border`}`}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-2">الخصم</label>
                    <div className="flex items-center gap-3 mb-2">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, discount: form.discount ? "" : "10%", originalPrice: undefined, originalPriceEgp: null })}
                        className={`relative w-10 h-5 rounded-full transition-colors shrink-0 ${form.discount ? "bg-[#111]" : "bg-[#E5E7EB]"}`}
                      >
                        <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${form.discount ? "left-5" : "left-0.5"}`} />
                      </button>
                      <span className="text-xs text-[#6B7280]">{form.discount ? "يوجد خصم" : "لا يوجد خصم"}</span>
                    </div>
                    {form.discount && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-[#9CA3AF] mb-1">نسبة الخصم (مثال: 20%)</label>
                          <input value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} placeholder="20%" dir="ltr" className="w-full border border-[#E5E7EB] rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                        </div>
                        <div>
                          <DualPriceInputs label="السعر الأصلي قبل الخصم" usd={form.originalPrice ?? Number.NaN} egp={form.originalPriceEgp} onChange={(originalPrice, originalPriceEgp) => setForm({ ...form, originalPrice, originalPriceEgp })} />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              <section>
                <p className="text-[10px] font-semibold text-[#9CA3AF] uppercase tracking-wider mb-3">الوسائط</p>
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-[#374151]">الصور الرئيسية</label>
                      <span className="text-[11px] text-[#9CA3AF]">{form.mainImages.length}/{MAX_MAIN_IMAGES}</span>
                    </div>
                    {form.mainImages.length > 0 && (
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3">
                        {form.mainImages.map((image, index) => (
                          <div key={`${image}-${index}`} className="relative h-24 rounded-xl overflow-hidden bg-[#F3F4F6]">
                            <FlexibleImage src={image} alt={`main-${index}`} fill sizes="96px" className="w-full h-full object-cover" />
                            <button type="button" onClick={() => {
                              setForm((current) => ({
                                ...current,
                                mainImages: current.mainImages.filter((_, itemIndex) => itemIndex !== index),
                              }));
                              setMainImageFiles((current) => removePendingFile(current, image));
                            }} className="absolute top-1 left-1 w-5 h-5 bg-black/60 hover:bg-black/80 text-white rounded-full flex items-center justify-center text-xs transition-colors">×</button>
                          </div>
                        ))}
                      </div>
                    )}
                    {form.mainImages.length < MAX_MAIN_IMAGES ? (
                      <FileUpload
                        key={mainImagesKey}
                        label="إضافة صورة رئيسية"
                        accept="image"
                        multiple
                        previewHeight="h-24"
                        onFilesChange={appendMainImages}
                      />
                    ) : (
                      <p className="text-xs text-[#9CA3AF]">تم الوصول للحد الأقصى للصور الرئيسية.</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1.5">رابط يوتيوب (اختياري)</label>
                    <input value={form.youtubeUrl} onChange={(e) => setForm({ ...form, youtubeUrl: e.target.value })} placeholder="https://www.youtube.com/embed/..." dir="ltr" className="w-full border border-[#E5E7EB] rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-[#374151]">معرض الصور</label>
                      <span className="text-[11px] text-[#9CA3AF]">{form.gallery.length}/{MAX_GALLERY_IMAGES}</span>
                    </div>
                    {form.gallery.length > 0 && (
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3">
                        {form.gallery.map((image, index) => (
                          <div key={`${image}-${index}`} className="relative h-24 rounded-xl overflow-hidden bg-[#F3F4F6]">
                            <FlexibleImage src={image} alt={`gallery-${index}`} fill sizes="96px" className="w-full h-full object-cover" />
                            <button type="button" onClick={() => {
                              setForm((current) => ({
                                ...current,
                                gallery: current.gallery.filter((_, itemIndex) => itemIndex !== index),
                              }));
                              setGalleryFiles((current) => removePendingFile(current, image));
                            }} className="absolute top-1 left-1 w-5 h-5 bg-black/60 hover:bg-black/80 text-white rounded-full flex items-center justify-center text-xs transition-colors">×</button>
                          </div>
                        ))}
                      </div>
                    )}
                    {form.gallery.length < MAX_GALLERY_IMAGES ? (
                      <FileUpload
                        key={galleryKey}
                        label="إضافة صورة للمعرض"
                        accept="image"
                        multiple
                        previewHeight="h-24"
                        onFilesChange={appendGalleryImages}
                      />
                    ) : (
                      <p className="text-xs text-[#9CA3AF]">تم الوصول للحد الأقصى لصور المعرض.</p>
                    )}
                  </div>
                </div>
              </section>

              <section>
                <p className="text-[10px] font-semibold text-[#9CA3AF] uppercase tracking-wider mb-3">المرافق</p>
                <div className="space-y-2 mb-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input value={amenityInput.labelAr} onChange={(e) => setAmenityInput({ ...amenityInput, labelAr: e.target.value })} placeholder="اسم المرفق بالعربي" className="border border-[#E5E7EB] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                    <input value={amenityInput.labelEn} onChange={(e) => setAmenityInput({ ...amenityInput, labelEn: e.target.value })} placeholder="Amenity name in English" dir="ltr" className="border border-[#E5E7EB] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                  </div>
                  <button type="button" onClick={addAmenity} className="w-full md:w-auto px-4 py-2.5 bg-[#F3F4F6] rounded-xl text-sm font-medium hover:bg-[#E5E7EB] transition-colors">+ إضافة مرفق</button>
                </div>
                <div className="space-y-2">
                  {form.amenities.map((amenity, index) => (
                    <div key={`${amenity.labelAr}-${index}`} className="flex flex-col gap-2 bg-[#F9FAFB] rounded-xl px-4 py-3 text-sm md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="font-medium text-[#111]">{amenity.labelAr}</p>
                        <p className="text-xs text-[#9CA3AF] mt-1" dir="ltr">{amenity.labelEn || "—"}</p>
                      </div>
                      <button type="button" onClick={() => setForm((current) => ({ ...current, amenities: current.amenities.filter((_, itemIndex) => itemIndex !== index) }))} className="text-[#9CA3AF] hover:text-[#EF4444]">×</button>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <p className="text-[10px] font-semibold text-[#9CA3AF] uppercase tracking-wider mb-3">أنواع الغرف</p>
                <div className="space-y-2 mb-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input value={roomInput.nameAr} onChange={(e) => setRoomInput({ ...roomInput, nameAr: e.target.value })} placeholder="اسم الغرفة بالعربي" className="border border-[#E5E7EB] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                    <input value={roomInput.nameEn} onChange={(e) => setRoomInput({ ...roomInput, nameEn: e.target.value })} placeholder="Room name in English" dir="ltr" className="border border-[#E5E7EB] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input value={roomInput.descriptionAr} onChange={(e) => setRoomInput({ ...roomInput, descriptionAr: e.target.value })} placeholder="الوصف بالعربي مثل: شخصين" className="border border-[#E5E7EB] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                    <input value={roomInput.descriptionEn} onChange={(e) => setRoomInput({ ...roomInput, descriptionEn: e.target.value })} placeholder="Description in English" dir="ltr" className="border border-[#E5E7EB] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <HotelRoomChildSettings
                      pricing={roomInput} childCapacity={roomInput.childCapacity}
                      maxChildCapacity={Math.min(roomInput.capacity ?? MAX_HOTEL_ROOM_CAPACITY, MAX_HOTEL_ROOM_CAPACITY)}
                      onChildCapacityChange={childCapacity => setRoomInput(current => ({ ...current, childCapacity }))}
                      onChildFeePolicyChange={childFeePolicy => setRoomInput(current => ({ ...current, childFeePolicy }))}
                      guestCapacity={
                        <div className="grid gap-2 sm:grid-cols-2">
                          {([["capacity", "أقصى عدد ضيوف للغرفة"], ["adultCapacity", "أقصى عدد بالغين"]] as const)
                            .map(([key, label]) => <label key={key} className="grid gap-1 text-sm font-medium text-slate-700">
                              {label}
                              <HotelCapacityInput min={1} max={key === "capacity" ? MAX_HOTEL_ROOM_CAPACITY : roomInput.capacity ?? MAX_HOTEL_ROOM_CAPACITY} value={roomInput[key] ?? ""}
                                onChange={value => setRoomInput({ ...roomInput, [key]: value === "" ? undefined : Number(value) })}
                                className="min-w-0 rounded-xl border border-slate-300 px-3 py-2.5" />
                            </label>)}
                        </div>
                      }
                    />
                    <DualPriceInputs label="سعر الغرفة / ليلة" usd={roomInput.price} egp={roomInput.priceEgp} onChange={(price, priceEgp) => setRoomInput({ ...roomInput, price, priceEgp })} />
                    <HotelOptionPhotoFields key={`room-photos-${editingRoomIndex ?? "new"}`} label="صور الغرفة" photos={roomInput.photos ?? []} disabled={isSaving}
                      onChange={photos => setRoomInput(current => ({ ...current, photos }))} onPreview={url => optionPreviewUrls.current.add(url)} />
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={addRoom} className="flex-1 md:flex-none px-4 py-2.5 bg-[#111] text-white rounded-xl text-sm font-medium hover:bg-[#333] transition-colors">
                      {editingRoomIndex !== null ? "حفظ التعديل" : "+ إضافة غرفة"}
                    </button>
                    {editingRoomIndex !== null && (
                      <button type="button" onClick={cancelEditRoom} className="px-4 py-2.5 border border-[#E5E7EB] rounded-xl text-sm text-[#6B7280] hover:bg-[#F3F4F6] transition-colors">
                        إلغاء
                      </button>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  {form.rooms.map((room, index) => (
                    <div key={`${room.nameAr}-${index}`} className={`rounded-xl px-4 py-3 text-sm transition-colors ${editingRoomIndex === index ? "bg-[#EFF6FF] border border-[#BFDBFE]" : "bg-[#F9FAFB]"}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-[#111]">{room.nameAr} <span className="text-[#9CA3AF]" dir="ltr">/ {room.nameEn || "—"}</span></p>
                        </div>
                        <div className="flex items-center gap-2 mr-3">
                          <span className="font-semibold text-[#111] text-xs">{formatPrice(room.price, "ar")}<span className="block text-xs text-[#64748b]">{formatPrice(room.priceEgp ?? Number.NaN, "ar", "EGP")}</span></span>
                          <button type="button" onClick={() => startEditRoom(index)} className="p-1 rounded-md text-[#6B7280] hover:bg-white hover:text-[#2563EB] transition-colors" title="تعديل">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" /></svg>
                          </button>
                          <button type="button" onClick={() => removeRoom(index)} className="p-1 rounded-md text-[#9CA3AF] hover:bg-white hover:text-[#EF4444] transition-colors" title="حذف">×</button>
                        </div>
                      </div>
                      {room.descriptionAr && (
                        <p className="text-xs text-[#6B7280] mt-1">{room.descriptionAr}</p>
                      )}
                      {room.adultCapacity !== undefined && <p className="mt-1 text-xs text-slate-600">البالغون: {room.adultCapacity} · الأطفال: {room.childCapacity}</p>}
                      {room.descriptionEn && (
                        <p className="text-xs text-[#9CA3AF] mt-0.5" dir="ltr">{room.descriptionEn}</p>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <p className="text-[10px] font-semibold text-[#9CA3AF] uppercase tracking-wider mb-3">إضافات الغرف</p>
                <div className="space-y-2 mb-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input value={roomAddOnInput.nameAr} onChange={(e) => setRoomAddOnInput({ ...roomAddOnInput, nameAr: e.target.value })} placeholder="اسم الإضافة بالعربي" className="border border-[#E5E7EB] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                    <input value={roomAddOnInput.nameEn} onChange={(e) => setRoomAddOnInput({ ...roomAddOnInput, nameEn: e.target.value })} placeholder="Add-on name in English" dir="ltr" className="border border-[#E5E7EB] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input value={roomAddOnInput.descriptionAr} onChange={(e) => setRoomAddOnInput({ ...roomAddOnInput, descriptionAr: e.target.value })} placeholder="وصف الإضافة بالعربي" className="border border-[#E5E7EB] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                    <input value={roomAddOnInput.descriptionEn} onChange={(e) => setRoomAddOnInput({ ...roomAddOnInput, descriptionEn: e.target.value })} placeholder="Add-on description in English" dir="ltr" className="border border-[#E5E7EB] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#111] transition-colors" />
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <DualPriceInputs label="سعر إضافة الغرفة / ليلة" usd={roomAddOnInput.price} egp={roomAddOnInput.priceEgp} onChange={(price, priceEgp) => setRoomAddOnInput({ ...roomAddOnInput, price, priceEgp })} />
                    <HotelOptionPhotoFields key={`upgrade-photos-${editingRoomAddOnIndex ?? "new"}`} label="صور الترقية" photos={roomAddOnInput.photos ?? []} disabled={isSaving}
                      onChange={photos => setRoomAddOnInput(current => ({ ...current, photos }))} onPreview={url => optionPreviewUrls.current.add(url)} />
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={addRoomAddOn} className="flex-1 md:flex-none px-4 py-2.5 bg-[#111] text-white rounded-xl text-sm font-medium hover:bg-[#333] transition-colors">
                      {editingRoomAddOnIndex !== null ? "حفظ التعديل" : "+ إضافة إضافة غرفة"}
                    </button>
                    {editingRoomAddOnIndex !== null && (
                      <button type="button" onClick={cancelEditRoomAddOn} className="px-4 py-2.5 border border-[#E5E7EB] rounded-xl text-sm text-[#6B7280] hover:bg-[#F3F4F6] transition-colors">
                        إلغاء
                      </button>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  {form.roomAddOns.map((addOn, index) => (
                    <div key={`${addOn.nameAr}-${index}`} className={`rounded-xl px-4 py-3 text-sm transition-colors ${editingRoomAddOnIndex === index ? "bg-[#EFF6FF] border border-[#BFDBFE]" : "bg-[#F9FAFB]"}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-[#111]">{addOn.nameAr} <span className="text-[#9CA3AF]" dir="ltr">/ {addOn.nameEn || "—"}</span></p>
                        </div>
                        <div className="flex items-center gap-2 mr-3">
                          <span className="font-semibold text-[#111] text-xs">{formatPrice(addOn.price, "ar")}<span className="block text-xs text-[#64748b]">{formatPrice(addOn.priceEgp ?? Number.NaN, "ar", "EGP")}</span></span>
                          <button type="button" onClick={() => startEditRoomAddOn(index)} className="p-1 rounded-md text-[#6B7280] hover:bg-white hover:text-[#2563EB] transition-colors" title="تعديل">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" /></svg>
                          </button>
                          <button type="button" onClick={() => removeRoomAddOn(index)} className="p-1 rounded-md text-[#9CA3AF] hover:bg-white hover:text-[#EF4444] transition-colors" title="حذف">×</button>
                        </div>
                      </div>
                      {addOn.descriptionAr && (
                        <p className="text-xs text-[#6B7280] mt-1">{addOn.descriptionAr}</p>
                      )}
                      {addOn.descriptionEn && (
                        <p className="text-xs text-[#9CA3AF] mt-0.5" dir="ltr">{addOn.descriptionEn}</p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <div className="flex gap-3 mt-6 pt-4 border-t border-[#F3F4F6]">
              <button
                onClick={handleSave}
                disabled={isSaving || modalNeedsReload}
                className="flex flex-1 items-center justify-center gap-2 bg-[#111] py-2.5 rounded-xl text-sm font-medium text-white transition-colors hover:bg-[#333] disabled:cursor-not-allowed disabled:bg-[#6B7280] disabled:hover:bg-[#6B7280]"
              >
                {isSaving ? (
                  <>
                    <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <span>{editing ? "جارٍ حفظ التعديلات..." : "جارٍ إضافة الفندق..."}</span>
                  </>
                ) : (
                  <span>{editing ? "حفظ التعديلات" : "إضافة الفندق"}</span>
                )}
              </button>
              <button onClick={() => setShowModal(false)} className="px-5 py-2.5 border border-[#E5E7EB] rounded-xl text-sm text-[#6B7280] hover:bg-[#F3F4F6] transition-colors">إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {deleteId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDeleteId(null)} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center">
            <div className="w-14 h-14 bg-[#FEF2F2] rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 text-[#EF4444]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" /></svg>
            </div>
            <h3 className="text-lg font-bold text-[#111] mb-2">حذف الفندق؟</h3>
            <p className="text-sm text-[#6B7280] mb-6">سيتم حذف هذا الفندق نهائياً.</p>
            <div className="flex gap-3">
              <button onClick={handleDelete} className="flex-1 bg-[#EF4444] text-white py-2.5 rounded-xl text-sm font-medium hover:bg-[#DC2626] transition-colors">نعم، احذف</button>
              <button onClick={() => setDeleteId(null)} className="flex-1 border border-[#E5E7EB] py-2.5 rounded-xl text-sm text-[#6B7280] hover:bg-[#F3F4F6] transition-colors">إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
