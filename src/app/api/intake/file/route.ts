import { NextResponse, type NextRequest } from "next/server";
import { clientAddress } from "@/lib/origin";
import { allowHit } from "@/lib/rate-limit";
import { declaredTooLarge } from "@/lib/upload-guard";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";
import { MAX_FILE_BYTES } from "@/lib/intake";
import { addFile, currentDraft } from "@/lib/intake-flow";
import { readReport } from "@/lib/reports";

/** Reading a scanned PDF can take most of a minute. */
export const maxDuration = 120;

const HOUR = 60 * 60_000;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** One report for the unfinished case in this browser: kept, then read. */
export async function POST(request: NextRequest) {
  if (declaredTooLarge(request.headers, MAX_FILE_BYTES + 200_000)) return json({ error: "size" }, 413);
  const record = await currentDraft();
  if (!record) return json({ error: "gone" }, 410);
  if (!allowHit(`intake-file:${clientAddress(request)}`, 40, HOUR) || !allowHit("intake-read:site", 600, HOUR)) return json({ error: "slow" }, 429);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return json({ error: "type" }, 400);
  const locale = String(form?.get("locale") ?? "");
  const result = await addFile(record, file, isLocale(locale) ? locale : DEFAULT_LOCALE);
  return result.ok ? json(result.reading) : json({ error: result.why }, 400);
}

/** The original page, so the patient can compare what was read with it. */
export async function GET(request: NextRequest) {
  const record = await currentDraft();
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!record || !/^[a-f0-9]{12}$/.test(id)) return new NextResponse("Not found", { status: 404 });
  const file = await readReport(record._id, `${record._id}-${id}`);
  if (!file) return new NextResponse("Not found", { status: 404 });
  // Only documents a browser shows safely open inline (an iPhone HEIC photo downloads).
  const viewable = /^(application\/pdf|image\/(png|jpeg|gif|webp))$/.test(file.mediaType);
  return new NextResponse(new Uint8Array(file.body), {
    headers: {
      "Content-Type": viewable ? file.mediaType : "application/octet-stream",
      "Content-Disposition": viewable ? "inline" : "attachment",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
