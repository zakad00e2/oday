import type { formatHotelRoomCapacity } from "@/lib/hotel-room-capacity";

export default function HotelRoomCapacityText({ details }: { details: ReturnType<typeof formatHotelRoomCapacity> }) {
  const { summary, ageNote, feeNote } = details;
  if (!summary && !ageNote && !feeNote) return null;

  return <div className="mt-1 space-y-0.5 text-xs leading-relaxed text-slate-700">
    {summary && <p className="font-medium text-slate-900">{summary}</p>}
    {ageNote && <p>{ageNote}</p>}
    {feeNote && <p>{feeNote}</p>}
  </div>;
}
