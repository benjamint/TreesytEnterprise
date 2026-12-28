import { FindBooking } from '@/components/booking-view';
import { pageMeta } from '@/lib/meta';
export const generateMetadata = ({ params }: { params: Promise<{ lang: string }> }) => pageMeta(params, 'find', '/booking');
export default function Page() { return <FindBooking />; }
