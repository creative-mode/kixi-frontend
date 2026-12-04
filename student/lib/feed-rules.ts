import { safePhoto } from './profile.ts';
import { PASS_RATIO } from './folha-do-resultado.ts';

/** Regras de apresentação do feed (#120/#30), sem servidor e sem React.
 *
 *  O backend devolve só `authorAccountId` nas publicações. O nome e a foto vêm do perfil
 *  público da conta (`/profiles/accounts/{id}`, ver `loadAuthors` em feed.ts); quando esse
 *  perfil não responde, a publicação fica "Colega", sem inventar nenhum nome. */

/** Quem publicou, tal como o perfil público o mostra. */
export interface FeedAuthor {
  name: string;
  photo: string | null;
  verified: boolean;
}

export interface AuthorView {
  /** O nome a mostrar: "Tu" para o próprio, o nome do perfil, ou "Colega" sem perfil. */
  name: string;
  photo: string | null;
  mine: boolean;
  verified: boolean;
  /** Publicou na mesma turma do aluno com sessão (e não é o próprio). */
  classmate: boolean;
}

/**
 * Quem pôs o perfil como privado não é identificado por inteiro no feed: fica o primeiro nome e a
 * inicial do último ("Beatriz C."), o mesmo critério que o backend usa nos comentários.
 * A escolha de privacidade da pessoa pesa mais do que a vontade de pôr nomes nas publicações.
 *
 * A foto, essa, não se esconde: o próprio perfil mostra «só o nome e a foto» a quem o vê restrito, e
 * o backend devolve-a nesse caso. Escondê-la só no feed deixava a mesma pessoa com foto no perfil e
 * com iniciais nas publicações, nos amigos e nos comentários.
 */
export function maskName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

export const CLASSMATE_LABEL = 'Colega de turma';

/** Junta a publicação, o perfil do autor (se o houver) e a turma de quem está a ver. */
export function authorView(
  post: { authorAccountId: number; classId: number },
  myAccountId: number | null,
  author: FeedAuthor | null | undefined,
  myClassId: number | null,
  me: { name: string; photo: string | null },
): AuthorView {
  if (myAccountId != null && post.authorAccountId === myAccountId) {
    return { name: me.name || 'Tu', photo: me.photo, mine: true, verified: false, classmate: false };
  }
  return {
    name: author?.name?.trim() || 'Colega',
    photo: author?.photo ?? null,
    mine: false,
    verified: author?.verified ?? false,
    classmate: myClassId != null && post.classId === myClassId,
  };
}

export const POST_TYPE_LABEL: Record<string, string> = {
  doubt: 'Dúvida',
  topic: 'Tema',
  exam: 'Prova',
  milestone: 'Marco',
  simulation: 'Prova simulada',
  study_card: 'Cartão de estudo',
  solution: 'Resolução',
  challenge: 'Desafio',
  share: 'Partilhou',
  quote: 'Partilhou com comentário',
};

export function postTypeLabel(type: string): string {
  return POST_TYPE_LABEL[type] ?? type;
}

/** Quem escreveu um comentário: "Tu" é o próprio aluno (mesmo sem nome no perfil),
 *  os outros são o nome mascarado que o backend devolveu, e quem não tem perfil
 *  fica "Colega" - o mesmo rótulo de quem não tem nome, sem inventar nenhum. */
export function commentAuthorLabel(displayName: string | null | undefined, mine: boolean): string {
  if (mine) return 'Tu';
  return displayName?.trim() ? displayName : 'Colega';
}

/** Uma publicação só se envia depois de 5 caracteres (o mínimo que o backend aceita,
 *  @Size(min = 5)) - mostrar isto antes do 400 poupa uma viagem ao servidor para dizer
 *  o que o próprio formulário já sabe. */
export const MIN_POST_LENGTH = 5;
export const MAX_POST_LENGTH = 2000;

export function canPublish(content: string): boolean {
  const length = content.trim().length;
  return length >= MIN_POST_LENGTH && length <= MAX_POST_LENGTH;
}

/** A etiqueta sobre o texto que o aluno escreve a acompanhar o cartão do resultado. */
export const REFLECTION_LABEL = 'Reflexão';

/** A reflexão que acompanha um resultado é opcional, mas se existir respeita o mesmo limite. */
export function canPublishReflection(content: string): boolean {
  return content.trim().length <= MAX_POST_LENGTH;
}

/** A turma como o aluno a lê: «12.ª B» a partir do `grade` e do `code` do /me.
 *  O código pode já trazer a classe por extenso («12.ª B»), e nesse caso não se
 *  acrescenta nada; sem `grade`, fica o código como veio. */
