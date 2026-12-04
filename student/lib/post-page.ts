import 'server-only';

import { getPost, type FeedPost } from './feed';

/**
 * A publicação da página `/post/[id]`, lida por id (`GET /feed/posts/{id}`): da escola do aluno ou partilhada com todo o
 * Kixi; 404 em qualquer outro caso, e o original de uma partilha chega no próprio `sharedPost`.
 */
export async function findPost(id: number): Promise<FeedPost | null> {
  const r = await getPost(id);
  return r.ok ? r.data : null;
}
