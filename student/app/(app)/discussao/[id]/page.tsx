import { permanentRedirect } from 'next/navigation';

export const metadata = { title: 'Discussão · Kixi' };

/** O endereço antigo de uma pergunta da turma: a conversa vive agora em `/post/[id]`. Os links já partilhados continuam a abrir. */
export default async function DiscussaoPage({ params }: { params: Promise<{ id: string }> }) {
  permanentRedirect(`/post/${encodeURIComponent((await params).id)}`);
}
