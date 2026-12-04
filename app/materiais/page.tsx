import { ClassworkPage } from '@/components/classwork/classwork-page';
import { MaterialsManager } from '@/components/classwork/materials-manager';

export const metadata = { title: 'Materiais · Kixi Manager' };

export default function MaterialsPage() {
  return (
    <ClassworkPage title="Materiais">
      <MaterialsManager />
    </ClassworkPage>
  );
}
