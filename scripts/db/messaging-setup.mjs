#!/usr/bin/env node
/**
 * Sets up the senders for sign-in codes by SMS and WhatsApp on the Twilio
 * account (and, without a Twilio WhatsApp sender, the Meta WhatsApp account)
 * that SalonHub already uses. It lives in scripts/db only because that is
 * where the server's one-off job runner looks; it does not touch MongoDB.
 *
 *   node scripts/db/messaging-setup.mjs --dry-run   # report only
 *   node scripts/db/messaging-setup.mjs             # also create what is missing
 *
 * On the server (Cloud Shell):
 *   gcloud compute instances add-metadata salonhub-shifain --zone asia-south1-a \
 *     --metadata shifain-db-job=messaging-setup.mjs,shifain-db-job-id=$(date +%s),deploy-rev=$(date +%s)
 *
 * What it does:
 *  - Twilio Verify: finds or creates a Verify service named "Shifain" (its name
 *    is what the SMS says: "Your Shifain verification code is …").
 *  - WhatsApp through Twilio: finds or creates the authentication template
 *    shifain_login_code and submits it to WhatsApp for approval.
 *  - WhatsApp through Meta (only when no Twilio WhatsApp sender is set): finds
 *    or creates the same template on the WhatsApp Business account.
 *  - Prints the lines to put in Shifain's .env, and the WhatsApp profile name
 *    patients will see. It never prints a token, a secret or a phone number.
 */

const DRY = process.argv.includes("--dry-run");
const TEMPLATE = process.env.WHATSAPP_OTP_TEMPLATE?.trim() || "shifain_login_code";
const env = (name) => process.env[name]?.trim() || "";
const say = (line) => console.log(line);
const envLines = [];

const twilioReady = () => Boolean(env("TWILIO_ACCOUNT_SID") && ((env("TWILIO_API_KEY_SID") && env("TWILIO_API_KEY_SECRET")) || env("TWILIO_AUTH_TOKEN")));
const twilioAuth = () => {
  const pair = env("TWILIO_API_KEY_SID") && env("TWILIO_API_KEY_SECRET") ? `${env("TWILIO_API_KEY_SID")}:${env("TWILIO_API_KEY_SECRET")}` : `${env("TWILIO_ACCOUNT_SID")}:${env("TWILIO_AUTH_TOKEN")}`;
  return `Basic ${Buffer.from(pair).toString("base64")}`;
};

/** One call to Twilio. JSON bodies go as JSON, plain objects as a form. */
async function twilio(method, url, { form, json } = {}) {
  const headers = { Authorization: twilioAuth() };
  let body;
  if (json) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  } else if (form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(form).toString();
  }
  const response = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(20_000) });
  const reply = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Twilio ${method} ${new URL(url).pathname} → ${response.status} ${reply.code ?? ""} ${String(reply.message ?? "").slice(0, 160)}`);
  return reply;
}

async function meta(method, path, json) {
  const version = env("META_WA_API_VERSION") || "v21.0";
  const token = env("WHATSAPP_ACCESS_TOKEN") || env("META_WA_ACCESS_TOKEN");
  const response = await fetch(`https://graph.facebook.com/${version}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(json ? { "Content-Type": "application/json" } : {}) },
    body: json ? JSON.stringify(json) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const reply = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Meta ${method} ${path.split("?")[0]} → ${response.status} ${String(reply.error?.message ?? "").slice(0, 160)}`);
  return reply;
}

async function verifyService() {
  say("— SMS (Twilio Verify)");
  const { services = [] } = await twilio("GET", "https://verify.twilio.com/v2/Services?PageSize=50");
  say(`  Verify services on the account: ${services.map((item) => item.friendly_name).join(", ") || "none"}`);
  let service = services.find((item) => item.friendly_name === "Shifain");
  if (!service && !DRY) {
    service = await twilio("POST", "https://verify.twilio.com/v2/Services", { form: { FriendlyName: "Shifain", CodeLength: "6" } });
    say("  Created the Verify service \"Shifain\".");
  }
  if (service) {
    say(`  Shifain's Verify service: ${service.sid}`);
    if (env("TWILIO_VERIFY_SERVICE_SID") !== service.sid) envLines.push(`TWILIO_VERIFY_SERVICE_SID=${service.sid}`);
  } else say("  No \"Shifain\" Verify service yet (run without --dry-run to create it).");
}

function twilioSender() {
  if (env("TWILIO_WHATSAPP_MESSAGING_SERVICE_SID")) return "a messaging service";
  const number = env("TWILIO_WHATSAPP_NUMBER").replace(/^whatsapp:/i, "");
  if (!number) return null;
  // The Twilio sandbox number cannot reach patients who have not joined the sandbox.
  if (number.replace(/\D/g, "") === "14155238886") return "sandbox";
  return `a number ending ${number.replace(/\D/g, "").slice(-4)}`;
}

