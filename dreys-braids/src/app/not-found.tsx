import Link from 'next/link';

const link = 'font-semibold text-wine underline underline-offset-4';

/** Shown outside either language, so it speaks both. */
export default function NotFound() {
  return (
    <main className="wrap grid min-h-dvh place-content-center gap-8 text-center">
      <div><h1 className="text-3xl">This page doesn&apos;t exist</h1><Link href="/" className={link}>Go to the home page</Link></div>
      <div lang="hu"><h2 className="text-3xl">Ez az oldal nem létezik</h2><Link href="/hu" className={link}>Vissza a kezdőlapra</Link></div>
    </main>
  );
}
