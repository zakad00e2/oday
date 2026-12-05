"use client";

import { useState } from "react";
import { X } from "lucide-react";
import FileUpload from "@/components/admin/FileUpload";
import FlexibleImage from "@/components/FlexibleImage";
import type { HotelOptionPhotoDraft } from "@/lib/hotel-service";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxPhotos = 10;

export default function HotelOptionPhotoFields({ label, photos, onChange, onPreview, disabled }: {
  label: string;
  photos: HotelOptionPhotoDraft[];
  onChange: (photos: HotelOptionPhotoDraft[]) => void;
  onPreview: (url: string) => void;
  disabled: boolean;
}) {
  const [error, setError] = useState("");

  return <fieldset disabled={disabled} className="min-w-0 rounded-xl border border-slate-200 px-3 pb-3">
    <legend className="px-1 text-xs font-semibold text-slate-700">{label}</legend>
    {photos.length > 0 && <ul className="mt-2 flex flex-wrap gap-2">
      {photos.map((photo, index) => <li key={"id" in photo ? photo.id : photo.url} className="relative size-20 overflow-hidden rounded-lg bg-slate-100">
        <FlexibleImage src={photo.url} alt={`${label} ${index + 1}`} fill sizes="80px" className="object-cover" />
        <button type="button" aria-label={`حذف الصورة ${index + 1}`} onClick={() => {
          onChange(photos.filter((_, i) => i !== index));
          setError("");
        }} className="absolute start-1 top-1 grid size-8 place-items-center rounded-full bg-slate-950/80 text-white focus-visible:outline-2 focus-visible:outline-white">
          <X size={16} aria-hidden="true" />
        </button>
      </li>)}
    </ul>}
    {photos.length < maxPhotos && <FileUpload label={`اختيار ${label}`} multiple compactTrigger onFilesChange={items => {
      const valid = items.filter(({ file }) => allowedTypes.has(file.type) && file.size > 0 && file.size <= 5 * 1024 * 1024);
      const accepted = valid.slice(0, maxPhotos - photos.length);
      for (const item of items) {
        if (accepted.includes(item)) onPreview(item.url);
        else URL.revokeObjectURL(item.url);
      }
      onChange([...photos, ...accepted]);
      setError(valid.length < items.length ? "اختر صور JPG أو PNG أو WEBP بحجم ٥ ميغابايت كحد أقصى لكل صورة."
        : accepted.length < valid.length ? "يمكن إرفاق ١٠ صور كحد أقصى." : "");
    }} />}
    {error && <p className="mt-2 text-xs text-red-700" role="alert">{error}</p>}
  </fieldset>;
}
