"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import HotelRoomChildSettings from "./HotelRoomChildSettings";
import HotelCapacityInput from "./HotelCapacityInput";
import { fitLegacyHotelChildLimits, legacyHotelChildAgeLimitKeys, sameHotelChildAgeSlots,
  unrestrictedHotelChildOccupancy, validateHotelChildAgeSlots } from "@/lib/hotel-child-occupancy";
import { fitHotelChildFeePolicy, hotelChildPricingFieldMatches,
  validateHotelChildPricing, type HotelChildFeePolicy, type HotelChildPricing } from "@/lib/hotel-child-pricing";
import {
  MAX_HOTEL_ROOM_CAPACITY,
  updateHotelRoomOccupancy,
  type HotelRoomOccupancyChange,
  type HotelRoomRecord,
} from "@/lib/hotel-service";

type CapacityField = Exclude<keyof HotelRoomOccupancyChange, keyof HotelChildPricing | "childAgeSlots">;
type Room = Pick<HotelRoomRecord, "id" | "nameAr" | "nameEn" | "childAgeSlots"> &
  Partial<Record<CapacityField, number | null>> & HotelChildPricing;

const field = "min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus-visible:outline-2 focus-visible:outline-sky-700";

function savedValue(room: Room, key: CapacityField) {
  const value = room[key];
  return value == null || (key === "capacity" && value < 1) ? "" : String(value);
}

