"use client";

import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Utensils } from "lucide-react";
import HotelDetailSkeleton from "@/components/detail-skeletons/HotelDetailSkeleton";
import FlexibleImage from "@/components/FlexibleImage";
import LocalizedDatePicker from "@/components/LocalizedDatePicker";
import ScrollReveal from "@/components/ScrollReveal";
import { useCart } from "@/lib/cart-context";
import {
    getCartHotelAddOnCount,
    getCartHotelAddOnsCost,
    getCartHotelRoomCount,
    getCartHotelSelectedRooms,
    limitHotelAddOnCounts,
    type CartHotelRoomSelection,
} from "@/lib/cart-hotel";
import {
    isHotelClientCacheFresh,
    readHotelDetailCache,
    writeHotelDetailCache,
} from "@/lib/hotel-client-cache";
import { pricePair, samePricePair, type PricePair } from "@/lib/visitor-pricing";
import { useVisitorPricing } from "@/lib/visitor-pricing-context";
import { useI18n } from "@/lib/i18n/dictionary-context";
import { getGuestHotelMealPlanLabel, getHotelBySlug, type HotelRecord } from "@/lib/hotel-service";
import { formatHotelRoomCapacity } from "@/lib/hotel-room-capacity";
import HotelRoomCapacityText from "./HotelRoomCapacityText";
import HotelRoomMealPlan from "./HotelRoomMealPlan";
import { Suspense } from "react";
import HotelStayBooking from "./HotelStayBooking";
import HotelOptionDescription from "./HotelOptionDescription";
import HotelOptionPhotos from "./HotelOptionPhotos";
import HotelPhotoViewer from "./HotelPhotoViewer";
import { getAvailabilityDemoHotel, hotelAvailabilityEnabled } from "@/lib/hotel-availability-service";

interface LocalizedHotelRoom {
    photos: HotelRecord["rooms"][number]["photos"];
    id: string;
    name: string;
    nameAr: string;
    nameEn: string;
    prices: PricePair;
    price: number;
    description: string;
    capacityDetails: ReturnType<typeof formatHotelRoomCapacity>;
}

interface LocalizedHotelAddon {
    photos: HotelRecord["addons"][number]["photos"];
    id: string;
    name: string;
    nameAr: string;
    nameEn: string;
    description: string;
    descriptionAr: string;
    descriptionEn: string;
    prices: PricePair;
    price: number;
}

interface LocalizedHotelView {
    id: string;
    slug: string;
    name: string;
    mealPlanLabel: string;
    nameAr: string;
    nameEn: string;
    city: string;
    cityAr: string;
    cityEn: string;
    image: string;
    mainImages: string[];
    stars: number;
    description: string;
    gallery: string[];
    youtubeUrl: string;
    youtubeIsShort: boolean;
    amenities: { label: string }[];
    rooms: LocalizedHotelRoom[];
    addons: LocalizedHotelAddon[];
}

function formatIsoDate(date: Date) {
    return date.toISOString().split("T")[0];
}

