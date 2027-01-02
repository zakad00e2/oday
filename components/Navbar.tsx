"use client";

import { useState, useEffect, useCallback } from "react";
import SiteLink from "@/components/SiteLink";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCart } from "@/lib/cart-context";
import { useI18n } from "@/lib/i18n/dictionary-context";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useVisitorPricing } from "@/lib/visitor-pricing-context";
import { MapPin } from "lucide-react";

export default function Navbar() {
  const { dict, lang, dir } = useI18n();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { totalItems, openCart } = useCart();
  const { openResidenceDialog } = useVisitorPricing();
  const residenceLabel = lang === "ar" ? "تغيير بيانات الإقامة" : "Change residence details";

  const closeMobile = useCallback(() => setMobileOpen(false), []);

  // The home path in the locale-prefixed routing is /{lang}
  const homePath = `/${lang}`;
  const isHome = pathname === homePath || pathname === `/${lang}/`;
  const isDarkHero = isHome;
  const showBg = scrolled;
  const useDark = scrolled || !isDarkHero;

  const navLinks = [
    { label: dict.nav.home, href: `/${lang}` },
    { label: dict.nav.hotels, href: `/${lang}/hotels` },
    { label: dict.nav.trips, href: `/${lang}/trips` },
    { label: dict.nav.airportCoordination, href: `/${lang}/airport-coordination` },
    { label: dict.nav.about, href: `/${lang}/about` },
  ];

  useEffect(() => {
    const onScroll = () => {
      if (isHome) {
        const hero = document.getElementById("hero");
        if (hero) {
          setScrolled(window.scrollY >= hero.offsetHeight - 80);
        } else {
          setScrolled(window.scrollY > 50);
        }
      } else {
        setScrolled(window.scrollY > 10);
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isHome, pathname]);

  const switcherClass = useDark
    ? "border-[#E2E8F0] text-[#444] hover:bg-black/6"
    : "border-white/20 text-white/90 hover:bg-white/15";

  return (
    <nav
      dir={dir}
      className={`fixed top-0 inset-x-0 z-50 flex items-center justify-between px-4 md:px-8 xl:px-20 transition-all duration-300 ${
        showBg ? "py-3 bg-white shadow-[0_2px_20px_rgba(0,0,0,0.08)]" : "py-4"
      }`}
    >
      {/* ── Logo ─────────────────────────────────────── */}
      <SiteLink href={`/${lang}`} className="flex items-center gap-1 group">
        <Image
          src="/optimized/logo.webp"
          alt="Oday Tourism Logo"
          width={180}
          height={72}
          priority
          sizes="(max-width: 768px) 120px, 180px"
          quality={75}
          className="h-12 md:h-[60px] w-auto object-contain drop-shadow-sm"
        />
        <div className="flex flex-col pt-2.5">
          <span className={`text-base md:text-lg leading-none ${useDark ? "text-[#111]" : "text-white"}`} style={{ fontFamily: "'Manrope', sans-serif", fontWeight: 600 }}>Oday Tourism</span>
          <span className={`text-[8px] md:text-[10px] uppercase tracking-[2.4px] ${useDark ? "text-[#555]" : "text-white/80"}`} style={{ fontFamily: "'Manrope', sans-serif", fontWeight: 400 }}>Travel Services</span>
        </div>
      </SiteLink>

      {/* ── Center Nav Pill (desktop) ─────────────────── */}
      <div
        className={`hidden lg:flex items-center gap-0.5 rounded-full px-1.5 py-1.5 border transition-all duration-300 ${
          useDark
            ? "border-transparent bg-transparent shadow-none"
            : "border-white/20 bg-white/10 backdrop-blur-sm backdrop-saturate-150 shadow-[0_10px_30px_rgba(0,0,0,0.12)] lg:shadow-none"
        }`}
      >
        {navLinks.map((link) => {
          const isActive = pathname === link.href;
          return (
            <SiteLink
              key={link.href}
              href={link.href}
              className={`relative px-5 py-2 rounded-full text-[13.5px] font-medium transition-all duration-300 ${
                isActive
                  ? useDark
                    ? "bg-[#111] text-white shadow-sm"
                    : "bg-white text-[#111] shadow-sm"
                  : useDark
                  ? "text-[#555] hover:text-[#111] hover:bg-black/6"
                  : "text-white/90 hover:text-white hover:bg-white/15"
              }`}
            >
              {link.label}
            </SiteLink>
          );
        })}
      </div>

      {/* ── Cart + Language Switcher (desktop) ──────── */}
      <div className="hidden lg:flex items-center gap-2">
        <LanguageSwitcher className={switcherClass} />
        <button type="button" onClick={openResidenceDialog} aria-label={residenceLabel} title={residenceLabel}
          className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${switcherClass}`}>
          <MapPin className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          onClick={openCart}
          aria-label={dict.nav.cartLabel}
          className={`relative flex items-center justify-center w-10 h-10 rounded-full border transition-all duration-300 hover:scale-105 ${
            useDark
              ? "border-[#E2E8F0] bg-white text-[#0F172A] shadow-sm hover:border-[#CBD5E1]"
              : "border-white/20 bg-white/10 backdrop-blur-sm text-white hover:bg-white/20"
          }`}
        >
          <svg className="w-5 h-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 10a4 4 0 0 1-8 0" />
            <path d="M3.103 6.034h17.794" />
            <path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z" />
          </svg>
          {totalItems > 0 && (
            <span className="absolute -top-1 -end-1 w-5 h-5 bg-[#0EA5E9] text-white text-[10px] font-bold rounded-full flex items-center justify-center">
              {totalItems > 9 ? "9+" : totalItems}
            </span>
          )}
        </button>
      </div>

      {/* ── Mobile: Cart + Language + Hamburger ──────── */}
      <div className="lg:hidden flex items-center gap-1.5">
        <button type="button" onClick={openResidenceDialog} aria-label={residenceLabel} title={residenceLabel}
          className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${switcherClass}`}>
          <MapPin className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
        <button
          onClick={openCart}
          aria-label={dict.nav.cartLabel}
          className={`relative flex items-center justify-center w-9 h-9 rounded-full border transition-all ${
            useDark ? "border-[#E2E8F0] bg-white text-[#0F172A]" : "border-white/20 bg-white/10 text-white"
          }`}
        >
          <svg style={{ width: "1.125rem", height: "1.125rem" }} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 10a4 4 0 0 1-8 0" />
            <path d="M3.103 6.034h17.794" />
            <path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z" />
          </svg>
          {totalItems > 0 && (
            <span className="absolute -top-1 -end-1 w-4 h-4 bg-[#0EA5E9] text-white text-[9px] font-bold rounded-full flex items-center justify-center">
              {totalItems > 9 ? "9+" : totalItems}
            </span>
          )}
        </button>

        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="flex flex-col gap-1.5 p-2"
          aria-label={dict.nav.menu}
        >
          <span className={`w-6 h-0.5 transition-all duration-300 ${useDark ? "bg-[#111]" : "bg-white"} ${mobileOpen ? "rotate-45 translate-y-2" : ""}`} />
          <span className={`w-6 h-0.5 transition-all duration-300 ${useDark ? "bg-[#111]" : "bg-white"} ${mobileOpen ? "opacity-0" : ""}`} />
          <span className={`w-6 h-0.5 transition-all duration-300 ${useDark ? "bg-[#111]" : "bg-white"} ${mobileOpen ? "-rotate-45 -translate-y-2" : ""}`} />
        </button>
      </div>

      {/* ── Mobile Menu ───────────────────────────────── */}
      {mobileOpen && (
        <div
          className="absolute top-full inset-x-4 mt-2 rounded-3xl p-5 shadow-xl"
          style={
            useDark
              ? { background: "#fff", border: "1px solid rgba(0,0,0,0.08)" }
              : { background: "rgba(0,0,0,0.55)", backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.18)" }
          }
        >
          <div className="flex flex-col gap-1">
            {navLinks.map((link) => (
              <SiteLink
                key={link.href}
                href={link.href}
                onClick={closeMobile}
                className={`px-4 py-3 rounded-2xl text-sm font-medium transition-all ${
                  pathname === link.href
                    ? useDark ? "bg-[#111] text-white" : "bg-white text-[#111]"
                    : useDark ? "text-[#555] hover:text-[#111] hover:bg-black/5" : "text-white/80 hover:text-white hover:bg-white/10"
                }`}
              >
                {link.label}
              </SiteLink>
            ))}
          </div>
          <LanguageSwitcher
            className={`mt-4 w-full justify-center text-sm px-4 py-3 ${
              useDark
                ? "border-[#E2E8F0] text-[#111] hover:bg-black/5"
                : "border-white/20 text-white hover:bg-white/10"
            }`}
          />
        </div>
      )}
    </nav>
  );
}
