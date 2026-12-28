import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingFlow } from '@/components/booking-flow';
import { Loading } from '@/components/ui';
export const metadata: Metadata = { title: 'Book' };
export default function Page() { return <Suspense fallback={<Loading />}><BookingFlow /></Suspense>; }
