import { PageSkeleton } from "@/components/PageSkeleton";

/** Shown at once while this page's records load. */
export default function Loading() {
  return <PageSkeleton kind="detail" />;
}
