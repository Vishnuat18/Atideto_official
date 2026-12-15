import { Suspense } from "react";
import type { Metadata } from "next";
import { WorkCatalogClient } from "@/components/WorkCatalogClient";

export const metadata: Metadata = {
  title: "Selected Work & Studio Studies",
  description:
    "Browse 16:9 commercials, 9:16 Reels/Shorts, 4:5 product ads, multi-cam podcast cuts, and motion studies by Atideto Technologies.",
};

export default function WorkPage() {
  return (
    <Suspense
      fallback={
        <div className="container" style={{ paddingBlock: "80px" }}>
          <p className="type-mono">Loading studio index...</p>
        </div>
      }
    >
      <WorkCatalogClient />
    </Suspense>
  );
}
