import { Policies } from '@/components/policies';
import { pageMeta } from '@/lib/meta';
export const generateMetadata = ({ params }: { params: Promise<{ lang: string }> }) => pageMeta(params, 'policies', '/policies');
export default function Page() { return <Policies />; }
