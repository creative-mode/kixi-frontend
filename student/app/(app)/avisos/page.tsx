import { RefreshError } from '@/components/refresh-error';
import { AvisoCard } from '@/components/aviso-card';
import { MarcarAvisos } from '@/components/marcar-avisos';
import { getMyNotices } from '@/lib/notices';
import { sortNotices } from '@/lib/notice-rules';

export const metadata = { title: 'Avisos · Kixi' };

/** Os avisos que a escola dirige aos alunos (e à turma/curso/classe do aluno): o servidor só devolve o que é teu. */
export default async function AvisosPage() {
  const result = await getMyNotices();
  if (!result.ok) {
    return <div className="px-4 pt-7"><RefreshError title="Não foi possível carregar os avisos" message="O servidor não respondeu a tempo. Tenta de novo." /></div>;
  }
  const items = sortNotices(result.data.items);
  return (
    <div className="flex min-w-0 flex-col gap-3 px-4 pt-3 pb-28 md:px-0 md:pt-7 md:pb-12">
      <div className="flex items-baseline justify-between">
        <h1 className="m-0 text-[26px] font-extrabold tracking-[-0.02em]">Avisos</h1>
        <MarcarAvisos disabled={result.data.unread === 0} />
      </div>
      {items.length === 0 && <p className="mt-3 text-[15px] text-muted-foreground">A tua escola não tem avisos por agora.</p>}
      {items.map((n) => <AvisoCard key={n.id} notice={n} />)}
    </div>
  );
}
