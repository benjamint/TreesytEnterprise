'use client';
import { Button } from '@/components/ui';

/** Shown outside either language, so it speaks both. */
export default function ErrorPage() {
  return (
    <main className="wrap grid min-h-dvh place-content-center justify-items-center gap-6 text-center">
      <h1 className="text-3xl">We can&apos;t load this right now</h1>
      <h2 lang="hu" className="text-3xl">Ez most nem tölthető be</h2>
      <Button onClick={() => window.location.reload()}>Try again / <span lang="hu">Újra</span></Button>
    </main>
  );
}
