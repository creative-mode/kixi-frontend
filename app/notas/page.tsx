import { ClassworkPage } from '@/components/classwork/classwork-page';
import { GradesManager } from '@/components/classwork/grades-manager';

export const metadata = { title: 'Notas das turmas · Kixi Manager' };

export default function GradesPage() {
  return (
    <ClassworkPage title="Notas das turmas" description="Lance testes, trabalhos e participação, à turma toda de uma vez ou a cada aluno, cada um na sua cotação.">
      <GradesManager />
    </ClassworkPage>
  );
}
