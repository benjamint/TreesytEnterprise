import { Suspense } from 'react';
import { BookingView } from '@/components/booking-view';
import { Loading } from '@/components/ui';
import { pageMeta } from '@/lib/meta';
export const generateMetadata = ({ params }: { params: Promise<{ lang: string }> }) => pageMeta(params, 'booking');
export default async function Page({ params }: { params: Promise<{ ref: string }> }) {
  return <Suspense fallback={<Loading />}><BookingView refCode={(await params).ref} /></Suspense>;
}
