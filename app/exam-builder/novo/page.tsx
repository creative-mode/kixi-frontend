import { NovoConstrutor } from '@/components/exam/novo/novo-construtor';
import { donationParam } from '@/lib/donations/model';

export const metadata = { title: 'Montar prova (novo) · Kixi Manager' };

export default async function Page({ searchParams }: { searchParams: Promise<{ importar?: string; donation?: string }> }) {
  const params = await searchParams;
  return <NovoConstrutor openImport={params.importar === '1'} donationId={donationParam(params.donation)} />;
}