export function classDisplayName(grade: number | null | undefined, code: string | null | undefined): string | null {
  const trimmed = code?.trim();
  if (trimmed && trimmed.includes('ª')) return trimmed;
  if (grade == null) return trimmed || null;
  if (!trimmed) return `${grade}.ª`;
  const tail = trimmed.startsWith(String(grade))
    ? trimmed.slice(String(grade).length).replace(/^[\s.\-–—]+/, '')
    : trimmed;
  return `${grade}.ª${tail ? ` ${tail}` : ''}`;
}

/** «Visível para a turma 12.ª B (31 colegas)». O número vem do `totalStudents`
 *  do ranking de turma, que inclui o próprio aluno; os colegas são os restantes.
 *  Sem contagem (ranking indisponível), a frase fica sem parênteses em vez de
 *  inventar um número. */
export function classAudienceLabel(
  grade: number | null | undefined,
  code: string | null | undefined,
  classmates: number | null | undefined,
): string {
  const klass = classDisplayName(grade, code);
  const peers = classmates != null && classmates > 0
    ? ` (${classmates} ${classmates === 1 ? 'colega' : 'colegas'})`
    : '';
  return `Visível para a turma${klass ? ` ${klass}` : ''}${peers}`;
}

/** O cartão que a pré-visualização mostra quando o aluno desliga «Mostrar a nota»:
 *  os números saem do objecto, por isso não podem escapar para o HTML. O tempo e o
 *  cabeçalho da prova ficam, como no feed de quem não é o autor (kixi#612). */
export function cardWithoutScore<T extends {
  finalScore: number | null;
  maxScore: number | null;
  correctAnswers: number | null;
  totalQuestions: number | null;
}>(card: T): T & { scoreHidden: true } {
  return { ...card, finalScore: null, maxScore: null, correctAnswers: null, totalQuestions: null, scoreHidden: true };
}

/** Quantas respostas abertas ainda faltam corrigir (kixi#788). Zero, ausente ou um
 *  número inválido valem «sem correção pendente»; um valor negativo nunca é uma
 *  contagem. Enquanto for maior do que zero, o cartão não mostra a nota parcial
 *  como final: diz «A corrigir» até a nota definitiva chegar. */
export function pendingReviews(card: { pendingReviewCount?: number | null }): number {
  const count = card.pendingReviewCount;
  return typeof count === 'number' && Number.isFinite(count) && count > 0 ? Math.trunc(count) : 0;
}

/** Nota em percentagem da cotação total, ou null quando falta um dos números (ou a cotação é 0). */
export function scorePercent(score: number | null | undefined, max: number | null | undefined): number | null {
  if (score == null || max == null || max <= 0) return null;
  return Math.round((score / max) * 100);
}

/** Abaixo de metade da cotação a nota é negativa (10 em 20): a mesma fasquia do
 *  carimbo da folha (`PASS_RATIO` em `folha-do-resultado`), para os dois nunca discordarem. Null sem cotação. */
export function scorePassed(score: number | null | undefined, max: number | null | undefined): boolean | null {
  if (score == null || max == null || max <= 0) return null;
  return score / max >= PASS_RATIO;
}

/** A linha de identificação da prova no cartão do feed («12ª Classe / Teste –
 *  Programação · 30 min · Ano letivo 2026/2027»): só com o que o instantâneo
 *  trouxe, sem inventar o que um backend antigo não enviou (#602). */
export function simulationHeadline(card: {
  grade?: string | null;
  paperKind?: string | null;
  subject?: string | null;
  durationMinutes?: number | null;
  schoolYear?: string | null;
  variant?: string | null;
}): string | null {
  const title = [card.paperKind, card.subject].filter((s) => s?.trim()).join(' – ');
  const head = [
    card.grade?.trim() ? `${card.grade.trim()}${title ? ` / ${title}` : ''}` : title || '',
    card.durationMinutes != null ? `${card.durationMinutes} min` : '',
    card.variant?.trim() ? `Série ${card.variant.trim()}` : '',
    card.schoolYear?.trim() ? `Ano letivo ${card.schoolYear.trim()}` : '',
  ].filter(Boolean).join(' · ');
  return head || null;
}

/** O que o perfil de uma pessoa (`GET /profiles/accounts/{id}`) dá ao feed: nome abreviado se for restrito, foto sempre. */
export function authorOfPerson(person: { displayName: string; photo: string | null; restricted: boolean; verified: boolean }): FeedAuthor {
  return {
    name: person.restricted ? maskName(person.displayName) : person.displayName,
    photo: safePhoto(person.photo),
    verified: person.restricted ? false : person.verified,
  };
}
