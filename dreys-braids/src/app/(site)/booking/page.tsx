import type { Metadata } from 'next';
import { FindBooking } from '@/components/booking-view';
export const metadata: Metadata = { title: 'Find my booking' };
export default function Page() { return <FindBooking />; }
