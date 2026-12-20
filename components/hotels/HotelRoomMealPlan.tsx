import { Utensils } from "lucide-react";
import { getGuestHotelMealPlanLabel, type HotelLanguage, type HotelMealPlan, type HotelOptionPhoto } from "@/lib/hotel-service";
import HotelOptionPhotos from "./HotelOptionPhotos";

export default function HotelRoomMealPlan({ mealPlan, lang, roomName, photos }: {
  mealPlan: HotelMealPlan | null;
  lang: HotelLanguage;
  roomName: string;
  photos?: HotelOptionPhoto[];
}) {
  const ar = lang === "ar";
  const label = mealPlan === "ALL_INCLUSIVE"
    ? (ar ? "إقامة كاملة (فطار، غداء وعشاء)" : "All inclusive (breakfast, lunch and dinner)")
    : mealPlan ? getGuestHotelMealPlanLabel(mealPlan, lang) : (ar ? "الوجبات غير محددة" : "Meals not specified");

  return <div className="mt-2 flex items-center gap-x-3">
    <p className="flex min-w-0 items-start gap-1.5 text-sm font-semibold leading-snug text-slate-800">
      <Utensils size={14} className="mt-0.5 shrink-0 text-sky-700" aria-hidden />
      <span>{label}</span>
    </p>
    <HotelOptionPhotos photos={photos} name={roomName} ar={ar} />
  </div>;
}
