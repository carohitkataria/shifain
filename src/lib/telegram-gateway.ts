import "server-only";

/**
 * Sign-in codes through the Telegram Gateway (gatewayapi.telegram.org): the
 * code arrives as a message from Telegram's own "Verification Codes" account,
 * on the number's Telegram. About US$0.01 a delivered code, in every country,
 * charged only when the number is on Telegram (a number that is not costs
 * nothing and we fall back to WhatsApp). No business verification or template
 * approval, unlike WhatsApp. Set:
 *   TELEGRAM_GATEWAY_TOKEN  — the API token from gateway.telegram.org (Account → API)
 *
 * We make the code ourselves (phone-codes.ts keeps its hash and checks it), so
 * Telegram only carries it.
 */
const BASE = "https://gatewayapi.telegram.org";

export function isTelegramGatewayConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_GATEWAY_TOKEN?.trim());
}

type GatewayReply = { ok?: boolean; error?: string; result?: { request_id?: string; delivery_status?: { status?: string } } };

/** Sends the code to an international number (digits only). True once Telegram accepted it. */
export async function sendTelegramGatewayCode(digits: string, code: string, ttlSeconds = 600): Promise<boolean> {
  if (!isTelegramGatewayConfigured()) return false;
  const response = await fetch(`${BASE}/sendVerificationMessage`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.TELEGRAM_GATEWAY_TOKEN!.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ phone_number: `+${digits}`, code, ttl: Math.max(60, Math.min(86_400, ttlSeconds)) }),
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    console.error("[shifain] telegram gateway send failed", error);
    return null;
  });
  if (!response) return false;
  const reply = (await response.json().catch(() => null)) as GatewayReply | null;
  if (!response.ok || !reply?.ok) {
    // PHONE_NUMBER_NOT_FOUND and the like are normal (not on Telegram): the caller tries WhatsApp next.
    console.warn("[shifain] telegram gateway refused", response.status, String(reply?.error ?? "").slice(0, 120));
    return false;
  }
  return true;
}
