import 'server-only';

import { getFeed, getPost, type FeedPost } from './feed';
import { getRecommended } from './recommended';

/**
 * A publicação da página `/post/[id]`.
 *
 * O servidor responde por id (`GET /feed/posts/{id}`): da escola do aluno ou partilhada com todo o Kixi, 404 em qualquer outro
 * caso. Um servidor ainda sem essa rota também dá 404, e um id válido não pode ficar sem página por isso: nesse caso procura-se
 * nas primeiras páginas do feed da turma e do «Para ti», que é onde um clique do aluno nasceu.
 */
export async function findPost(id: number, classId: number | null): Promise<FeedPost | null> {
  const direct = await getPost(id);
  if (direct.ok) return direct.data;
  if (direct.status !== 404) return null;

  if (classId) {
    for (let page = 1; page <= 3; page += 1) {
      const feed = await getFeed(classId, page, 50);
      if (!feed.ok) break;
      const hit = feed.data.find((p) => p.id === id);
      if (hit) return hit;
      if (feed.data.length < 50) break;
    }
  }
  for (let page = 1; page <= 2; page += 1) {
    const rec = await getRecommended(page, 20);
    if (!rec.ok) break;
    const hit = rec.data.items.find((i) => i.post?.id === id)?.post;
    if (hit) return hit;
    if (!rec.data.hasMore) break;
  }
  return null;
}
