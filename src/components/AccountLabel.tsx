"use client";

import { useSyncExternalStore } from "react";

const KEY = "shifain-signed-in";
let signedIn: boolean | null = null;
let asked = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!asked) {
    asked = true;
    const known = window.sessionStorage.getItem(KEY);
    if (known !== null) signedIn = known === "1";
    fetch("/api/patient/session", { cache: "no-store", credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { signedIn?: boolean } | null) => {
        if (!body) return;
        signedIn = Boolean(body.signedIn);
        window.sessionStorage.setItem(KEY, signedIn ? "1" : "0");
        listeners.forEach((notify) => notify());
      })
      .catch(() => undefined);
    queueMicrotask(() => listeners.forEach((notify) => notify()));
  }
  return () => listeners.delete(listener);
}

/**
 * The header's account button text: "Sign in", or "My account" for a patient
 * who is signed in. The public pages are cached and the same for everyone, so
 * the browser asks once per page load (remembering the answer for the tab).
 */
export function AccountLabel({ signIn, account }: { signIn: string; account: string }) {
  const known = useSyncExternalStore(
    subscribe,
    () => signedIn,
    () => null,
  );
  return <span className="truncate">{known ? account : signIn}</span>;
}
