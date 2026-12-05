"use client";

import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import FlexibleImage from "@/components/FlexibleImage";

const controlClassName = "absolute z-10 grid size-11 cursor-pointer place-items-center rounded-full border border-white/30 bg-black/50 text-white transition-colors hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

export default function HotelPhotoViewer({
    photos,
    index,
    hotelName,
    isAr,
    labels,
    optionDetails,
    onSelect,
    onClose,
}: {
    photos: string[];
    index: number;
    hotelName: string;
    isAr: boolean;
    labels: { hotelGallery: string; image: string; previousPhoto: string; nextPhoto: string; closePhotos: string };
    optionDetails?: string;
    onSelect: (photo: string) => void;
    onClose: () => void;
}) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const activeThumb = useRef<HTMLButtonElement>(null);
    const isOptionGallery = optionDetails !== undefined;
    const canNavigate = photos.length > 1;
    const PreviousIcon = isAr ? ChevronRight : ChevronLeft;
    const NextIcon = isAr ? ChevronLeft : ChevronRight;

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (!dialog.open) dialog.showModal();

        const root = document.documentElement;
        const previousOverflow = root.style.overflow;
        root.style.overflow = "hidden";
        return () => { root.style.overflow = previousOverflow; };
    }, []);

    useEffect(() => {
        activeThumb.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }, [index]);

    const move = (step: number) => onSelect(photos[(index + step + photos.length) % photos.length]);
    const closeControl = <button
                type="button"
                aria-label={labels.closePhotos}
                onClick={() => dialogRef.current?.close()}
                className={isOptionGallery
                    ? "grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-slate-200 text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-700"
                    : `${controlClassName} end-4 top-4 sm:end-6 sm:top-6`}
            >
                <X size={23} aria-hidden="true" />
            </button>;
    const photoStage = <>
            {canNavigate && (
                <>
                    <button
                        type="button"
                        aria-label={labels.previousPhoto}
                        onClick={() => move(-1)}
                        className={`${controlClassName} start-2 top-1/2 -translate-y-1/2 sm:start-6`}
                    >
                        <PreviousIcon size={25} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        aria-label={labels.nextPhoto}
                        onClick={() => move(1)}
                        className={`${controlClassName} end-2 top-1/2 -translate-y-1/2 sm:end-6`}
                    >
                        <NextIcon size={25} aria-hidden="true" />
                    </button>
                </>
            )}

            <FlexibleImage
                src={photos[index]}
                alt={`${hotelName} - ${labels.image} ${index + 1}`}
                width={1600}
                height={1200}
                sizes="(max-width: 767px) calc(100vw - 1rem), calc(100vw - 12rem)"
                loading="eager"
                className={isOptionGallery
                    ? "h-[min(60dvh,34rem)] w-full object-contain"
                    : "size-auto max-h-[calc(100dvh-8rem)] max-w-[calc(100%-1rem)] rounded-lg object-contain md:max-w-[calc(100%-12rem)]"}
            />

            {canNavigate && (
                <p dir="ltr" aria-live="polite" className="absolute bottom-5 start-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-sm tabular-nums text-white rtl:translate-x-1/2">
                    {index + 1} / {photos.length}
                </p>
            )}
    </>;

    return (
        <dialog
            ref={dialogRef}
            dir={isAr ? "rtl" : "ltr"}
            aria-label={labels.hotelGallery}
            onClose={onClose}
            onClick={(event) => {
                if (event.target === event.currentTarget) event.currentTarget.close();
            }}
            onKeyDown={(event) => {
                if (!canNavigate || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
                event.preventDefault();
                move((event.key === "ArrowLeft") === isAr ? 1 : -1);
            }}
            data-lenis-prevent
            className={isOptionGallery
                ? "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-5xl overflow-y-auto rounded-2xl border border-slate-200 bg-white text-slate-950 shadow-2xl backdrop:bg-slate-950/70"
                : "fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none place-items-center overflow-hidden bg-transparent text-white backdrop:bg-black/90 open:grid"}
        >
            {isOptionGallery ? <section className="p-3 sm:p-5">
                <header className="mb-3 flex items-center justify-between gap-4">
                    <h2 className="text-lg font-bold sm:text-xl">{hotelName}</h2>
                    {closeControl}
                </header>
                <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="min-w-0">
                        <div className="relative overflow-hidden rounded-xl bg-slate-100">{photoStage}</div>
                        {canNavigate && <div className="mt-2 flex gap-2 overflow-x-auto p-1" role="group" aria-label={labels.hotelGallery}>
                            {photos.map((photo, photoIndex) => <button
                                key={`${photoIndex}-${photo}`}
                                ref={photoIndex === index ? activeThumb : undefined}
                                type="button"
                                aria-label={`${labels.image} ${photoIndex + 1}`}
                                aria-pressed={photoIndex === index}
                                onClick={() => onSelect(photo)}
                                className={`relative h-14 w-20 shrink-0 cursor-pointer overflow-hidden rounded-lg ring-offset-1 focus-visible:outline-2 focus-visible:outline-sky-700 ${photoIndex === index ? "ring-2 ring-sky-600" : "ring-1 ring-slate-200"}`}
                            >
                                <FlexibleImage src={photo} alt="" fill sizes="80px" className="object-cover" />
                            </button>)}
                        </div>}
                    </div>
                    {optionDetails && <p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-700 md:w-56">{optionDetails}</p>}
                </div>
            </section> : <>{closeControl}{photoStage}</>}
        </dialog>
    );
}
