import type { NextRequest } from "next/server";
import { safeEqual } from "../../../../lib/patient-auth";
import { isStartReply, isStopReply } from "../../../../lib/whatsapp-keywords";
import { restartWhatsApp, stopWhatsApp } from "../../../../lib/whatsapp-consent";

/**
 * Twilio's "a message comes in" webhook for the WhatsApp sender: a reply of
 * STOP stops WhatsApp messages to that number, START restarts them. Nothing
 * else in the message is stored.
 *
 * Set WHATSAPP_INBOUND_KEY on the server and give Twilio this address:
 *   https://shifain.com/api/whatsapp/inbound?key=<WHATSAPP_INBOUND_KEY>
 * Without the key set, the address does not exist.
 */
const twiml = (message?: string) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${message ? `<Message>${message}</Message>` : ""}</Response>`, {
    headers: { "Content-Type": "text/xml; charset=utf-8" },
  });

export async function POST(request: NextRequest) {
  const key = process.env.WHATSAPP_INBOUND_KEY?.trim();
  if (!key) return new Response("not found", { status: 404 });
  if (!safeEqual(request.nextUrl.searchParams.get("key") ?? "", key)) return new Response("unauthorized", { status: 401 });

  const form = await request.formData().catch(() => null);
  const from = String(form?.get("From") ?? "").replace(/^whatsapp:/, "");
  const body = String(form?.get("Body") ?? "");
  if (!from) return twiml();

  if (isStopReply(body)) {
    await stopWhatsApp(from, "whatsapp-reply");
    return twiml("You will not get WhatsApp messages from Shifain any more. Reply START to receive them again.");
  }
  if (isStartReply(body)) {
    await restartWhatsApp(from, "whatsapp-reply");
    return twiml("WhatsApp messages from Shifain are on again. Reply STOP at any time to stop them.");
  }
  return twiml();
}
