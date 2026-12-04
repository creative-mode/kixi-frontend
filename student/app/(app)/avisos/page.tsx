import { redirect } from 'next/navigation';

export const metadata = { title: 'Avisos · Kixi' };

/** Os avisos passaram a ser um separador das Notificações; as ligações antigas continuam a funcionar. */
export default function AvisosPage() {
  redirect('/notificacoes?aba=avisos');
}
