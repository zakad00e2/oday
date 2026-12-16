import { useEffect, useRef, type ChangeEvent } from "react";

export default function HotelCapacityInput({ value, onChange, min, max, required, placeholder, className }: {
  value: string | number;
  onChange: (value: string) => void;
  min: number;
  max: number;
  required?: boolean;
  placeholder?: string;
  className: string;
}) {
  const input = useRef<HTMLInputElement>(null);

  function updateValidity(element: HTMLInputElement, nextValue: string) {
    const numericValue = Number(nextValue);
    const valid = nextValue === "" || (/^\d+$/.test(nextValue) && numericValue >= min && numericValue <= max);
    element.setCustomValidity(valid ? "" : `أدخل عددًا صحيحًا من ${min} إلى ${max}.`);
  }

  useEffect(() => {
    if (input.current) updateValidity(input.current, String(value));
  });

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const nextValue = event.target.value.replace(/[٠-٩۰-۹]/g, digit => {
      const code = digit.charCodeAt(0);
      return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
    }).replace(/\D/g, "");
    event.target.value = nextValue;
    updateValidity(event.target, nextValue);
    onChange(nextValue);
  }

  return <input ref={input} type="text" inputMode="numeric" dir="ltr" lang="en"
    required={required} value={value} placeholder={placeholder} onChange={handleChange}
    className={`${className} text-right`} />;
}
