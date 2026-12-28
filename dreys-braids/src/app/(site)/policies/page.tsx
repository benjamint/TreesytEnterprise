import type { Metadata } from 'next';
import { Policies } from '@/components/policies';
export const metadata: Metadata = { title: 'Policies' };
export default function Page() { return <Policies />; }
