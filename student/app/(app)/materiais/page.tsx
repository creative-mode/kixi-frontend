import { Column, Page, PageHeader } from '@/components/page';
import { EmptyState, ErrorState } from '@/components/states';
import { MateriaisList, MateriaisTabs, NotasList } from '@/components/materiais-view';
import { getMyGrades, getMyMaterials } from '@/lib/classwork';

export const metadata = { title: 'Materiais · Kixi' };

/** O que os professores deram ao aluno: materiais (da turma ou só dele) e notas, cada uma na sua cotação. */
export default async function MateriaisPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba } = await searchParams;
  const active = aba === 'notas' ? 'notas' : 'materiais';
  const [materials, grades] = await Promise.all([getMyMaterials(), getMyGrades()]);

  const body = active === 'materiais'
    ? !materials.ok ? <ErrorState title="Não foi possível carregar os materiais" message={materials.message} />
      : materials.data.length === 0 ? <EmptyState title="Ainda não há materiais" message="Quando um professor partilhar fichas, links ou apontamentos contigo, aparecem aqui." />
      : <MateriaisList materials={materials.data} />
    : !grades.ok ? <ErrorState title="Não foi possível carregar as notas" message={grades.message} />
      : grades.data.length === 0 ? <EmptyState title="Ainda não há notas" message="As notas que os professores te derem em testes e trabalhos aparecem aqui." />
      : <NotasList grades={grades.data} />;

  return (
    <Page>
      <Column>
        <PageHeader title="Materiais" description="O que os teus professores partilharam e as notas que te deram." back="/turma" />
        <MateriaisTabs active={active} materials={materials.ok ? materials.data.length : 0} grades={grades.ok ? grades.data.length : 0} />
        {body}
      </Column>
    </Page>
  );
}
