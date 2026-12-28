import { Suspense } from 'react';
import { BookingFlow } from '@/components/booking-flow';
import { Loading } from '@/components/ui';
import { pageMeta } from '@/lib/meta';
export const generateMetadata = ({ params }: { params: Promise<{ lang: string }> }) => pageMeta(params, 'book', '/book');
export default function Page() { return <Suspense fallback={<Loading />}><BookingFlow /></Suspense>; }
