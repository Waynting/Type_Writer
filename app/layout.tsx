import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

/* Geist powers the shadcn chrome (tuning panel / HUD). The paper itself uses
   system CJK faces (Songti / PingFang / Kaiti) picked in lib/config.ts, so
   中文 renders without bundling a heavy web font. */
const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const OG_DESC =
  "在標準 A4 紙上打字的網頁打字機，支援中英文輸入。 A web typewriter on an A4 sheet — Chinese & English input.";
const OG_IMAGE = {
  url: "/image.png",
  width: 940,
  height: 442,
  alt: "打字機 Typewriter — Type Writer Simulator",
};

export const metadata: Metadata = {
  // Resolves relative OG image paths to absolute URLs for crawlers.
  // Override via NEXT_PUBLIC_SITE_URL when deploying to a real domain.
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  ),
  // Tab title — kept short.
  title: "打字機 · Typewriter",
  // SEO description — bilingual (中文 / English).
  description:
    "在標準 A4 紙上打字的網頁打字機，支援中英文輸入，按 Enter 或對鏡頭揮手換行。 A web typewriter on an A4 sheet — types Chinese & English; press Enter (or wave at your camera) to return the carriage.",
  openGraph: {
    title: "打字機 · Typewriter",
    description: OG_DESC,
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "打字機 · Typewriter",
    description: OG_DESC,
    images: [OG_IMAGE.url],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-Hant"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="h-full overflow-hidden">{children}</body>
    </html>
  );
}
