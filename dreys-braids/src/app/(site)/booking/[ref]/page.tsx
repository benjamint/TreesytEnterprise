import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingView } from '@/components/booking-view';
import { Loading } from '@/components/ui';
export const metadata: Metadata = { title: 'Your booking', robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ ref: string }> }) {
  return <Suspense fallback={<Loading />}><BookingView refCode={(await params).ref} /></Suspense>;
}
