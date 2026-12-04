/** As regras do feed «Para ti» que não precisam de rede nem de React, para `node --test` chegar a elas. */
import { storyKey } from './share-rules.ts';

export interface StatementSuggestion {
  id: number;
  title: string | null;
  examType: string | null;
  subject: string | null;
  schoolName: string | null;
  /** `IN_PROGRESS`, `FINISHED` ou null: o que o aluno já fez com este enunciado. */
  myStatus: 'IN_PROGRESS' | 'FINISHED' | null;
  /** Tentativas nas últimas duas semanas. */
  recentAttempts: number;
}

/** A chave de um item: o mesmo post ou enunciado nunca aparece duas vezes, mesmo que duas páginas se sobreponham. */
export function itemKey(item: { kind: string; post?: { id: number } | null; statement?: { id: number } | null }): string {
  return item.kind === 'post' ? `p${item.post?.id}` : `s${item.statement?.id}`;
}

/**
 * Junta páginas sem repetir: fica a primeira cópia, na ordem em que apareceu. Um original e as partilhas que o levam
 * (kixi#700) são a mesma história: só aparece a primeira, nunca o original e a partilha lado a lado.
 */
export function mergeRecommended<T extends { kind: string; post?: { id: number; sharedPost?: { id: number } | null; type?: string } | null; statement?: { id: number } | null }>(...pages: T[][]): T[] {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const page of pages) {
    for (const item of page) {
      const key = storyKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
}

/** O que o cartão de um enunciado diz sobre ele, sem inventar nada: disciplina, tipo e escola, pela ordem em que ajudam a escolher. */
export function statementMeta(s: Pick<StatementSuggestion, 'examType' | 'subject' | 'schoolName'>): string {
  return [s.subject, s.examType, s.schoolName].map((x) => x?.trim()).filter(Boolean).join(' · ');
}

/** O texto do botão: retomar o que está a meio, refazer o que já está feito, ver o resto. */
export function statementAction(s: Pick<StatementSuggestion, 'myStatus'>): string {
  return s.myStatus === 'IN_PROGRESS' ? 'Retomar' : s.myStatus === 'FINISHED' ? 'Tentar de novo' : 'Ver a prova';
}

/** As tentativas recentes, em palavras; vazio quando ninguém tentou (não se mostra «0 tentativas»). */
export function attemptsLabel(n: number): string | null {
  if (!Number.isFinite(n) || n < 1) return null;
  return n === 1 ? '1 tentativa nas últimas duas semanas' : `${n} tentativas nas últimas duas semanas`;
}

/** Quantos itens do algoritmo entre duas publicações recentes da turma. */
export const MIX_EVERY = 2;

/**
 * O feed do início: as publicações do próprio aluno primeiro (o servidor nunca as recomenda), depois o «Para ti» com as
 * publicações recentes da turma intercaladas (uma a cada {@link MIX_EVERY} itens), para o aluno ver sempre o que os colegas
 * acabaram de partilhar. Sem repetir: um post que o algoritmo já trouxe não volta. A ordem é determinística.
 */
export function mixFeeds<T extends { kind: string; post?: { id: number; authorAccountId: number; sharedPost?: { id: number } | null; type?: string } | null; statement?: { id: number } | null }>(
  recommended: T[],
  classPosts: T[],
  myAccountId: number | null,
): T[] {
  const taken = new Set(recommended.map(itemKey));
  const mine = classPosts.filter((i) => i.post?.authorAccountId === myAccountId && !taken.has(itemKey(i)));
  const others = classPosts.filter((i) => i.post?.authorAccountId !== myAccountId && !taken.has(itemKey(i)));
  const mixed: T[] = [];
  let next = 0;
  recommended.forEach((item, i) => {
    mixed.push(item);
    if ((i + 1) % MIX_EVERY === 0 && next < others.length) mixed.push(others[next++]);
  });
  return mergeRecommended(mine, mixed, others.slice(next));
}
