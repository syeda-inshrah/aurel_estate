import "./globals.css";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";

// Self-hosted variable fonts (SIL Open Font License, via @fontsource-variable).
// next/font preloads them and generates size-adjusted fallbacks to avoid layout shift.
const display = localFont({
  src: "../../node_modules/@fontsource-variable/cormorant-garamond/files/cormorant-garamond-latin-wght-normal.woff2",
  weight: "300 700",
  variable: "--font-cormorant",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
});
const sans = localFont({
  src: "../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
  weight: "200 800",
  variable: "--font-manrope",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "Segoe UI", "sans-serif"],
});

export const metadata: Metadata = {
  title: { default: "Aurel Estates | Fictional demo by Axonvia", template: "%s | Aurel Estates demo" },
  description: "Exceptional spaces. Intelligent experiences. A fictional luxury real estate demonstration by Axonvia, with illustrative Texas homes only.",
  applicationName: "Aurel Estates (demo)",
  // Fictional demo: never index, never follow.
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = { themeColor: "#17251F", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-US" className={`${display.variable} ${sans.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
