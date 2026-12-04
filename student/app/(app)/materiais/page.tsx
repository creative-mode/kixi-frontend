import { redirect } from 'next/navigation';

export const metadata = { title: 'Materiais · Kixi' };

/** Os materiais passaram a ser um separador da Turma; as ligações antigas continuam a funcionar. */
export default function MateriaisPage() {
  redirect('/turma?aba=materiais');
}