export default function HotelRoomCapacityDialog({ hotelId, hotelName, rooms, onClose, onSaved }: {
  hotelId: string;
  hotelName: string;
  rooms: [Room, ...Room[]];
  onClose: () => void;
  onSaved: (room: HotelRoomRecord) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [roomId, setRoomId] = useState(rooms[0].id);
  const [draft, setDraft] = useState<Partial<Record<CapacityField, string>>>({});
  const [feePolicyDraft, setFeePolicyDraft] = useState<HotelChildFeePolicy>();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const room = rooms.find(item => item.id === roomId) ?? rooms[0];

  useEffect(() => { dialog.current?.showModal(); }, []);

  const value = (key: CapacityField) => draft[key] ?? savedValue(room, key);
  const totalLimit = Number(value("capacity")) || MAX_HOTEL_ROOM_CAPACITY;
  const childCapacity = value("childCapacity") === "" ? undefined : Number(value("childCapacity"));
  const childLimit = childCapacity === undefined ? totalLimit : Math.min(childCapacity, totalLimit);
  const validChildCapacity = childCapacity === undefined || (Number.isInteger(childCapacity) &&
    childCapacity >= 0 && childCapacity <= Math.min(totalLimit, MAX_HOTEL_ROOM_CAPACITY));
  const { childAgeSlots, ...clearedAgeLimits } = validChildCapacity
    ? unrestrictedHotelChildOccupancy(room, childCapacity) : { childAgeSlots: room.childAgeSlots };
  const slotsChanged = !sameHotelChildAgeSlots(room.childAgeSlots, childAgeSlots);
  const legacyLimits = fitLegacyHotelChildLimits(room, totalLimit, childCapacity);
  const pricing = { ...room, ...legacyLimits,
    childFeePolicy: fitHotelChildFeePolicy(feePolicyDraft ?? room.childFeePolicy, childCapacity),
  };
  const feePolicyChanged = !hotelChildPricingFieldMatches(room, pricing, "childFeePolicy");
  const ageLimitsChanged = legacyHotelChildAgeLimitKeys.some(key => clearedAgeLimits[key] === null);
  const dirty = Object.keys(draft).length > 0 || feePolicyChanged || slotsChanged || ageLimitsChanged;

  function changeField(key: CapacityField, nextValue: string) {
    setDraft(current => {
      const next = { ...current, [key]: nextValue };
      if (nextValue === savedValue(room, key)) delete next[key];
      return next;
    });
    setMessage(undefined);
  }

  function changeRoom(nextRoomId: string) {
    if ((Object.keys(draft).length > 0 || feePolicyChanged) && !window.confirm("لديك تغييرات غير محفوظة. هل تريد تجاهلها؟")) return;
    setRoomId(nextRoomId);
    setDraft({});
    setFeePolicyDraft(undefined);
    setMessage(undefined);
  }

  function close() {
    if (saving) return;
    dialog.current?.close();
    onClose();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !dirty) return;

    const { capacity, ...changedLimits } = draft;
    const changes: HotelRoomOccupancyChange = Object.fromEntries(
      Object.entries(changedLimits).map(([key, limit]) => [key, limit === "" ? null : Number(limit)]),
    );
    if (capacity !== undefined) changes.capacity = Number(capacity);
    const issue = !validChildCapacity ? "راجع أقصى عدد أطفال للغرفة." :
      validateHotelChildAgeSlots(childAgeSlots, childCapacity ?? null) ||
      validateHotelChildPricing({ ...pricing, capacity: totalLimit, childCapacity: childLimit });
    if (issue) {
      setMessage({ text: issue, error: true });
      return;
    }
    if (slotsChanged) changes.childAgeSlots = childAgeSlots;

    setSaving(true);
    setMessage(undefined);
    try {
      const savedRoom = await updateHotelRoomOccupancy(hotelId, room.id, {
        ...changes, ...legacyLimits, ...clearedAgeLimits, childFeePolicy: feePolicyChanged ? pricing.childFeePolicy : undefined,
      });
      onSaved(savedRoom);
      setDraft({});
      setFeePolicyDraft(undefined);
      setMessage({ text: "تم حفظ إعدادات الغرفة." });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "تعذّر حفظ سعة الغرفة.", error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      dir="rtl"
      aria-labelledby="room-capacity-heading"
      onCancel={event => { event.preventDefault(); close(); }}
      className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-auto rounded-2xl bg-white p-0 text-slate-950 shadow-xl backdrop:bg-slate-950/60"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
        <div>
          <h2 id="room-capacity-heading" className="text-lg font-bold">سعة الغرف ورسوم الأطفال</h2>
          <p className="mt-1 text-sm text-slate-600" dir="auto">{hotelName}</p>
        </div>
        <button type="button" onClick={close} disabled={saving} aria-label="إغلاق إعدادات الغرفة"
          className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          <X size={18} aria-hidden />
        </button>
      </div>

      <form onSubmit={save}>
        <fieldset disabled={saving} className="grid min-w-0 gap-5 px-5 py-5 sm:px-6">
          <label className="grid gap-1.5 text-sm font-semibold">
            نوع الغرفة
            <select value={room.id} onChange={event => changeRoom(event.target.value)} className={field}>
              {rooms.map(item => <option key={item.id} value={item.id}>{item.nameAr || item.nameEn}</option>)}
            </select>
          </label>

          <HotelRoomChildSettings
            pricing={pricing} childCapacity={childCapacity} maxChildCapacity={totalLimit}
            onChildCapacityChange={next => changeField("childCapacity", next === undefined ? "" : String(next))}
            onChildFeePolicyChange={policy => {
              setFeePolicyDraft(policy);
              setMessage(undefined);
            }}
            guestCapacity={
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-medium">
                  أقصى عدد ضيوف للغرفة
                  <HotelCapacityInput min={1} max={MAX_HOTEL_ROOM_CAPACITY} required
                    value={value("capacity")} onChange={next => changeField("capacity", next)} className={field} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  أقصى عدد بالغين
                  <HotelCapacityInput min={1} max={totalLimit} value={value("adultCapacity")}
                    onChange={next => changeField("adultCapacity", next)} placeholder="بلا حد إضافي" className={field} />
                </label>
              </div>
            }
          />
        </fieldset>

        {message && <p role={message.error ? "alert" : "status"} className={`px-5 pb-3 text-sm font-semibold sm:px-6 ${message.error ? "text-red-700" : "text-emerald-800"}`}>
          {message.text}
        </p>}

        <div className="sticky bottom-0 flex flex-wrap gap-2 border-t border-slate-200 bg-white px-5 py-4 sm:px-6">
          <button type="submit" disabled={saving || !dirty}
            className="min-h-11 rounded-xl bg-sky-800 px-5 py-2 text-sm font-bold text-white hover:bg-sky-900 disabled:bg-slate-200 disabled:text-slate-600">
            {saving ? "جاري حفظ الإعدادات…" : "حفظ إعدادات الغرفة"}
          </button>
          <button type="button" onClick={close} disabled={saving}
            className="min-h-11 rounded-xl border border-slate-300 px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            إغلاق
          </button>
        </div>
      </form>
    </dialog>
  );
}
