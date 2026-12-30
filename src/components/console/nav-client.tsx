"use client";

import { useEffect, useRef, useState } from "react";
import { NAV_COOKIE } from "@/lib/console-url";
import { CIcon } from "./CIcon";

const ROOT = "console-root";
const wide = () => window.matchMedia("(min-width: 1280px)").matches;

/**
 * The hamburger: folds the menu to icons and back. The choice is a cookie, so
 * the next page comes from the server already folded and nothing jumps. Until
 * someone chooses, the menu is open on a wide screen and folded on a narrow one.
 */
export function NavToggle({ initial }: { initial: "full" | "mini" | "" }) {
  const [open, setOpen] = useState(initial !== "mini");
  useEffect(() => {
    if (!initial) setOpen(wide());
  }, [initial]);
  const label = open ? "Collapse the menu" : "Expand the menu";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-expanded={open}
      aria-controls="console-nav"
      onClick={() => {
        const next = open ? "mini" : "full";
        document.getElementById(ROOT)?.setAttribute("data-nav", next);
        document.cookie = `${NAV_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        setOpen(!open);
      }}
      className="c-icon hidden md:grid"
    >
      <CIcon name="menu" size={20} />
    </button>
  );
}

/** A small menu under a button; closes on Escape, on a choice, and on a click elsewhere. */
export function DropMenu({ label, icon, text, children }: { label: string; icon: string; text?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button ref={button} type="button" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen(!open)} className={text ? "c-new" : "c-icon grid"}>
        <CIcon name={icon} size={18} />
        {text ? <span className="hidden sm:inline">{text}</span> : null}
      </button>
      {open ? (
        <div onClick={() => setOpen(false)} className="absolute right-0 top-[calc(100%+6px)] z-50 min-w-[190px] rounded-xl border border-line bg-white p-1.5 shadow-[0_12px_32px_rgba(30,32,50,.16)]">
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** Opens a folded section when the address points at it, so "#calls" lands on open controls. */
export function OpenTarget() {
  useEffect(() => {
    const show = () => {
      const target = document.getElementById(window.location.hash.slice(1));
      if (!(target instanceof HTMLDetailsElement)) return;
      target.open = true;
      target.scrollIntoView({ block: "start" });
    };
    // The same link pressed twice changes no address, so a press opens it too.
    const press = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest?.("a[href^='#']");
      const target = link ? document.getElementById(link.getAttribute("href")!.slice(1)) : null;
      if (target instanceof HTMLDetailsElement) target.open = true;
    };
    show();
    window.addEventListener("hashchange", show);
    document.addEventListener("click", press);
    return () => {
      window.removeEventListener("hashchange", show);
      document.removeEventListener("click", press);
    };
  }, []);
  return null;
}
