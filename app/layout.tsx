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

export const metadata: Metadata = {
  title: "打字機 Typewriter — A4 中文打字機",
  description:
    "在一張標準 A4 紙上由上而下、由左至右打字（支援中文輸入、可換字體），揮手或按 Enter 換行。",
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
