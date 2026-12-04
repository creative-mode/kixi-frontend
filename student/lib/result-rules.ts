/** The result screen's rules, with no server and no React, so `node --test` can reach
 *  them. Everything shown comes from `GET /simulations/{id}/result`: the screen adds
 *  nothing of its own, because a number the server did not compute is a number that
 *  can disagree with it (the criterion is "os números batem com os do servidor").
 *
 *  Two facts about the server shape what is here:
 *  - an open answer waits for a grade, so it can be PENDING_REVIEW with no score and
 *    no verdict. That is not a wrong answer and is never counted as one. Who grades
 *    depends on where it came from: a room exam (`examRoomId`) is reviewed by the
 *    teacher; a simulation (the student trains alone) is graded by the AI and that is
 *    final, with no human review;
 *  - the result only exists once the simulation is FINISHED (409 before), which is
 *    also what keeps the answer key out of the room. */

import { isItem, topNumber } from './question-number.ts';
import type { MathContentFields } from './shared/math-types.ts';
import { notaFinal } from './nota-da-simulacao.ts';

export interface ResultOption {
  id: number;
  optionLabel?: string | null;
  optionText: string;
  isCorrect?: boolean | null;
}

export interface ResultQuestion extends MathContentFields {
  questionId: number;
  number: number;
  text: string;
  /** Só numa alínea: a questão a que pertence, a letra e o enunciado comum (`parentText`). */
  parentId?: number | null;
  label?: string | null;
  parentText?: string | null;
  questionType?: string | null;
  maxScore?: number | null;
  correctOptionId?: number | null;
  modelAnswer?: string | null;
  selectedOptionId?: number | null;
  answerText?: string | null;
  scoreObtained?: number | null;
  isCorrect?: boolean | null;
  reviewStatus?: string | null;
  options?: ResultOption[];
  ocrConfidence?: number | null;
  /** A justificação da nota de uma dissertativa corrigida pelo SchoolOps. */
  feedback?: string | null;
  /** O que a IA disse de uma resposta aberta de uma prova de um plano do trimestre, corrigida no fluxo (kixi#542). */
  aiFeedback?: string | null;
  aiLevel?: string | null;
}

/** A observação a mostrar por baixo da nota: a do SchoolOps (simulações livres) ou a da IA (provas de um plano). */
export function observation(q: Pick<ResultQuestion, 'feedback' | 'aiFeedback'>): string | null {
  const text = (q.feedback ?? q.aiFeedback ?? '').trim();
  return text.length > 0 ? text : null;
}

export interface SimulationResult {
  simulationId: number;
  status?: string | null;
  finalScore?: number | null;
  correctAnswers?: number | null;
  totalQuestions?: number | null;
  pendingReviewCount?: number | null;
  /** PENDING, IN_PROGRESS, DONE ou FAILED (kixi#609): o estado da correção das abertas. */
  correctionStatus?: string | null;
  /** A sala de prova de onde veio a entrega; ausente (ou nulo) numa simulação livre. */
  examRoomId?: number | null;
  timeSpentSeconds?: number | null;
  questions?: ResultQuestion[];
}

export type Verdict = 'correct' | 'wrong' | 'pending' | 'blank';

/** What to say about one question. `isCorrect` null with a pending review is the
 *  teacher's to decide; null with no answer at all is a blank. */
export function verdict(q: ResultQuestion): Verdict {
  if ((q.reviewStatus ?? '').toUpperCase() === 'PENDING_REVIEW') return 'pending';
  if (q.isCorrect === true) return 'correct';
  const answered = q.selectedOptionId != null || (q.answerText ?? '').trim().length > 0;
  if (!answered) return 'blank';
  return q.isCorrect === false ? 'wrong' : 'pending';
}

/** O resultado de uma prova entregue que ainda não tem veredicto: sem nota final e com respostas por corrigir
 *  (p. ex. uma prova de sala antes de o professor a fechar, ou uma simulação enquanto a IA corrige). Não é «bom trabalho» nem «errado»: é «a aguardar». */
export function aguardaCorrecao(result: Pick<SimulationResult, 'finalScore' | 'questions'>): boolean {
  if (result.finalScore != null) return false;
  return (result.questions ?? []).some((q) => verdict(q) === 'pending');
}

/** Só uma prova de sala (com professor) tem revisão humana; uma simulação livre é corrigida pela IA. */
export function eProvaDeSala(result: Pick<SimulationResult, 'examRoomId'>): boolean {
  return result.examRoomId != null;
}

/** Há respostas abertas que o professor ainda não reviu numa PROVA DE SALA. Enquanto houver, a prova corrigida não se mostra ao
 *  aluno: nem a nota provisória, nem certas e erradas, nem a chave. Numa simulação nunca é o professor que se espera: ver
 *  {@link esperaDoResultado}. `deSala` pode vir de fora quando o resultado não diz a sala (um backend mais antigo). */
export function aguardaRevisao(result: Pick<SimulationResult, 'questions' | 'examRoomId'>, deSala: boolean = eProvaDeSala(result)): boolean {
  return deSala && (result.questions ?? []).some((q) => (q.reviewStatus ?? '').toUpperCase() === 'PENDING_REVIEW');
}

