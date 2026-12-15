import localFont from "next/font/local";

/**
 * Marketing typography.
 *
 * Everything is self-hosted, so the landing page makes no third-party font
 * requests and the build does not depend on Google Fonts being reachable.
 * Switzer comes from Fontshare (free licence); Instrument Serif is OFL.
 */

export const switzer = localFont({
  src: [
    { path: "../../../public/fonts/switzer-400.woff2", weight: "400", style: "normal" },
    { path: "../../../public/fonts/switzer-500.woff2", weight: "500", style: "normal" },
    { path: "../../../public/fonts/switzer-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-switzer",
  display: "swap",
  fallback: ["-apple-system", "BlinkMacSystemFont", "Segoe UI", "system-ui"],
});

export const instrumentSerif = localFont({
  src: [
    {
      path: "../../../public/fonts/instrument-serif-400.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../../public/fonts/instrument-serif-italic-400.woff2",
      weight: "400",
      style: "italic",
    },
  ],
  variable: "--font-instrument",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
});

export const marketingFontClass = `${switzer.variable} ${instrumentSerif.variable}`;
