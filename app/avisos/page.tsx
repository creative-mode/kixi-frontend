import { getCurrentUser } from '@/lib/auth.server';
import { NoticesView } from '@/components/notices/notices-view';

export const metadata = { title: 'Avisos · Kixi Manager' };

export default async function NoticesPage() {
  const roles = (await getCurrentUser())?.roles ?? [];
  const manage = roles.includes('ADMIN') || roles.includes('COORDINATOR');
  const receive = roles.includes('TEACHER');
  return <NoticesView manage={manage} receive={receive} />;
}
