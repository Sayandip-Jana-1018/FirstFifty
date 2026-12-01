import type { Metadata } from "next";
import { Suspense } from "react";
import { ChaptersLab } from "./ChaptersLab";

export const metadata: Metadata = {
  title: "Chapters lab",
  description: "Internal: hero v2 chapters 6-10 on a fake scroll clock.",
  robots: { index: false, follow: false },
};

/** Internal harness for the product chapters (c6-c10). Not linked from the site. */
export default function ChaptersLabPage() {
  return (
    <main>
      <h1 className="sr-only">Chapters lab</h1>
      <Suspense fallback={null}>
        <ChaptersLab />
      </Suspense>
    </main>
  );
}
