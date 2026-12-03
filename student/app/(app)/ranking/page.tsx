import { redirect } from 'next/navigation';

export const metadata = { title: 'Ranking · Kixi' };

/** O ranking passou a ser o separador «Médias» da Turma; as ligações antigas continuam a funcionar. */
export default function RankingPage() {
  redirect('/turma?aba=medias');
}
