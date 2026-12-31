import { t } from "@/lib/localize";
import type { L } from "@/lib/content-types";
import type { Locale } from "@/lib/i18n";

/**
 * The separate, unticked, optional box for WhatsApp messages. The English
 * wording is WHATSAPP_CONSENT_WORDING (lib/whatsapp-consent.ts), stored with
 * every tick; change both together and bump WHATSAPP_CONSENT_VERSION.
 */
export const WHATSAPP_BOX: { text: L; policy: L } = {
  text: {
    en: "I agree to receive messages from Shifain on WhatsApp about my enquiry. I can reply STOP at any time.",
    ru: "Я согласен(на) получать сообщения от Shifain в WhatsApp по моему обращению. Я могу в любой момент ответить STOP.",
    uz: "Murojaatim bo'yicha Shifain'dan WhatsApp'da xabarlar olishga roziman. Istalgan vaqtda STOP deb javob berishim mumkin.",
  },
  policy: { en: "Privacy policy", ru: "Политика конфиденциальности", uz: "Maxfiylik siyosati" },
};

export function WhatsAppConsentBox({
  locale,
  id,
  name = "whatsappConsent",
  className = "",
  tone = "light",
  ...box
}: { locale: Locale; id: string; name?: string; className?: string; tone?: "light" | "dark" } & Omit<React.ComponentProps<"input">, "type" | "id" | "name" | "required" | "defaultChecked">) {
  return (
    <div className={`flex items-start gap-2.5 text-sm leading-snug ${tone === "dark" ? "text-white/80" : "text-ink-soft"} ${className}`}>
      <input {...box} id={id} name={name} type="checkbox" value="yes" className="h-5 w-5 shrink-0 accent-[var(--color-brand)]" />
      <span className="pt-px">
        <label htmlFor={id} className="cursor-pointer">
          {t(WHATSAPP_BOX.text, locale)}
        </label>{" "}
        <a href={`/${locale}/privacy#whatsapp`} target="_blank" rel="noopener" className={`font-semibold underline underline-offset-2 ${tone === "dark" ? "text-white" : "text-brand"}`}>
          {t(WHATSAPP_BOX.policy, locale)}
        </a>
      </span>
    </div>
  );
}
