'use client';
import { useStore } from '@/lib/store';
import { ButtonLink } from './ui';

export function Policies() {
  const policies = useStore((s) => s.settings.policies);
  return (
    <div className="wrap max-w-3xl pt-8 md:pt-14">
      <h1 className="text-4xl md:text-6xl">Before you book</h1>
      <dl className="mt-10 divide-y border-y">{policies.map((p) => <div key={p.title} className="grid gap-2 py-6 sm:grid-cols-[13rem_1fr]"><dt className="font-display text-xl font-semibold">{p.title}</dt><dd className="text-lg text-soft">{p.body}</dd></div>)}</dl>
      <ButtonLink href="/styles" className="mt-8">Browse styles</ButtonLink>
    </div>
  );
}
