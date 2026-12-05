"use client";

import { useState } from "react";
import { ImageIcon } from "lucide-react";
import HotelPhotoViewer from "./HotelPhotoViewer";
import type { HotelOptionPhoto } from "@/lib/hotel-service";

export default function HotelOptionPhotos({ photos, name, description, ar }: {
  photos?: HotelOptionPhoto[];
  name: string;
  description: string;
  ar: boolean;
}) {
  const [index, setIndex] = useState<number | null>(null);
  const urls = [...new Set(photos?.map(photo => photo.url))];
  if (urls.length === 0) return null;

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
      className="relative z-20 mt-1 inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-sm text-xs font-semibold text-sky-800 hover:underline focus-visible:outline-2 focus-visible:outline-sky-700">
      <ImageIcon size={15} aria-hidden="true" />{viewPhotos}
    </button>
    {index !== null && <HotelPhotoViewer photos={urls} index={Math.min(index, urls.length - 1)} hotelName={name}
      isAr={ar} labels={labels} optionDetails={description} onSelect={photo => setIndex(urls.indexOf(photo))} onClose={() => setIndex(null)} />}
  </>;
}
