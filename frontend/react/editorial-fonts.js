import displayBold from "../fonts/barlow-condensed-latin-700-normal.woff2";
import displayHeavy from "../fonts/barlow-condensed-latin-800-normal.woff2";
import mono from "../fonts/jetbrains-mono-latin-wght-normal.woff2";

export function registerEditorialFonts() {
  if (typeof FontFace !== "function" || !document.fonts) return;
  for (const [family, bytes, weight] of [
    ["Barlow Condensed", displayBold, "700"],
    ["Barlow Condensed", displayHeavy, "800"],
    ["JetBrains Mono", mono, "100 800"]
  ]) {
    const face = new FontFace(family, bytes, { weight, display: "swap" });
    document.fonts.add(face);
    void face.load().catch(() => document.fonts.delete(face));
  }
}
