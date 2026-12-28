import Link from 'next/link';
export default function NotFound() {
  return <main className="wrap grid min-h-dvh place-content-center text-center"><h1 className="text-4xl">This page doesn&apos;t exist</h1><Link href="/" className="mt-4 font-semibold text-wine underline underline-offset-4">Go to the home page</Link></main>;
}
