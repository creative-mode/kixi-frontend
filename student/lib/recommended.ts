import 'server-only';

import { apiGet, type Result } from './api';
import type { FeedPost } from './feed';
import type { StatementSuggestion } from './recommended-rules';

/** Uma entrada do feed «Para ti» (`GET /feed/recommended`). `kind` decide qual dos dois vem preenchido. */
export type RecommendedItem =
  | { kind: 'post'; reason: string; canComment: boolean; post: FeedPost; statement: null }
  | { kind: 'statement_suggestion'; reason: string; canComment: false; post: null; statement: StatementSuggestion };

export interface RecommendedPage {
  items: RecommendedItem[];
  page: number;
  size: number;
  hasMore: boolean;
}

/** Quantos itens cabem numa página do «Para ti». */
export const RECOMMENDED_PAGE_SIZE = 10;

/** A página `page` (a partir de 1) do feed recomendado. Funciona com ou sem escola: o servidor decide o que o aluno pode ver. */
export async function getRecommended(page = 1, size = RECOMMENDED_PAGE_SIZE): Promise<Result<RecommendedPage>> {
  return apiGet<RecommendedPage>('/feed/recommended', { page, size });
}