/** O que o aluno espera, para o ecrã de espera dizer só uma coisa:
 *  - `professor`: uma prova de sala com abertas por rever (a IA propõe, o professor decide);
 *  - `ia`: uma simulação cujas abertas a IA ainda está a corrigir (o resultado é final, sem professor);
 *  - `falha`: uma simulação cuja correção pela IA falhou: tenta-se de novo, nunca «fala com o professor»;
 *  - `null`: nada a esperar. */
export type EsperaDoResultado = 'professor' | 'ia' | 'falha';

export function esperaDoResultado(
  result: Pick<SimulationResult, 'finalScore' | 'questions' | 'examRoomId' | 'correctionStatus'>,
  deSala: boolean = eProvaDeSala(result),
): EsperaDoResultado | null {
  if (deSala) return aguardaRevisao(result, true) || aguardaCorrecao(result) ? 'professor' : null;
  const porCorrigir = (result.questions ?? []).some((q) => (q.reviewStatus ?? '').toUpperCase() === 'PENDING_REVIEW');
  if (!porCorrigir) return null;
  return (result.correctionStatus ?? '').toUpperCase() === 'FAILED' ? 'falha' : 'ia';
}

/** As certas sobre as questões já corrigidas: uma resposta por corrigir (dissertativa) não é «certa» nem entra no total. */
export function contagemDeCertas(questions: readonly ResultQuestion[] | undefined): { certas: number; corrigidas: number; porCorrigir: number } {
  const verdicts = (questions ?? []).map(verdict);
  const porCorrigir = verdicts.filter((v) => v === 'pending').length;
  return { certas: verdicts.filter((v) => v === 'correct').length, corrigidas: verdicts.length - porCorrigir, porCorrigir };
}

/** The questions in the order of the paper: the order the server sends (each alínea right after its question).
 *  Not sorted by `number`: for an alínea that number (301) only exists to be unique. */
export function inOrder(questions: ResultQuestion[] | undefined): ResultQuestion[] {
  return [...(questions ?? [])];
}

/** Se o ecrã deve mostrar o enunciado comum acima desta questão: só na primeira alínea de cada questão,
 *  para não o repetir em todas. */
export function showsContext(questions: readonly ResultQuestion[], index: number): boolean {
  const q = questions[index];
  if (!q?.parentText) return false;
  const previous = questions[index - 1];
  return !previous || !isItem(previous) || topNumber(previous.number) !== topNumber(q.number);
}

/** Questions the student should look at again: everything that is not right and not
 *  waiting for the teacher. */
export function toReview(questions: ResultQuestion[] | undefined): ResultQuestion[] {
  return inOrder(questions).filter((q) => {
    const v = verdict(q);
    return v === 'wrong' || v === 'blank';
  });
}

/**
 * What the student answered to each wrong question, for the tutor link.
 *
 * An objective answer is the text of the option they chose, not its letter: the tutor
 * reads the paper's options, and a letter means nothing without them. A question left
 * blank contributes nothing — there is no answer to explain. Open answers keep the
 * student's own words, since that is what has to be reviewed.
 *
 * Keyed by the **whole** question number. An alínea is stored under the number of its
 * parent (`301` → `3`), because that is the number the same link puts in `questoes`,
 * and the tutor's picker lists whole questions. Keying the raw number wrote an answer
 * the tutor would look up under a question it does not have, so the answer reached the
 * link and never reached the tutor. Several alíneas of one question are joined: the
 * wire takes one string, and all of them are what has to be reviewed.
 */
export function givenAnswers(questions: ResultQuestion[] | undefined): Map<number, string> {
  const parts = new Map<number, string[]>();
  for (const question of toReview(questions)) {
    const answer =
      (question.options?.find((option) => option.id === question.selectedOptionId)?.optionText ?? '').trim()
      || (question.answerText ?? '').trim();
    if (!answer) continue;
    const number = topNumber(question.number);
    parts.set(number, [...(parts.get(number) ?? []), answer]);
  }
  return new Map([...parts].map(([number, answers]) => [number, answers.join('\n')]));
}

/** `16,4`: the decimal the server computed, with the Portuguese comma. Null stays
 *  null — no score is not a zero. */
export function formatScore(score: number | null | undefined): string | null {
  if (score == null || !Number.isFinite(score)) return null;
  return String(Math.round(score * 100) / 100).replace('.', ',');
}

