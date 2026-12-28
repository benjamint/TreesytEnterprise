import { StyleEditor } from '@/components/studio-styles';
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <StyleEditor id={(await params).id} />; }
