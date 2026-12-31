import { CIcon } from "./CIcon";
import { whatsAppConsent } from "@/lib/whatsapp-consent";

const day = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(iso)) : "");

/**
 * The console's WhatsApp button for a number. It says whether the person
 * agreed to WhatsApp, and once they said STOP it is switched off: nobody on
 * the team messages them there again.
 */
export async function WhatsAppLink({ phone, name, className = "c-icon grid" }: { phone: string; name?: string; className?: string }) {
  const consent = await whatsAppConsent(phone).catch(() => null);
  if (consent?.status === "stopped") {
    return (
      <span role="img" aria-label={`WhatsApp stopped: ${name ?? "this number"} asked for no WhatsApp messages`} title={`Asked for no WhatsApp messages (${day(consent.stoppedAt)}). Call or email instead.`} className={`${className} cursor-not-allowed opacity-35`}>
        <CIcon name="wa" size={18} />
      </span>
    );
  }
  const note = consent?.status === "agreed" ? `agreed to WhatsApp on ${day(consent.agreedAt)}` : "no WhatsApp agreement recorded: message only if they wrote to us first";
  return (
    <a href={`https://wa.me/${phone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${name ?? ""} (${note})`.replace("  ", " ")} title={`WhatsApp: ${note}`} className={className}>
      <CIcon name="wa" size={18} />
    </a>
  );
}
