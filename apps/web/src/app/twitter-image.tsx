import { ogSize, renderOgImage } from "@/lib/og-image";

export const alt = "Mavcue — onboarding that proves activation";
export const size = ogSize;
export const contentType = "image/png";

export default function Image() {
  return renderOgImage();
}
