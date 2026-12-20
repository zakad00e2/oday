"use client";

import { useState } from "react";
import { ImageIcon } from "lucide-react";
import FlexibleImage from "@/components/FlexibleImage";
import HotelPhotoViewer from "./HotelPhotoViewer";
import type { HotelOptionPhoto } from "@/lib/hotel-service";

export default function HotelOptionPhotos({ photos, name, ar, thumbnail = false }: {
  photos?: HotelOptionPhoto[];
  name: string;
  ar: boolean;
  thumbnail?: boolean;
}) {
  const [index, setIndex] = useState<number | null>(null);
  const urls = [...new Set(photos?.map(photo => photo.url))];
  if (urls.length === 0) return thumbnail ? <span aria-label={ar ? `لا توجد صورة لـ${name}` : `No photo of ${name}`}
    className="flex h-16 w-20 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-500 sm:h-20 sm:w-24">
    <ImageIcon size={22} aria-hidden="true" />
  </span> : null;

  const viewPhotos = ar ? "عرض الصور" : "View photos";
  const labels = {
    hotelGallery: ar ? `صور ${name}` : `Photos of ${name}`,
    image: ar ? "صورة" : "Photo",
    previousPhoto: ar ? "الصورة السابقة" : "Previous photo",
    nextPhoto: ar ? "الصورة التالية" : "Next photo",
    closePhotos: ar ? "إغلاق الصور" : "Close photos",
  };

  return <>
    <button type="button" aria-haspopup="dialog" aria-label={`${viewPhotos} · ${name}`} onClick={() => setIndex(0)}
      className={thumbnail
        ? "relative z-20 h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-200 focus-visible:outline-2 focus-visible:outline-sky-700 sm:h-20 sm:w-24"
        : "relative z-20 inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-sm text-xs font-semibold whitespace-nowrap text-sky-800 hover:underline focus-visible:outline-2 focus-visible:outline-sky-700"}>
      {thumbnail ? <FlexibleImage src={urls[0]} alt="" fill sizes="96px" className="object-cover" />
        : <><ImageIcon size={15} aria-hidden="true" />{viewPhotos}</>}
    </button>
    {index !== null && <HotelPhotoViewer photos={urls} index={Math.min(index, urls.length - 1)} hotelName={name}
      isAr={ar} labels={labels} isOptionGallery onSelect={photo => setIndex(urls.indexOf(photo))} onClose={() => setIndex(null)} />}
  </>;
}
