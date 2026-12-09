"use client";

import Image from "next/image";
import { hotelAvailabilityEnabled } from "@/lib/hotel-availability-service";
import ScrollReveal from "./ScrollReveal";
import { useI18n } from "@/lib/i18n/dictionary-context";

export default function HotelsHero() {
    const { dict, lang } = useI18n();
    const d = dict.hotelsPage;

    return (
        <section id="hero" className={"w-full px-3 pt-20 md:px-5 " + (hotelAvailabilityEnabled ? "pb-5" : "pb-10")}>
            <div className={"relative mx-auto flex max-w-[1600px] flex-col items-center justify-center overflow-hidden rounded-[2rem] shadow-2xl " +
                (hotelAvailabilityEnabled ? "min-h-[300px] md:min-h-[380px] lg:min-h-[440px]" : "h-[75vh] sm:h-[70vh] md:h-[85vh]")}>

                <Image
                    src="/optimized/hotels-hero.webp"
                    alt={d.heroImageAlt}
                    fill
                    priority
                    sizes="(max-width: 640px) 150vh, (max-width: 1600px) 100vw, 1600px"
                    className="object-cover"
                />

                <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/45 to-black/75" />

                <div className={"relative z-10 mx-auto flex max-w-4xl flex-col items-center px-6 text-center md:px-16 " + (hotelAvailabilityEnabled ? "py-10" : "py-20")}>
                 

                    <ScrollReveal delay={100}>
                        <h1
                            className={`text-3xl sm:text-5xl ${lang === "en" ? "md:text-5xl lg:text-6xl font-semibold" : "md:text-5xl lg:text-5xl font-bold"} text-white leading-tight mb-10`}
                            style={{ textShadow: "0 2px 20px rgba(0,0,0,0.4)" }}
                        >
                            {d.heroTitle}
                        </h1>
                    </ScrollReveal>

                    <ScrollReveal delay={200}>
                        <p className="text-sm sm:text-base md:text-lg leading-loose max-w-lg mb-10 text-white/80" style={{ textShadow: "0 1px 8px rgba(0,0,0,0.3)" }}>
                            {d.heroDesc1}
                            <br />
                            {d.heroDesc2}
                        </p>
                    </ScrollReveal>
                </div>

                {!hotelAvailabilityEnabled && <a
                    href="#hotels"
                    className="absolute bottom-8 left-1/2 z-10 inline-flex -translate-x-1/2 text-sm font-semibold text-[#9CA3AF] transition-all duration-300 hover:text-white group"
                >
                    <span className="inline-flex flex-col items-center gap-2 animate-arrow-nudge-down group-hover:scale-105 transition-transform duration-300">
                        <span>{d.exploreHotels}</span>
                        <svg className="w-6 h-10 animate-bounce" style={{ animationDuration: '2s', animationIterationCount: 3 }} fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 40">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v28" />
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 26l6 6 6-6" />
                        </svg>
                    </span>
                </a>}
            </div>
        </section>
    );
}
