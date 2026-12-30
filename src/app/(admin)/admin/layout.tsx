import type { Metadata } from "next";
import "../../globals.css";
import { NavProgress } from "@/components/NavProgress";

export const metadata: Metadata = {
  title: "Shifain console",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-surface-muted">
        <NavProgress />
        {children}
      </body>
    </html>
  );
}