/** `52 min`, `1 h 05 min`, `45 s`. Null when the server did not say. */
export function formatDuration(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.round(seconds);
  if (total < 60) return `${total} s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

export interface AttemptScore {
  id: number;
  status?: string | null;
  finalScore?: number | null;
  /** kixi#609: uma tentativa por corrigir não entra na comparação (#791). */
  correctionStatus?: string | null;
}

export interface Comparison {
  previousScore: number;
  /** current - previous, to one decimal: scores are decimals and 16.4 - 14.2 must not
   *  show as 2.1999999999999993. */
  delta: number;
}

/** The attempt just before this one, among the student's finished ones with a score.
 *  An attempt in progress, cancelled, or never graded is not something to compare
 *  with, and a LATER attempt is not "previous". */
export function compareWithPrevious(
  currentId: number,
  currentScore: number | null | undefined,
  attempts: AttemptScore[],
): Comparison | null {
  if (currentScore == null) return null;
  // Só uma tentativa com nota final conta como comparação: a parcial de uma livre por
  // corrigir não é uma nota e faria a diferença mentir (#791).
  const previous = attempts
    .filter((a) => a.id < currentId && (a.status ?? '').toUpperCase() === 'FINISHED' && notaFinal(a) != null)
    .sort((a, b) => b.id - a.id)[0];
  const anterior = previous ? notaFinal(previous) : null;
  if (anterior == null) return null;
  return {
    previousScore: anterior,
    delta: Math.round((currentScore - anterior) * 10) / 10,
  };
}

/** `+2,2`, `-1,5`, `0`. */
export function formatDelta(delta: number): string {
  if (delta === 0) return '0';
  const text = String(Math.abs(delta)).replace('.', ',');
  return delta > 0 ? `+${text}` : `-${text}`;
}

/** The letter shown for an option: the one the paper gave, or A, B, C by position. */
export function optionTag(option: ResultOption, index: number): string {
  return option.optionLabel?.trim() || String.fromCharCode(65 + index);
}

/** Score breakdown for display: objective vs open questions, separating graded from pending. */
export interface ScoreBreakdownData {
  objectiveScore: number;
  /** Alguma objetiva já tem nota. Sem nenhuma (sala ainda aberta) a soma é 0 por falta de dados, não por nota. */
  objectiveGraded: boolean;
  objectiveMax: number;
  openScore: number;
  openMax: number;
  openPendingScore: number;
  openPendingMax: number;
  hasAiGraded: boolean;
  hasSchoolOpsGraded: boolean;
}

/** Calculate score breakdown from questions. Pure function, no server, no React. */
export function calculateScoreBreakdown(questions: ResultQuestion[] | undefined): ScoreBreakdownData {
  const qs = questions ?? [];
  const objectiveQuestions = qs.filter((q) => (q.options ?? []).length > 0);
  const openQuestions = qs.filter((q) => (q.options ?? []).length === 0);

  // Objective: always graded by answer key
  const objectiveScore = objectiveQuestions.reduce((sum, q) => sum + (q.scoreObtained ?? 0), 0);
  const objectiveMax = objectiveQuestions.reduce((sum, q) => sum + (q.maxScore ?? 0), 0);
  const objectiveGraded = objectiveQuestions.some((q) => q.scoreObtained != null);

  // Open questions: separate graded (IA or SchoolOps) from pending
  const gradedOpen = openQuestions.filter((q) => q.scoreObtained != null);
  const pendingOpen = openQuestions.filter((q) => q.scoreObtained == null);

  const openScore = gradedOpen.reduce((sum, q) => sum + (q.scoreObtained ?? 0), 0);
  const openMax = gradedOpen.reduce((sum, q) => sum + (q.maxScore ?? 0), 0);
  const openPendingScore = pendingOpen.reduce((sum, q) => sum + (q.scoreObtained ?? 0), 0);
  const openPendingMax = pendingOpen.reduce((sum, q) => sum + (q.maxScore ?? 0), 0);

  // Identification: conservative - only aiLevel means AI-graded (kixi#542 plan exams)
  // SchoolOps sets feedback but not aiLevel. TODO: backend should send gradedBy: 'IA' | 'SCHOOLOPS' | 'TEACHER'
  const hasAiGraded = openQuestions.some((q) => q.aiLevel != null);
  const hasSchoolOpsGraded = openQuestions.some((q) => q.feedback != null && q.aiLevel == null);

  return {
    objectiveScore,
    objectiveGraded,
    objectiveMax,
    openScore,
    openMax,
    openPendingScore,
    openPendingMax,
    hasAiGraded,
    hasSchoolOpsGraded,
  };
}

/**
 * Se o aluno pode partilhar o resultado com a turma, e se não, porquê (#789, hipótese 4).
 * O feed é da turma. O ecrã de resultado só sabe a turma pelo perfil, e quando o perfil
 * não carrega (falha transitória) o cartão de partilha desaparecia em silêncio, como se
 * o resultado se tivesse perdido. Agora diz-se o que falta.
 *  - `sem-nota`: nada para mostrar (por corrigir);
 *  - `sem-perfil`: não deu para confirmar a turma agora, recarregar resolve;
 *  - `sem-turma`: o perfil carregou e não tem turma (o layout manda o aluno para o onboarding).
 */
export type Partilha = 'pode' | 'sem-turma' | 'sem-perfil' | 'sem-nota';

export function partilha(
  classId: number | null | undefined,
  finalScore: number | null | undefined,
  perfilConhecido: boolean,
): Partilha {
  if (finalScore == null) return 'sem-nota';
  if (classId != null) return 'pode';
  return perfilConhecido ? 'sem-turma' : 'sem-perfil';
}
