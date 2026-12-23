"use client";

import { useState } from "react";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";

/** The password box of the sign-in and sign-up pages, with the eye that shows what was typed. */
export function PasswordInput({
  show,
  hide,
  placeholder,
  name = "password",
  id = "pl-password",
  autoComplete = "current-password",
  minLength,
}: {
  show: string;
  hide: string;
  placeholder: string;
  name?: string;
  id?: string;
  autoComplete?: string;
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="pl-input">
      <LockKeyhole size={18} strokeWidth={1.75} aria-hidden="true" />
      <input id={id} name={name} type={visible ? "text" : "password"} required autoComplete={autoComplete} minLength={minLength} maxLength={200} placeholder={placeholder} />
      <button type="button" className="pl-eye" onClick={() => setVisible((value) => !value)} aria-label={visible ? hide : show} aria-pressed={visible} aria-controls={id}>
        {visible ? <Eye size={18} strokeWidth={1.75} aria-hidden="true" /> : <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" />}
      </button>
    </span>
  );
}
