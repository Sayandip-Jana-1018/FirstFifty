import type { Metadata } from "next";
import { GlassLab } from "./GlassLab";

export const metadata: Metadata = {
  title: "Glass lab",
  description: "Internal: the LiquidWorld and glass components, for calibration.",
  robots: { index: false, follow: false },
};

/** Internal calibration page for Liquid Glass 2.0 (packages/glass-web). Not linked from the site. */
export default function GlassLabPage() {
  return <GlassLab />;
}
