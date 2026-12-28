import { Privacy } from '@/components/policies';
import { pageMeta } from '@/lib/meta';
export const generateMetadata = ({ params }: { params: Promise<{ lang: string }> }) => pageMeta(params, 'privacy', '/privacy');
export default function Page() { return <Privacy />; }