function extractYouTubeVideoId(url: string) {
    if (!url) return "";

    const normalizedUrl = url.trim();
    const directIdPattern = /^[A-Za-z0-9_-]{11}$/;
    if (directIdPattern.test(normalizedUrl)) {
        return normalizedUrl;
    }

    try {
        const parsed = new URL(normalizedUrl);
        const hostname = parsed.hostname.replace(/^www\./, "");

        if (hostname === "youtu.be") {
            const id = parsed.pathname.replace(/\//g, "");
            return directIdPattern.test(id) ? id : "";
        }

        if (
            hostname === "youtube.com" ||
            hostname === "m.youtube.com" ||
            hostname === "youtube-nocookie.com"
        ) {
            const pathnameParts = parsed.pathname.split("/").filter(Boolean);

            if (pathnameParts[0] === "watch") {
                const id = parsed.searchParams.get("v") ?? "";
                return directIdPattern.test(id) ? id : "";
            }

            if (pathnameParts[0] === "embed" || pathnameParts[0] === "shorts") {
                const id = pathnameParts[1] ?? "";
                return directIdPattern.test(id) ? id : "";
            }
        }
    } catch {
        return "";
    }

    return "";
}

function isYouTubeShortUrl(url: string) {
    if (!url) return false;

    try {
        const parsed = new URL(url.trim());
        const hostname = parsed.hostname.replace(/^www\./, "");
        if (hostname !== "youtube.com" && hostname !== "m.youtube.com") {
            return false;
        }

        const pathnameParts = parsed.pathname.split("/").filter(Boolean);
        return pathnameParts[0] === "shorts";
    } catch {
        return false;
    }
}

function toEmbedUrl(url: string) {
    if (!url) return "";
    const videoId = extractYouTubeVideoId(url);
    return videoId ? `https://www.youtube-nocookie.com/embed/${videoId}?rel=0` : "";
}

function buildLocalizedHotelView(hotel: HotelRecord, language: "ar" | "en", resolvePrice: (usd: unknown, egp: unknown) => number): LocalizedHotelView {
    const isAr = language === "ar";
    const mainImages = hotel.mainImages.length > 0 ? hotel.mainImages : hotel.mainImage ? [hotel.mainImage] : [];
    const gallery = hotel.gallery.length > 0 ? hotel.gallery : mainImages;

    return {
        id: hotel.id,
        slug: hotel.slugEn || hotel.slug,
        name: isAr ? hotel.nameAr : hotel.nameEn,
        mealPlanLabel: hotel.mealPlan ? getGuestHotelMealPlanLabel(hotel.mealPlan, language) : "",
        nameAr: hotel.nameAr,
        nameEn: hotel.nameEn,
        city: isAr ? hotel.destinationLabelAr : hotel.destinationLabelEn,
        cityAr: hotel.destinationLabelAr,
        cityEn: hotel.destinationLabelEn,
        image: mainImages[0] || hotel.mainImage,
        mainImages,
        stars: hotel.stars,
        description: isAr ? hotel.descriptionAr : hotel.descriptionEn,
        gallery,
        youtubeUrl: toEmbedUrl(hotel.youtubeVideoUrl),
        youtubeIsShort: isYouTubeShortUrl(hotel.youtubeVideoUrl),
        amenities: (isAr ? hotel.facilitiesAr : hotel.facilitiesEn).map((label) => ({ label })),
        rooms: hotel.rooms
            .map((room) => ({
            id: room.id,
            photos: room.photos,
            name: isAr ? room.nameAr : room.nameEn,
            nameAr: room.nameAr,
            nameEn: room.nameEn,
            prices: pricePair(room.price, room.priceEgp),
            price: resolvePrice(room.price, room.priceEgp),
            description:
                (isAr ? room.descriptionAr : room.descriptionEn) ||
                (isAr ? room.descriptionEn : room.descriptionAr),
            capacityDetails: formatHotelRoomCapacity(room, isAr),
            }))
            .sort((left, right) => (Number.isFinite(left.price) ? left.price : Infinity) - (Number.isFinite(right.price) ? right.price : Infinity) || left.name.localeCompare(right.name)),
        addons: hotel.addons
            .map((addon) => ({
                id: addon.id,
                photos: addon.photos,
                name: isAr ? addon.nameAr : addon.nameEn,
                nameAr: addon.nameAr,
                nameEn: addon.nameEn,
                description: isAr ? addon.descriptionAr : addon.descriptionEn,
                descriptionAr: addon.descriptionAr,
                descriptionEn: addon.descriptionEn,
                prices: pricePair(addon.price, addon.priceEgp),
            price: resolvePrice(addon.price, addon.priceEgp),
            }))
            .sort((left, right) => (Number.isFinite(left.price) ? left.price : Infinity) - (Number.isFinite(right.price) ? right.price : Infinity) || left.name.localeCompare(right.name)),
    };
}

function getDefaultRoomCounts(hotel: LocalizedHotelView | null): Record<string, number> {
    if (!hotel?.rooms.length) {
        return {};
    }

    return { [hotel.rooms[0].id]: 1 };
}

function resolveRoomCountsFromCart(
    hotel: LocalizedHotelView | null,
    cartHotel: ReturnType<typeof useCart>["cart"]["hotel"],
) {
    if (!hotel || !cartHotel) return {};

    const roomCounts: Record<string, number> = {};
    const selectedRooms = getCartHotelSelectedRooms(cartHotel);

    for (const selectedRoom of selectedRooms) {
        const roomNames = [selectedRoom.name, selectedRoom.nameAr, selectedRoom.nameEn].filter(
            (value): value is string => Boolean(value),
        );

        const matchedRoom = hotel.rooms.find((room) =>
            room.id === selectedRoom.id ||
            roomNames.includes(room.name) ||
            roomNames.includes(room.nameAr) ||
            roomNames.includes(room.nameEn),
        );

        if (matchedRoom) {
            roomCounts[matchedRoom.id] = Math.max(1, selectedRoom.count);
        }
    }

    return roomCounts;
}

function buildSelectedRoomsFromCounts(
    hotel: LocalizedHotelView | null,
    roomCounts: Record<string, number>,
): CartHotelRoomSelection[] {
    if (!hotel) {
        return [];
    }

    return hotel.rooms.flatMap((room) => {
        const count = roomCounts[room.id] ?? 0;
        if (count <= 0) {
            return [];
        }

        return [{
            id: room.id,
            name: room.name,
            nameAr: room.nameAr,
            nameEn: room.nameEn,
            prices: room.prices,
            pricePerNight: room.price,
            count,
        }];
    });
}

function areRoomSelectionsEqual(
    currentRooms: CartHotelRoomSelection[],
    cartRooms: CartHotelRoomSelection[],
) {
    if (currentRooms.length !== cartRooms.length) {
        return false;
    }

    const cartRoomCounts = new Map(cartRooms.map((room) => [room.id, room.count]));

    return currentRooms.every((room) => cartRoomCounts.get(room.id) === room.count);
}

function resolveAddOnCountsFromCart(
    hotel: LocalizedHotelView | null,
    cartHotel: ReturnType<typeof useCart>["cart"]["hotel"],
) {
    if (!hotel || !cartHotel?.selectedAddOns?.length) return {};
    const counts: Record<string, number> = {};
    const roomCount = getCartHotelRoomCount(cartHotel);

    for (const cartAddon of cartHotel.selectedAddOns) {
        const addonNames = [cartAddon.name, cartAddon.nameAr, cartAddon.nameEn].filter(
            (value): value is string => Boolean(value),
        );

        const found = hotel.addons.find((addon) =>
            addon.id === cartAddon.id || addonNames.includes(addon.name) ||
            addonNames.includes(addon.nameAr) ||
            addonNames.includes(addon.nameEn),
        );

        if (found) counts[found.id] = getCartHotelAddOnCount(cartAddon, roomCount);
    }

    return limitHotelAddOnCounts(counts, roomCount);
}

function HotelStateCard({
    title,
    description,
    actionLabel,
    onAction,
    actionHref,
}: {
    title: string;
    description: string;
    actionLabel: string;
    onAction?: () => void;
    actionHref?: string;
}) {
    return (
        <main className="min-h-screen bg-[#FAFAFA] px-6 pt-24">
            <div className="mx-auto max-w-2xl rounded-[28px] border border-dashed border-[#CBD5E1] bg-white px-6 py-16 text-center shadow-sm">
                <h1 className="text-3xl font-bold text-[#0f172a]">{title}</h1>
                <p className="mt-3 text-base leading-relaxed text-[#64748b]">{description}</p>
                {actionHref ? (
                    <Link
                        href={actionHref}
                        className="mt-6 inline-flex rounded-full bg-[#0EA5E9] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#0284C7]"
                    >
                        {actionLabel}
                    </Link>
                ) : (
                    <button
                        type="button"
                        onClick={onAction}
                        className="mt-6 inline-flex rounded-full bg-[#0EA5E9] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#0284C7]"
                    >
                        {actionLabel}
                    </button>
                )}
            </div>
        </main>
    );
}

function SectionTitle({
    iconTone,
    title,
}: {
    iconTone: "sky" | "emerald" | "amber";
    title: string;
}) {
    const toneClasses =
        iconTone === "emerald"
            ? "bg-[#10B981]/10 text-[#10B981]"
            : iconTone === "amber"
                ? "bg-[#F59E0B]/10 text-[#F59E0B]"
                : "bg-[#0EA5E9]/10 text-[#0EA5E9]";

    const renderIcon = () => {
        if (iconTone === "emerald") {
            return (
                <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
                </svg>
            );
        }
        
        return (
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
        );
    };

    return (
        <div className="mb-6 flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${toneClasses}`}>
                {renderIcon()}
            </div>
            <h2 className="text-2xl font-bold text-[#0f172a] md:text-3xl">{title}</h2>
        </div>
    );
}

function HotelHero({
    hotel,
    isAr,
    labels,
    onBookNow,
}: {
    hotel: LocalizedHotelView;
    isAr: boolean;
    labels: { stars: string; bookNow: string; viewGallery: string };
    onBookNow: () => void;
}) {
    const images =
        hotel.mainImages.length > 0
            ? hotel.mainImages
            : hotel.gallery.length > 0
                ? hotel.gallery
                : hotel.image
                    ? [hotel.image]
                    : [];
    const [imageIndex, setImageIndex] = useState(0);

    useEffect(() => {
        if (images.length <= 1) return;

        const timer = window.setInterval(() => {
            setImageIndex((current) => (current + 1) % images.length);
        }, 4000);

        return () => window.clearInterval(timer);
    }, [images.length]);

    return (
        <section className="w-full px-3 pt-20 pb-10 md:px-5">
            <div className="mx-auto max-w-[1600px]">
                <div className="relative mb-3 flex h-[58vh] flex-col justify-end overflow-hidden rounded-[2rem] shadow-2xl sm:h-[65vh] md:h-[78vh]">
                    {images.length > 0 ? (
                        images.map((src, index) => (
                            <FlexibleImage
                                key={`${src}-${index}`}
                                src={src}
                                alt={`${hotel.name} in ${hotel.city} - photo ${index + 1}`}
                                fill
                                priority={index === 0}
                                quality={100}
                                sizes="(max-width: 1600px) 100vw, 1600px"
                                className={`object-cover transition-opacity duration-700 ${
                                    index === imageIndex ? "opacity-100" : "opacity-0"
                                }`}
                            />
                        ))
                    ) : (
                        <div className="absolute inset-0 bg-[#E5E7EB]" />
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10" />

                    <div className="relative z-10 w-full max-w-[900px] px-5 pt-32 pb-8 md:px-14 md:pt-48 md:pb-12">
                        <ScrollReveal delay={100}>
                            {hotel.mealPlanLabel && (
                                <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 ring-1 ring-sky-100">
                                    <Utensils size={12} aria-hidden />
                                    {hotel.mealPlanLabel}
                                </span>
                            )}
                            <h1 className="mb-2 max-w-3xl text-xl font-bold leading-tight text-white sm:text-3xl md:mb-4 md:text-5xl lg:text-6xl">
                                {hotel.name}
                            </h1>
                        </ScrollReveal>

                        <ScrollReveal delay={200}>
                            <div className="mb-5 flex items-center gap-1 sm:mb-8">
                                {Array.from({ length: 5 }).map((_, index) => (
                                    <svg key={index} className={`h-5 w-5 ${index < hotel.stars ? "text-amber-400" : "text-white/20"}`} fill="currentColor" viewBox="0 0 20 20">
                                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                                    </svg>
                                ))}
                                <span className={`text-sm text-white/70 ${isAr ? "mr-2" : "ml-2"}`}>
                                    {hotel.stars} {labels.stars}
                                </span>
                            </div>
                        </ScrollReveal>

                        <ScrollReveal delay={300}>
                            <div className="flex flex-wrap gap-3">
                                <button
                                    type="button"
                                    onClick={onBookNow}
                                    className="group inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/20 bg-gradient-to-l from-[#0369A1] via-[#0284C7] to-[#0EA5E9] ps-5 pe-2 py-2 text-sm font-semibold text-white shadow-[0_0_20px_rgba(14,165,233,0.5)] transition-all duration-300 hover:scale-105 hover:brightness-110 hover:shadow-[0_0_24px_rgba(14,165,233,0.55)] sm:gap-2.5 sm:ps-7 sm:pe-2.5 sm:py-2.5 sm:text-base"
                                >
                                    {labels.bookNow}
                                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#0284C7] shadow-md sm:h-9 sm:w-9">
                                        <svg className={`h-3.5 w-3.5 ${isAr ? "scale-x-[-1]" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M7 17L17 7M17 7H7M17 7v10" />
                                        </svg>
                                    </span>
                                </button>

                                <a
                                    href="#gallery"
                                    className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-all duration-300 hover:scale-105 hover:border-white/50 hover:bg-white/20 sm:px-5 sm:py-2.5 sm:text-sm"
                                >
                                    <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                    </svg>
                                    {labels.viewGallery}
                                </a>
                            </div>
                        </ScrollReveal>
                    </div>
                </div>

                {images.length > 1 ? (
                    <div className="flex gap-2 overflow-x-auto px-2 py-2" style={{ scrollbarWidth: "none" }}>
                        {images.map((src, index) => (
                            <button
                                key={`${src}-${index}`}
                                type="button"
                                onClick={() => setImageIndex(index)}
                                className={`relative h-[60px] w-[90px] shrink-0 overflow-hidden rounded-xl transition-all duration-300 ${
                                    index === imageIndex
                                        ? "scale-[1.04] opacity-100 ring-2 ring-[#0EA5E9] ring-offset-2"
                                        : "opacity-60 hover:opacity-90"
                                }`}
                            >
                                <Image
                                    src={src}
                                    alt={`${hotel.name} in ${hotel.city} - photo ${index + 1}`}
                                    fill
                                    sizes="90px"
                                    className="object-cover"
                                />
                            </button>
                        ))}
                    </div>
                ) : null}
            </div>
        </section>
    );
}

function HotelGallery({
    hotel,
    isAr,
    labels,
}: {
    hotel: LocalizedHotelView;
    isAr: boolean;
    labels: {
        hotelGallery: string;
        hotelVideo: string;
        image: string;
        openPhoto: string;
        previousPhoto: string;
        nextPhoto: string;
        closePhotos: string;
    };
}) {
    const galleryImages = [...new Set([...hotel.mainImages, ...hotel.gallery])];
    const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
    const selectedPhotoIndex = selectedPhoto === null ? -1 : galleryImages.indexOf(selectedPhoto);
    const hasGalleryContent = Boolean(hotel.youtubeUrl) || galleryImages.length > 0;

    return (
        <section id="gallery" className="border-t border-[#e2e8f0] py-10 md:py-14">
            <ScrollReveal>
                <SectionTitle iconTone="amber" title={labels.hotelGallery} />
            </ScrollReveal>

            {hasGalleryContent ? (
                <div className="grid gap-4 md:auto-rows-[280px] md:grid-cols-2 xl:grid-cols-3">
                    {hotel.youtubeUrl ? (
                        <ScrollReveal delay={0} className="md:row-span-2">
                            <div className={`h-full overflow-hidden rounded-[24px] border border-[#E2E8F0] shadow-sm ${
                                hotel.youtubeIsShort ? "bg-black" : "bg-white"
                            }`}>
                                {hotel.youtubeIsShort ? (
                                    <div className="flex min-h-[520px] items-center justify-center p-4 md:h-full md:min-h-0 md:p-0">
                                        <div className="relative aspect-[9/16] w-full max-w-[360px] overflow-hidden rounded-[20px] md:h-full md:w-auto md:max-w-full md:rounded-none">
                                            <iframe
                                                src={hotel.youtubeUrl}
                                                title={labels.hotelVideo}
                                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                                allowFullScreen
                                                referrerPolicy="strict-origin-when-cross-origin"
                                                loading="lazy"
                                                className="absolute inset-0 h-full w-full"
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="relative aspect-[4/3] min-h-[260px] md:h-full md:min-h-0 md:aspect-auto">
                                        <iframe
                                            src={hotel.youtubeUrl}
                                            title={labels.hotelVideo}
                                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                            allowFullScreen
                                            referrerPolicy="strict-origin-when-cross-origin"
                                            loading="lazy"
                                            className="absolute inset-0 h-full w-full"
                                        />
                                    </div>
                                )}
                            </div>
                        </ScrollReveal>
                    ) : null}

                    {galleryImages.map((image, index) => (
                        <ScrollReveal key={`${image}-${index}`} delay={index * 40} className="h-full">
                            <button
                                type="button"
                                aria-label={`${labels.openPhoto} ${index + 1}`}
                                aria-haspopup="dialog"
                                onClick={() => setSelectedPhoto(image)}
                                className="group relative block aspect-[4/3] min-h-[260px] w-full cursor-zoom-in overflow-hidden rounded-[24px] border border-[#E2E8F0] bg-white shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 md:h-full md:min-h-0 md:aspect-auto"
                            >
                                <FlexibleImage
                                    src={image}
                                    alt=""
                                    fill
                                    sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
                                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                                />
                            </button>
                        </ScrollReveal>
                    ))}
                </div>
            ) : (
                <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-10 text-center text-sm text-[#64748b]">
                    {labels.image}
                </div>
            )}

            {selectedPhotoIndex >= 0 && (
                <HotelPhotoViewer
                    photos={galleryImages}
                    index={selectedPhotoIndex}
                    hotelName={hotel.name}
                    isAr={isAr}
                    labels={labels}
                    onSelect={setSelectedPhoto}
                    onClose={() => setSelectedPhoto(null)}
                />
            )}
        </section>
    );
}

export default function HotelDetailClient() {
    const params = useParams();
    const slug = params?.slug as string;
    const { lang } = useI18n();
    const isAr = lang === "ar";
    const { cart, openCart, setHotel, setNights } = useCart();
    const { formatPrice, formatPriceWithSign, resolvePrice, currency } = useVisitorPricing();
    const [hotelData, setHotelData] = useState<HotelRecord | null>(() => readHotelDetailCache(slug)?.hotel ?? null);
    const [isLoading, setIsLoading] = useState(() => readHotelDetailCache(slug) === null);
    const [error, setError] = useState<string | null>(null);

    const labels = {
        loading: isAr ? "جاري تحميل الفندق..." : "Loading hotel...",
        retry: isAr ? "إعادة المحاولة" : "Retry",
        notFound: isAr ? "الفندق غير موجود" : "Hotel not found",
        notFoundDesc: isAr ? "لم نتمكن من العثور على هذا الفندق في البيانات القادمة من الـ API." : "We could not find this hotel in the live API data.",
        backToHotels: isAr ? "العودة للفنادق" : "Back to hotels",
        stars: isAr ? "نجوم" : "stars",
        bookNow: isAr ? "احجز الآن" : "Book now",
        viewGallery: isAr ? "شاهد الصور" : "View gallery",
        aboutHotel: isAr ? "نبذة عن الفندق" : "About the hotel",
        amenities: isAr ? "المرافق والخدمات" : "Amenities and services",
        chooseRoom: isAr ? "اختر غرفتك واحجز" : "Choose your room and book",
        chooseRoomSub: isAr ? "حدد نوع الغرفة وعدد الغرف وتواريخ الإقامة" : "Select the room type, room count, and your stay dates.",
        roomType: isAr ? "نوع الغرفة" : "Room type",
        roomCount: isAr ? "عدد الغرف" : "Rooms",
        addOns: isAr ? "ترقيات الغرف" : "Room upgrades",
        optional: isAr ? "(اختياري)" : "(Optional)",
        stayDates: isAr ? "تواريخ الإقامة" : "Stay dates",
        checkIn: isAr ? "تاريخ الوصول" : "Check-in date",
        checkOut: isAr ? "تاريخ المغادرة" : "Check-out date",
        night: isAr ? "ليلة" : "night",
        nights: isAr ? "ليالٍ" : "nights",
        estimatedTotalFor: isAr ? "الإجمالي التقديري لـ" : "Estimated total for",
        updateBooking: isAr ? "تعديل الحجز" : "Update booking",
        addedToPlan: isAr ? "تمت الإضافة لبرنامجك" : "Added to your plan",
        addToPlan: isAr ? "أضف لبرنامجك" : "Add to your plan",
        hotelGallery: isAr ? "صور الفندق" : "Hotel gallery",
        hotelVideo: isAr ? "فيديو الفندق" : "Hotel video",
        image: isAr ? "صورة" : "Image",
        openPhoto: isAr ? "تكبير الصورة" : "Enlarge photo",
        previousPhoto: isAr ? "الصورة السابقة" : "Previous photo",
        nextPhoto: isAr ? "الصورة التالية" : "Next photo",
        closePhotos: isAr ? "إغلاق عرض الصور" : "Close photo viewer",
        noRooms: isAr ? "لا توجد غرف متاحة لهذا الفندق حاليًا." : "No rooms are available for this hotel right now.",
        noAddOns: isAr ? "لا توجد ترقيات غرف متاحة حاليًا." : "No room upgrades are available right now.",
    };

    const loadHotel = useCallback(async ({
        signal,
        showLoading = true,
    }: {
        signal?: AbortSignal;
        showLoading?: boolean;
    } = {}) => {
        try {
            if (showLoading) {
                setIsLoading(true);
            }
            setError(null);
            const hotel = await getAvailabilityDemoHotel(slug) ?? await getHotelBySlug(slug, signal);
            if (signal?.aborted) return;
            writeHotelDetailCache(hotel);
            setHotelData(hotel);
        } catch (loadError) {
            if (signal?.aborted) return;
            if (!hotelData) {
                setError(loadError instanceof Error ? loadError.message : labels.loading);
            }
        } finally {
            if (!signal?.aborted) {
                setIsLoading(false);
            }
        }
    }, [hotelData, labels.loading, slug]);

    useEffect(() => {
        const controller = new AbortController();
        const cachedHotel = readHotelDetailCache(slug);

        if (cachedHotel) {
            setHotelData(cachedHotel.hotel);
            setIsLoading(false);

            if (!isHotelClientCacheFresh(cachedHotel.updatedAt)) {
                void loadHotel({ signal: controller.signal, showLoading: false });
            }
        } else {
            void loadHotel({ signal: controller.signal });
        }

        return () => controller.abort();
    }, [loadHotel, slug]);

    const hotel = useMemo(
        () => (hotelData ? buildLocalizedHotelView(hotelData, lang, resolvePrice) : null),
        [hotelData, lang, resolvePrice],
    );
    const viewedHotelIdRef = useRef<string | null>(null);

    useEffect(() => {
        if (!hotel || viewedHotelIdRef.current === hotel.id) {
            return;
        }

        viewedHotelIdRef.current = hotel.id;
        window.tatheer?.("view_content", {
            content_type: "hotel",
            content_id: hotel.id,
        });
    }, [hotel]);

    const isInCart = cart.hotel?.id === hotel?.id;
    const cartAddOnCounts = useMemo(
        () => resolveAddOnCountsFromCart(hotel, cart.hotel),
        [hotel, cart.hotel],
    );

    const today = formatIsoDate(new Date());
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = formatIsoDate(tomorrowDate);

    const [selection, setSelection] = useState<{
        roomCounts: Record<string, number>;
        addOnCounts: Record<string, number>;
    }>({ roomCounts: {}, addOnCounts: {} });
    const { roomCounts, addOnCounts } = selection;
    const setRoomCounts = (update: (current: Record<string, number>) => Record<string, number>) => {
        setSelection((current) => {
            const nextRoomCounts = update(current.roomCounts);
            const count = Object.values(nextRoomCounts).reduce((sum, value) => sum + value, 0);
            return { roomCounts: nextRoomCounts, addOnCounts: limitHotelAddOnCounts(current.addOnCounts, count) };
        });
    };
    const changeAddOnCount = (id: string, delta: number) => {
        setSelection((current) => {
            const roomCount = Object.values(current.roomCounts).reduce((sum, count) => sum + count, 0);
            const allocated = Object.values(current.addOnCounts).reduce((sum, count) => sum + count, 0);
            if (delta > 0 && allocated >= roomCount) return current;
            const next = { ...current.addOnCounts };
            const count = Math.max(0, (next[id] ?? 0) + delta);
            if (count === 0) delete next[id];
            else next[id] = count;
            return { ...current, addOnCounts: next };
        });
    };
    const [checkIn, setCheckIn] = useState(today);
    const [checkOut, setCheckOut] = useState(tomorrow);

    const selectionSnapshot = useRef({ hotel, cartHotel: cart.hotel });
    selectionSnapshot.current = { hotel, cartHotel: cart.hotel };
    useEffect(() => {
        const { hotel, cartHotel } = selectionSnapshot.current;
        if (!hotel) return;

        if (isInCart && cartHotel) {
            const nextRoomCounts = resolveRoomCountsFromCart(hotel, cartHotel);
            const restoredRooms = Object.keys(nextRoomCounts).length > 0
                    ? nextRoomCounts
                    : getDefaultRoomCounts(hotel);
            const restoredRoomCount = Object.values(restoredRooms).reduce((sum, count) => sum + count, 0);
            setSelection({
                roomCounts: restoredRooms,
                addOnCounts: limitHotelAddOnCounts(cartAddOnCounts, restoredRoomCount),
            });
            if (cartHotel.checkIn) {
                setCheckIn(cartHotel.checkIn);
            }
            if (cartHotel.checkOut) {
                setCheckOut(cartHotel.checkOut);
            }
            return;
        }

        setSelection({ roomCounts: getDefaultRoomCounts(hotel), addOnCounts: {} });
    }, [hotel?.id, isInCart, cart.hotel?.slug, cart.hotel?.checkIn, cart.hotel?.checkOut, cartAddOnCounts]);

    useEffect(() => {
        if (checkOut <= checkIn) {
            const nextDate = new Date(checkIn);
            nextDate.setDate(nextDate.getDate() + 1);
            setCheckOut(formatIsoDate(nextDate));
        }
    }, [checkIn, checkOut]);

    const nights = Math.max(
        1,
        Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86400000),
    );
    const minimumCheckOut = formatIsoDate(new Date(new Date(checkIn).getTime() + 86400000));

    const selectedRooms = useMemo(
        () => buildSelectedRoomsFromCounts(hotel, roomCounts),
        [hotel, roomCounts],
    );
    const cartSelectedRooms = useMemo(
        () => buildSelectedRoomsFromCounts(hotel, resolveRoomCountsFromCart(hotel, cart.hotel)),
        [hotel, cart.hotel],
    );
    const selectedRoomCount = selectedRooms.reduce((sum, room) => sum + room.count, 0);
    const selectedRoomBaseCost = selectedRooms.reduce(
        (sum, room) => sum + (room.pricePerNight > 0 ? room.pricePerNight * room.count * nights : Number.NaN),
        0,
    );
    const selectedAddOns = (hotel?.addons ?? []).flatMap((addon) => {
        const count = addOnCounts[addon.id] ?? 0;
        return count > 0 ? [{
            id: addon.id,
            name: addon.name,
            nameAr: addon.nameAr,
            nameEn: addon.nameEn,
            prices: addon.prices,
            price: addon.price,
            count,
        }] : [];
    });
    const allocatedRoomCount = selectedAddOns.reduce((sum, addon) => sum + addon.count, 0);

    const totalPrice = selectedRoomBaseCost + getCartHotelAddOnsCost({ selectedRooms, selectedAddOns }, nights);

    const hasChanges = Boolean(
        isInCart && hotel && (
            !areRoomSelectionsEqual(selectedRooms, cartSelectedRooms) ||
            selectedRooms.some(room => !samePricePair(room.prices, cart.hotel?.selectedRooms?.find(saved => saved.id === room.id)?.prices)) ||
            selectedAddOns.some((addOn) => !samePricePair(
                addOn.prices,
                cart.hotel?.selectedAddOns?.find((saved) => saved.id === addOn.id)?.prices,
            )) ||
            nights !== cart.nights ||
            checkIn !== (cart.hotel?.checkIn ?? "") ||
            checkOut !== (cart.hotel?.checkOut ?? "") ||
            Object.keys(addOnCounts).length !== Object.keys(cartAddOnCounts).length ||
            Object.entries(addOnCounts).some(([id, count]) => cartAddOnCounts[id] !== count)
        ),
    );

    const scrollToBooking = () => {
        document.getElementById("booking")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    if (isLoading) {
        return <HotelDetailSkeleton />;
    }

    if (error) {
        return (
            <HotelStateCard
                title={isAr ? "تعذر تحميل الفندق" : "Unable to load hotel"}
                description={error}
                actionLabel={labels.retry}
                onAction={() => {
                    void loadHotel();
                }}
            />
        );
    }

    if (!hotel) {
        return (
            <HotelStateCard
                title={labels.notFound}
                description={labels.notFoundDesc}
                actionLabel={labels.backToHotels}
                actionHref={`/${lang}/hotels`}
            />
        );
    }

    return (
        <main className="bg-[#FAFAFA]">
            <HotelHero
                hotel={hotel}
                isAr={isAr}
                labels={{ stars: labels.stars, bookNow: labels.bookNow, viewGallery: labels.viewGallery }}
                onBookNow={scrollToBooking}
            />

            <div className="mx-auto max-w-[1100px] px-4 md:px-8 lg:px-12">
                <div className="border-b border-[#e2e8f0] py-10 md:py-14">
                    <section className="mb-10">
                        <ScrollReveal>
                            <SectionTitle iconTone="sky" title={labels.aboutHotel} />
                        </ScrollReveal>
                        <ScrollReveal delay={100}>
                            <p className="max-w-3xl whitespace-pre-line text-base leading-[2] text-[#444] md:text-lg">
                                {hotel.description}
                            </p>
                        </ScrollReveal>
                    </section>

                    <section>
                        <ScrollReveal>
                            <SectionTitle iconTone="emerald" title={labels.amenities} />
                        </ScrollReveal>
                        <div className="grid grid-cols-2 gap-y-1 gap-x-3 md:grid-cols-3">
                            {hotel.amenities.map((item, index) => (
                                <ScrollReveal key={`${item.label}-${index}`} delay={index * 40}>
                                    <div className="flex items-center gap-2.5 px-1 py-1.5">
                                        <svg className="h-5 w-5 shrink-0 text-[#10B981]" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                        </svg>
                                        <span className="text-sm font-medium leading-snug text-[#374151]">{item.label}</span>
                                    </div>
                                </ScrollReveal>
                            ))}
                        </div>
                    </section>
                </div>

                <div id="booking" className="scroll-mt-24 py-10 md:py-14" dir={isAr ? "rtl" : "ltr"}>
                    {hotelAvailabilityEnabled && hotelData ? <Suspense fallback={null}><HotelStayBooking hotel={hotelData} /></Suspense> : (
                    <div className="overflow-visible rounded-3xl border border-[#e2e8f0] bg-white shadow-sm">
                        <div className="flex items-center gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-6 py-5 md:px-8">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0EA5E9]/10 text-[#0EA5E9]">
                                <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                </svg>
                            </div>
                            <div>
                                <h2 className="text-lg font-bold text-[#0f172a]">{labels.chooseRoom}</h2>
                                <p className="mt-0.5 text-xs text-[#64748b]">{labels.chooseRoomSub}</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-8 border-b border-[#e2e8f0] px-6 py-7 lg:grid-cols-2 md:px-8">
                            <div>
                                <div className="mb-4 flex items-center gap-2">
                                    <h3 className="font-bold text-[#0f172a]">{labels.roomType}</h3>
                                </div>

                                {hotel.rooms.length > 0 ? (
                                    <div className="flex flex-col gap-3">
                                        {hotel.rooms.map((hotelRoom) => {
                                            const roomCount = roomCounts[hotelRoom.id] ?? 0;
                                            const isSelected = roomCount > 0;
                                            return (
                                                <div
                                                    key={hotelRoom.id}
                                                    role="group"
                                                    aria-label={hotelRoom.name}
                                                    className={`relative rounded-2xl border-2 p-5 transition-all ${
                                                        isSelected
                                                            ? "border-[#0EA5E9] bg-[#0EA5E9]/5"
                                                            : "border-[#e2e8f0] bg-[#f8fafc] hover:border-[#0EA5E9]/40"
                                                    }`}
                                                >
                                                    <button
                                                        type="button"
                                                        aria-label={hotelRoom.name}
                                                        aria-pressed={isSelected}
                                                        onClick={() => {
                                                            setRoomCounts((current) => {
                                                                if (current[hotelRoom.id]) {
                                                                    const next = { ...current };
                                                                    delete next[hotelRoom.id];
                                                                    return next;
                                                                }

                                                                return { ...current, [hotelRoom.id]: 1 };
                                                            });
                                                        }}
                                                        className="absolute inset-0 z-10 cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0EA5E9]"
                                                    />
                                                    <div className="flex items-start justify-between gap-3">
                                                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                                            <div className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                                                                isSelected ? "border-[#0EA5E9] bg-[#0EA5E9]" : "border-[#cbd5e1] bg-white"
                                                            }`}>
                                                                {isSelected ? (
                                                                    <svg className="h-3 w-3 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                                                    </svg>
                                                                ) : (
                                                                    <div className="h-2 w-2 rounded-full bg-[#cbd5e1]" />
                                                                )}
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="text-sm font-bold leading-tight text-[#0f172a]">{hotelRoom.name}</p>
                                                                {hotelRoom.description && <HotelOptionDescription description={hotelRoom.description} ar={isAr} />}
                                                                <HotelRoomCapacityText details={hotelRoom.capacityDetails} />
                                                            </div>
                                                        </div>
                                                        <span className={`shrink-0 font-semibold ${isSelected ? "text-[#0EA5E9]" : "text-[#0f172a]"}`}>
                                                            {formatPrice(hotelRoom.price > 0 ? hotelRoom.price : Number.NaN, lang)}
                                                        </span>
                                                    </div>

                                                    <HotelRoomMealPlan mealPlan={hotelData?.mealPlan ?? null} lang={lang} roomName={hotelRoom.name} photos={hotelRoom.photos} />
                                                    <div
                                                        className={`relative z-20 mt-3 flex items-center justify-between border-t pt-3 ${
                                                            isSelected ? "border-[#0EA5E9]/20" : "border-[#e2e8f0]"
                                                        }`}
                                                    >
                                                        <span className="text-xs font-medium text-[#64748b]">{labels.roomCount}</span>
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setRoomCounts((current) => {
                                                                        const nextCount = Math.max(0, (current[hotelRoom.id] ?? 0) - 1);
                                                                        const next = { ...current };

                                                                        if (nextCount === 0) {
                                                                            delete next[hotelRoom.id];
                                                                        } else {
                                                                            next[hotelRoom.id] = nextCount;
                                                                        }

                                                                        return next;
                                                                    });
                                                                }}
                                                                disabled={!isSelected}
                                                                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0EA5E9]/10 text-base font-bold leading-none text-[#0EA5E9] transition hover:bg-[#0EA5E9]/20 disabled:cursor-not-allowed disabled:opacity-40"
                                                            >
                                                                -
                                                            </button>
                                                            <span className="w-5 text-center text-sm font-bold text-[#0f172a]">{roomCount}</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setRoomCounts((current) => ({
                                                                        ...current,
                                                                        [hotelRoom.id]: (current[hotelRoom.id] ?? 0) + 1,
                                                                    }));
                                                                }}
                                                                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0EA5E9]/10 text-base font-bold leading-none text-[#0EA5E9] transition hover:bg-[#0EA5E9]/20"
                                                            >
                                                                +
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-5 py-6 text-sm text-[#64748b]">
                                        {labels.noRooms}
                                    </div>
                                )}
                            </div>

                            <div>
                                <div className="mb-4 flex items-center gap-2">
                                    <h3 className="font-bold text-[#0f172a]">
                                        {labels.addOns} <span className="text-xs font-normal text-[#94a3b8]">{labels.optional}</span>
                                    </h3>
                                </div>

                                {hotel.addons.length > 0 ? (
                                    <div className="flex flex-col gap-3">
                                        <p className="text-xs leading-relaxed text-[#64748b]" aria-live="polite">
                                            {isAr
                                                ? `حدد عدد الغرف لكل ترقية. الغرف المتبقية بدون ترقية: ${selectedRoomCount - allocatedRoomCount}`
                                                : `Choose rooms for each upgrade. Rooms without an upgrade: ${selectedRoomCount - allocatedRoomCount}`}
                                        </p>
                                        {hotel.addons.map((addon) => {
                                            const count = addOnCounts[addon.id] ?? 0;
                                            const isSelected = count > 0;
                                            return (
                                                <div
                                                    key={addon.id}
                                                    role="group"
                                                    aria-label={addon.name}
                                                    className={`relative rounded-2xl border-2 p-4 text-start transition-all ${
                                                        isSelected
                                                            ? "border-[#F59E0B] bg-transparent"
                                                            : "border-[#e2e8f0] bg-transparent hover:border-[#F59E0B]/40"
                                                    }`}
                                                >
                                                    <button
                                                        type="button"
                                                        aria-label={addon.name}
                                                        aria-pressed={isSelected}
                                                        disabled={!isSelected && allocatedRoomCount >= selectedRoomCount}
                                                        onClick={() => changeAddOnCount(addon.id, isSelected ? -count : 1)}
                                                        className="absolute inset-0 z-10 cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] disabled:cursor-not-allowed"
                                                    />
                                                    <div className="flex items-start justify-between gap-3">
                                                        <div className="flex min-w-0 items-start gap-3">
                                                            <div className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                                                                isSelected ? "border-[#F59E0B] bg-[#F59E0B]" : "border-[#cbd5e1] bg-white"
                                                            }`}>
                                                                {isSelected ? (
                                                                    <svg className="h-3.5 w-3.5 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                                                    </svg>
                                                                ) : null}
                                                            </div>
                                                            <div className="min-w-0">
                                                                <span className="block text-sm font-bold text-[#0f172a]">{addon.name}</span>
                                                                {addon.description && <HotelOptionDescription description={addon.description} ar={isAr} />}
                                                                <HotelOptionPhotos photos={addon.photos} name={addon.name} ar={isAr} />
                                                            </div>
                                                        </div>
                                                        <span className={`mt-0.5 shrink-0 font-semibold ${isSelected ? "text-[#F59E0B]" : "text-[#0f172a]"}`}>
                                                            {formatPriceWithSign(addon.price, lang)}
                                                        </span>
                                                    </div>
                                                    <p className="mt-2 text-xs text-[#64748b]">
                                                        {isAr ? "السعر لكل غرفة في الليلة" : "Price per room per night"}
                                                    </p>
                                                    <div className="mt-3 flex items-center justify-between border-t border-[#e2e8f0] pt-3">
                                                        <span className="text-xs font-medium text-[#64748b]">{labels.roomCount}</span>
                                                        <div className="relative z-20 flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                aria-label={isAr ? `تقليل غرف ترقية ${addon.name}` : `Decrease rooms for ${addon.name}`}
                                                                disabled={count === 0}
                                                                onClick={() => changeAddOnCount(addon.id, -1)}
                                                                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F59E0B]/10 font-bold text-[#92400E] transition hover:bg-[#F59E0B]/20 disabled:cursor-not-allowed disabled:opacity-40"
                                                            >−</button>
                                                            <span className="w-5 text-center text-sm font-bold text-[#0f172a]" aria-live="polite">{count}</span>
                                                            <button
                                                                type="button"
                                                                aria-label={isAr ? `زيادة غرف ترقية ${addon.name}` : `Increase rooms for ${addon.name}`}
                                                                disabled={allocatedRoomCount >= selectedRoomCount}
                                                                onClick={() => changeAddOnCount(addon.id, 1)}
                                                                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F59E0B]/10 font-bold text-[#92400E] transition hover:bg-[#F59E0B]/20 disabled:cursor-not-allowed disabled:opacity-40"
                                                            >+</button>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-5 py-6 text-sm text-[#64748b]">
                                        {labels.noAddOns}
                                    </div>
                                )}
                            </div>

                            <div className="lg:col-span-2">
                                <div className="mb-4 flex items-center gap-2">
                                    <h3 className="font-bold text-[#0f172a]">{labels.stayDates}</h3>
                                </div>

                                <div className="grid gap-4 md:grid-cols-2">
                                    <label className="flex flex-col gap-1.5">
                                        <span className="text-xs font-semibold text-[#64748b]">{labels.checkIn}</span>
                                        <LocalizedDatePicker
                                            value={checkIn}
                                            onChange={(value) => setCheckIn(value || today)}
                                            locale={isAr ? "ar" : "en"}
                                            label={labels.checkIn}
                                            placeholder={isAr ? "اختر من التقويم" : "Choose from calendar"}
                                            minDate={today}
                                            allowClear={false}
                                        />
                                    </label>

                                    <label className="flex flex-col gap-1.5">
                                        <span className="text-xs font-semibold text-[#64748b]">{labels.checkOut}</span>
                                        <LocalizedDatePicker
                                            value={checkOut}
                                            onChange={(value) => setCheckOut(value || tomorrow)}
                                            locale={isAr ? "ar" : "en"}
                                            label={labels.checkOut}
                                            placeholder={isAr ? "اختر من التقويم" : "Choose from calendar"}
                                            minDate={minimumCheckOut}
                                            allowClear={false}
                                        />
                                    </label>
                                </div>

                                <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5">
                                    <svg className="h-4 w-4 shrink-0 text-[#F59E0B]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                                    </svg>
                                    <span className="text-sm font-medium text-[#0f172a]">
                                        {nights} {nights === 1 ? labels.night : labels.nights}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-col items-center justify-between gap-4 px-6 py-6 sm:flex-row md:px-8">
                            <div>
                                <p className="mb-1 text-sm text-[#64748b]">
                                    {labels.estimatedTotalFor} {nights} {nights === 1 ? labels.night : labels.nights}
                                </p>
                                <div className="flex flex-wrap items-baseline gap-1.5">
                                    <span className="text-4xl font-bold text-[#0EA5E9]">
                                        {formatPrice(totalPrice, lang)}
                                    </span>
                                </div>
                                {selectedRooms.length > 0 ? (
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {selectedRooms.map((room) => (
                                            <span
                                                key={room.id}
                                                className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#0f172a]"
                                            >
                                                <span>{room.name}</span>
                                                <span className="text-[#0EA5E9]">x{room.count}</span>
                                            </span>
                                        ))}
                                        {selectedAddOns.map((addon) => (
                                            <span key={addon.id} className="inline-flex items-center rounded-full bg-[#FFFBEB] px-3 py-1 text-xs font-semibold text-[#92400E]">
                                                + {addon.name} ×{addon.count}
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="mt-2 text-sm text-[#94a3b8]">
                                        {isAr ? "اختر غرفة واحدة على الأقل" : "Select at least one room"}
                                    </p>
                                )}
                            </div>

                            <button
                                type="button"
                                disabled={selectedRoomCount === 0}
                                onClick={() => {
                                    if (selectedRooms.length === 0) return;

                                    const primaryRoom = selectedRooms[0];

                                    window.tatheer?.("add_to_cart", {
                                        ...(Number.isFinite(totalPrice) ? { value: totalPrice } : {}),
                                        currency: currency ?? undefined,
                                        content_type: "hotel",
                                        content_id: hotel.id,
                                    });

                                    setHotel({
                                        id: hotel.id,
                                        slug: hotel.slug,
                                        name: hotel.name,
                                        nameAr: hotel.nameAr,
                                        nameEn: hotel.nameEn,
                                        city: hotel.city,
                                        cityAr: hotel.cityAr,
                                        cityEn: hotel.cityEn,
                                        image: hotel.image,
                                        prices: primaryRoom.prices,
                                        pricePerNight: primaryRoom.pricePerNight,
                                        stars: hotel.stars,
                                        roomName: primaryRoom.name,
                                        roomNameAr: primaryRoom.nameAr,
                                        roomNameEn: primaryRoom.nameEn,
                                        roomsCount: selectedRoomCount,
                                        checkIn,
                                        checkOut,
                                        selectedRooms,
                                        selectedAddOns,
                                    });
                                    setNights(nights);
                                    openCart();
                                }}
                                className={`inline-flex w-full items-center justify-center gap-3 rounded-2xl px-7 py-3.5 text-base font-bold transition-all duration-300 active:scale-[0.97] sm:w-auto ${
                                    selectedRoomCount === 0
                                        ? "cursor-not-allowed bg-[#E2E8F0] text-[#94A3B8]"
                                        : hasChanges
                                            ? "bg-[#0284C7] text-white hover:bg-[#0369A1]"
                                            : isInCart
                                                ? "border-2 border-[#86efac] bg-[#dcfce7] text-[#15803d] hover:bg-[#bbf7d0]"
                                                : "bg-[#0284C7] text-white hover:bg-[#0369A1]"
                                }`}
                            >
                                {hasChanges ? labels.updateBooking : isInCart ? labels.addedToPlan : labels.addToPlan}
                            </button>
                        </div>
                    </div>
                    )}
                </div>

                <HotelGallery
                    hotel={hotel}
                    isAr={isAr}
                    labels={labels}
                />
            </div>
        </main>
    );
}
