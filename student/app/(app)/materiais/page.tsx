import { Column, Page, PageHeader } from '@/components/page';
import { EmptyState, ErrorState } from '@/components/states';
import { MateriaisList } from '@/components/materiais-view';
import { getMyMaterials } from '@/lib/classwork';

export const metadata = { title: 'Materiais · Kixi' };

/** O que os professores partilharam com o aluno: materiais, da turma ou só dele. */
export default async function MateriaisPage() {
  const materials = await getMyMaterials();

  return (
    <Page>
      <Column>
        <PageHeader title="Materiais" description="O que os teus professores partilharam contigo." back="/turma" />
        {!materials.ok ? <ErrorState title="Não foi possível carregar os materiais" message={materials.message} />
          : materials.data.length === 0 ? <EmptyState title="Ainda não há materiais" message="Quando um professor partilhar fichas, links ou apontamentos contigo, aparecem aqui." />
          : <MateriaisList materials={materials.data} />}
      </Column>
    </Page>
  );
}