async function twilioWhatsApp() {
  say("— WhatsApp (Twilio)");
  const sender = twilioSender();
  if (!sender) {
    say("  No Twilio WhatsApp sender (TWILIO_WHATSAPP_NUMBER or TWILIO_WHATSAPP_MESSAGING_SERVICE_SID) in this .env.");
    return false;
  }
  if (sender === "sandbox") {
    say("  TWILIO_WHATSAPP_NUMBER is Twilio's sandbox number: it cannot send codes to patients. Copy SalonHub's real sender instead.");
    return false;
  }
  say(`  Sender: ${sender}.`);
  try {
    const { senders = [] } = await twilio("GET", "https://messaging.twilio.com/v2/Channels/Senders?Channel=whatsapp&PageSize=20");
    for (const item of senders) say(`  WhatsApp profile patients will see: "${item.profile?.name ?? "?"}" (${item.status ?? "?"})`);
  } catch (error) {
    say(`  (Could not read the sender's profile: ${error.message})`);
  }
  const { contents = [] } = await twilio("GET", "https://content.twilio.com/v1/ContentAndApprovals?PageSize=200");
  let content = contents.find((item) => item.friendly_name === TEMPLATE);
  if (!content && !DRY) {
    content = await twilio("POST", "https://content.twilio.com/v1/Content", {
      json: {
        friendly_name: TEMPLATE,
        language: "en",
        types: {
          "whatsapp/authentication": {
            add_security_recommendation: true,
            code_expiration_minutes: 10,
            actions: [{ type: "COPY_CODE", copy_code_text: "Copy code" }],
          },
        },
      },
    });
    say(`  Created the authentication template ${TEMPLATE}.`);
  }
  if (!content) {
    say(`  No ${TEMPLATE} template yet (run without --dry-run to create and submit it).`);
    return true;
  }
  say(`  Template ${TEMPLATE}: ${content.sid}`);
  let status = content.approval_requests?.status ?? null;
  if (!status || status === "unsubmitted") {
    const approvals = await twilio("GET", `https://content.twilio.com/v1/Content/${content.sid}/ApprovalRequests`).catch(() => ({}));
    status = approvals.whatsapp?.status ?? null;
  }
  if ((!status || status === "unsubmitted") && !DRY) {
    await twilio("POST", `https://content.twilio.com/v1/Content/${content.sid}/ApprovalRequests/whatsapp`, { json: { name: TEMPLATE, category: "AUTHENTICATION" } });
    status = "submitted";
    say("  Submitted it to WhatsApp for approval (usually minutes, at most a day or two).");
  }
  say(`  WhatsApp approval: ${status ?? "not submitted"}`);
  if (status === "approved" && env("TWILIO_WHATSAPP_OTP_CONTENT_SID") !== content.sid) envLines.push(`TWILIO_WHATSAPP_OTP_CONTENT_SID=${content.sid}`);
  if (status !== "approved") say("  Leave TWILIO_WHATSAPP_OTP_CONTENT_SID unset until it is approved; run this job again to check.");
  return true;
}

async function metaWhatsApp() {
  say("— WhatsApp (Meta Cloud API)");
  const phoneId = env("WHATSAPP_PHONE_NUMBER_ID") || env("META_WA_PHONE_NUMBER_ID");
  const waba = env("META_WA_BUSINESS_ACCOUNT_ID") || env("WHATSAPP_BUSINESS_ACCOUNT_ID");
  if (!(env("WHATSAPP_ACCESS_TOKEN") || env("META_WA_ACCESS_TOKEN")) || !phoneId || !waba) {
    say("  Not set up (needs the access token, phone number id and business account id).");
    return;
  }
  const phone = await meta("GET", `${phoneId}?fields=verified_name,quality_rating,code_verification_status`);
  say(`  WhatsApp profile patients will see: "${phone.verified_name ?? "?"}" (quality ${phone.quality_rating ?? "?"})`);
  const { data = [] } = await meta("GET", `${waba}/message_templates?name=${encodeURIComponent(TEMPLATE)}&fields=name,status,language,category`);
  let template = data.find((item) => item.name === TEMPLATE && item.language === "en");
  if (!template && !DRY) {
    const created = await meta("POST", `${waba}/message_templates`, {
      name: TEMPLATE,
      language: "en",
      category: "AUTHENTICATION",
      components: [
        { type: "BODY", add_security_recommendation: true },
        { type: "FOOTER", code_expiration_minutes: 10 },
        { type: "BUTTONS", buttons: [{ type: "OTP", otp_type: "COPY_CODE", text: "Copy code" }] },
      ],
    });
    template = { status: created.status ?? "PENDING" };
    say(`  Created and submitted the template ${TEMPLATE}.`);
  }
  say(`  Template ${TEMPLATE}: ${template?.status ?? "not created (run without --dry-run)"}`);
  if (template?.status === "APPROVED") {
    if (!env("WHATSAPP_ACCESS_TOKEN") && !env("WHATSAPP_OTP_TEMPLATE")) envLines.push(`WHATSAPP_OTP_TEMPLATE=${TEMPLATE}`);
  } else say("  It sends nothing until WhatsApp approves it; run this job again to check.");
}

async function main() {
  say(`Messaging setup${DRY ? " (dry run: nothing is created)" : ""}`);
  let twilioWa = false;
  if (twilioReady()) {
    try {
      const account = await twilio("GET", `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env("TWILIO_ACCOUNT_SID"))}.json`);
      say(`Twilio account: "${account.friendly_name}" (${account.status}, ${account.type})`);
      await verifyService();
      twilioWa = await twilioWhatsApp();
    } catch (error) {
      say(`Twilio: ${error.message}`);
    }
  } else say("Twilio: no credentials in this .env (TWILIO_ACCOUNT_SID with TWILIO_API_KEY_SID/SECRET or TWILIO_AUTH_TOKEN).");
  if (!twilioWa) await metaWhatsApp().catch((error) => say(`Meta: ${error.message}`));
  say(envLines.length ? `Add to shifain/.env, then redeploy:\n  ${envLines.join("\n  ")}` : "Nothing to add to shifain/.env.");
}

await main();
