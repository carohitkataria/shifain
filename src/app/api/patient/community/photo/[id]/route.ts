import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/lib/db";
import { profilesById, readPhoto, requestsOf, viewerProfile } from "@/lib/community";
import { mayView } from "@/lib/community-rules";

/**
 * A member's photo, only for a signed-in member who may see that profile:
 * their own, a public one, or a connection's. Never cached by shared caches.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isDatabaseConfigured() || !/^ph_[a-f0-9]{18}$/.test(id)) return new NextResponse(null, { status: 404 });
  const viewer = await viewerProfile().catch(() => null);
  if (!viewer) return new NextResponse(null, { status: 401 });
  const photo = await readPhoto(id).catch(() => null);
  if (!photo) return new NextResponse(null, { status: 404 });
  const owner = (await profilesById([photo.profileId])).get(photo.profileId);
  if (!owner || owner.photoId !== id || !mayView(viewer._id, owner, await requestsOf(viewer._id))) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(photo.body), {
    headers: {
      "Content-Type": photo.mimeType,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
