# 打字機 Typewriter — A4 中文打字機

A typewriter simulator that writes on a **standard A4 sheet (210 × 297 mm)**.
Type 由左至右 within a line and 由上而下 down the page; **wave at your webcam**
or press **Enter** for a carriage return. Built with Next.js + Web Audio (no
sound assets) + MediaPipe hand tracking.

### Features
- **支援中文 (CJK input)** — a hidden input captures IME composition
  (注音/拼音); the in-progress reading shows as a dim underlined preview at the
  caret and commits as full-width glyphs. Mixed CJK/Latin lines measure
  correctly because the browser lays out each line.
- **標準 A4 紙** — a warm sheet centred on a wooden desk; lines fill top→down,
  the right-margin bell rings and blocks at `OVERFLOW_WIDTH_FRACTION` until you
  return. Paper logic referenced from `vibe-text`.
- **可改字體** — pick 打字機 / 宋體 / 黑體 / 楷體 plus font size & line height
  live in the tuning panel (top-right ⚙), no reload.
- Typewriter clack / bell / blocked-key audio, plus webcam **wave-to-return**.

> `vibe-text/` in this folder is a local **reference copy** (its own git repo);
> it is git-ignored and excluded from the build.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
