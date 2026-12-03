import { CountUp } from '@/components/count-up';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Award, Check, MessageCircle, X } from 'lucide-react';
import { FireEventOnce } from '@/components/analytics/fire-event-once';
import { ClearExamLocal } from '@/components/clear-exam-local';
import { Column, Page, PageHeader } from '@/components/page';
import { PublishResult } from '@/components/publish-result';
import { RefazerSimulacao } from '@/components/refazer-simulacao';
import { ErrorState } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { getMe } from '@/lib/me';
import { entrarUrl } from '@/lib/guard';
import { getResultView } from '@/lib/result';
import { getCommunityStats } from '@/lib/community';
import { badgesUnlockedIn, gradeReading } from '@/lib/result-motivation';
import { getBadges, getStats } from '@/lib/stats';
import { getLeaderboard } from '@/lib/ranking';
import { CorrecaoEmCurso } from '@/components/correcao-em-curso';
import { abertasDaProva } from '@/lib/correcao-previsao';
import { listInvitations } from '@/lib/exam-room';
import { comCorrecao, eSimulacaoLivre, escalaDaNota, notaNaCotacao, notaProvisoria } from '@/lib/schoolops/correcao-rules';
import { correcaoDaSimulacaoComId, consultarEstadoCorrecao, correcaoLigada, correcaoSimulada } from '@/lib/schoolops/correcao';
import { getQuestionImagesBatch, getStatementFull, loadPaperMeta } from '@/lib/exam';
import { FolhaDaProva } from '@/components/folha-da-prova';
import { MathText } from '@/lib/shared/math-text';
import { PedirRevisaoButton } from '@/components/pedir-revisao';
import { ScoreBreakdown } from '@/components/score-breakdown';
import { answersOf, marksOf, paperQuestions, stampOf } from '@/lib/folha-do-resultado';
import {
  formatDelta,
  formatDuration,
  aguardaCorrecao,
  aguardaRevisao,
  contagemDeCertas,
  formatScore,
  givenAnswers,
  inOrder,
  observation,
  optionTag,
  partilha,
  verdict,
  type ResultQuestion,
  showsContext,
  toReview,
  type Verdict,
  calculateScoreBreakdown,
  type ScoreBreakdownData,
} from '@/lib/result-rules';
import { displayNumber, topNumber, wholeNumbers } from '@/lib/question-number';
import { wrongAnswersParam } from '@/lib/tutor-rules';

export const metadata = { title: 'Resultado · Kixi' };

const VERDICT: Record<Verdict, { label: string; variant: 'success' | 'destructive' | 'warning' | 'secondary' }> = {
  correct: { label: 'Certa', variant: 'success' },
  wrong: { label: 'Errada', variant: 'destructive' },
  pending: { label: 'Por corrigir', variant: 'warning' },
  blank: { label: 'Sem resposta', variant: 'secondary' },
};

function Review({ question, context, simulationId }: { question: ResultQuestion; context: boolean; simulationId: number }) {
  const v = verdict(question);
  const options = question.options ?? [];
  const shown = displayNumber(question);
  const isAiGraded = question.aiLevel != null;
  const aiLevelLabel = question.aiLevel ? { TOTAL: 'Resposta completa', PARCIAL: 'Resposta parcial', MINIMA: 'Resposta mínima', NULA: 'Sem pontuação' }[question.aiLevel] : null;
  // TODO: aiConfidence deve vir do backend (campo aiConfidence no QuestionResult).
  // Actualmente question.confidence é confiança do OCR (MathContentFields), não da IA.
  // Não apresentar confiança até o backend a disponibilizar.
  // const aiConfidence = question.aiConfidence != null ? Math.round(question.aiConfidence * 100) : null;
  return (
    <li className="grid gap-3 px-5 py-4">
      {context && question.parentText ? (
        // O enunciado comum da questão com alíneas, uma vez, acima da primeira alínea.
        <div className="grid gap-1 rounded-lg border border-dashed bg-secondary/60 px-4 py-3">
          <p className="text-xs font-semibold text-muted-foreground">Questão {topNumber(question.number)}</p>
          <p className="text-sm leading-relaxed"><MathText text={question.parentText} /></p>
        </div>
      ) : null}
      <div className="flex items-start gap-3">
        <span className="grid min-w-[34px] shrink-0 place-items-center rounded-md bg-secondary px-1.5 py-1.5 text-[13px] font-bold">
          {shown}
        </span>
        <p className="min-w-0 flex-1 text-sm leading-snug font-semibold"><MathText text={question.text} formulas={question.formulas} blocks={question.blocks} /></p>
        <Badge variant={VERDICT[v].variant}>{VERDICT[v].label}</Badge>
      </div>

      {options.length > 0 ? (
        <ul className="grid gap-1.5 pl-[46px]" aria-label={`Alternativas da questão ${shown}`}>
          {options.map((option, i) => {
            const chosen = option.id === question.selectedOptionId;
            const right = option.id === question.correctOptionId;
            return (
              <li
                key={option.id}
                className={
                  'flex items-center gap-2.5 rounded-md border px-3 py-2 text-sm ' +
                  (right ? 'border-success/50 bg-success-soft' : chosen ? (v === 'pending' ? 'border-primary/40 bg-secondary/60' : 'border-destructive/50 bg-danger-soft') : '')
                }
              >
                <span className="font-bold">{optionTag(option, i)}</span>
                <span className="min-w-0 flex-1">{option.optionText}</span>
                {/* Texto e não só cor: quem não distingue cores tem de saber qual era a certa. */}
                {right && <span className="inline-flex items-center gap-1 text-xs font-semibold text-success"><Check className="size-3.5" aria-hidden />Resposta certa</span>}
                {chosen && !right && v === 'pending' && <span className="text-xs font-semibold text-muted-foreground">A tua resposta</span>}
                {chosen && !right && v !== 'pending' && <span className="inline-flex items-center gap-1 text-xs font-semibold text-destructive"><X className="size-3.5" aria-hidden />A tua resposta</span>}
                {chosen && right && <span className="text-xs text-muted-foreground">(a tua)</span>}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="grid gap-1.5 pl-[46px] text-sm">
          <p><span className="text-muted-foreground">A tua resposta: </span>{question.answerText?.trim() || 'Sem resposta'}</p>
          {question.modelAnswer && <p><span className="text-muted-foreground">Resposta esperada: </span>{question.modelAnswer}</p>}
          {v === 'pending' && <p className="text-muted-foreground">Esta resposta ainda está a ser corrigida.</p>}
          {isAiGraded && (
            <div className="grid gap-1 pt-1 border-t border-dashed">
              <p className="flex items-center gap-1.5 text-xs font-medium text-info">
                <span className="inline-flex items-center gap-1 rounded bg-info-soft px-1.5 py-0.5">Corrigida pela IA</span>
                {aiLevelLabel && <span className="text-info">· {aiLevelLabel}</span>}
              </p>
              <PedirRevisaoButton simulationId={simulationId} questionId={question.questionId} />
            </div>
          )}
        </div>
      )}

      {question.scoreObtained != null && question.maxScore != null && (
        <p className="pl-[46px] text-[13px] text-muted-foreground tabular-nums">
          {formatScore(question.scoreObtained)} de {formatScore(question.maxScore)} valores
        </p>
      )}
      {observation(question) && <p className="pl-[46px] text-[13px] text-muted-foreground">{observation(question)}</p>}
    </li>
  );
}

export default async function Resultado({ searchParams }: { searchParams: Promise<{ prova?: string | string[]; correcaoId?: string | string[] }> }) {
  const params = await searchParams;
  const raw = params.prova;
  const id = Number(Array.isArray(raw) ? raw[0] : raw);
  const correcaoIdRaw = params.correcaoId;
  const correcaoId = Array.isArray(correcaoIdRaw) ? correcaoIdRaw[0] : correcaoIdRaw ?? null;
  // Sem tentativa não há resultado para mostrar: a lista de provas é onde se escolhe.
  if (!Number.isInteger(id) || id <= 0) redirect('/provas');

  const view = await getResultView(id);
  if (view.kind === 'unauthorized') redirect(await entrarUrl('session-expired'));
  if (view.kind === 'missing') notFound();
  if (view.kind === 'in-progress') redirect(view.statementId ? `/prova/${view.statementId}` : '/provas');
  if (view.kind === 'error') {
    return (
      <div className="mx-auto w-full max-w-[760px] p-4 md:p-7">
        <ErrorState title="Não conseguimos ler o resultado" message={view.message} />
      </div>
    );
  }

  const { result: resultadoDoBackend, statementId, comparison } = view;
  const me = await getMe();
  // Uma prova de sala tem tempo fixo e não se refaz: o botão «Refazer simulação» só existe nas simulações livres.
  const salasDoAluno = await listInvitations();
  const refazivel = salasDoAluno.ok ? eSimulacaoLivre(resultadoDoBackend.simulationId, salasDoAluno.data) : true;

  let totalMax = view.totalMaxScore;
  let result = resultadoDoBackend;
  // Uma simulação (iniciativa do aluno) é corrigida em tempo real pelo SchoolOps e não tem nota até estar corrigida.
  // Uma prova de sala não: o professor valida e a nota vem da pauta. Se a lista de salas falhar, não se arrisca.
  if ((correcaoLigada() || correcaoSimulada(resultadoDoBackend.simulationId)) && me && statementId != null) {
    if (salasDoAluno.ok && refazivel) {
      // Com correcaoId (entrega #794): lê o estado pela rota leve, sem reabrir a correção.
      // Sem correcaoId (ecrã aberto antes da entrega, ou utilizador voltou mais tarde): abre a correção (idempotente).
      // Se o motor estiver em baixo com correcaoId, não se mostra a nota do backend como se
      // fosse final: fica "a corrigir" e a espera volta a ler.
      const lida = correcaoId ? await consultarEstadoCorrecao(correcaoId) : null;
      const abertura = correcaoId ? null : await correcaoDaSimulacaoComId({ me, simulationId: resultadoDoBackend.simulationId, statementId });
      const correcao =
        (correcaoId ? (lida?.ok ? lida.vista : { kind: 'a-corrigir' as const }) : abertura?.vista) ??
        { kind: 'a-corrigir' as const };
      // O id para a espera ler só o estado: o da URL, ou o que a abertura acabou de devolver (#794).
      const idDaEspera = correcaoId ?? abertura?.correcaoId ?? null;
      if (correcao.kind !== 'corrigida') {
        return (
          <Page>
            <FireEventOnce param="submetida" event="exam_submitted" />
            <ClearExamLocal simulationId={id} />
            <Column className="gap-5">
              <PageHeader kicker="Resultado" title={view.title} back="/provas" />
              <Card className="px-5 py-6">
                {correcao.kind === 'a-corrigir' && (
                  <CorrecaoEmCurso
                    correcaoId={idDaEspera}
                    simulationId={resultadoDoBackend.simulationId}
                    provisoria={notaProvisoria(resultadoDoBackend)}
                    abertas={abertasDaProva(resultadoDoBackend.questions)}
                    progresso={correcao.progresso}
                    previsaoSegundos={correcao.previsaoSegundos}
                  />
                )}
                {correcao.kind === 'incompleta' && (
                  <p role="status" className="text-sm">
                    {correcao.semGabarito
                      ? 'Esta prova ainda não tem gabarito nas questões abertas, por isso não conseguimos dar-te nota. Fala com o teu professor.'
                      : 'Não encontrámos respostas legíveis para corrigir esta prova, por isso não há nota. Podes refazê-la.'}
                  </p>
                )}
                {/* O motor recusou o pedido ou a correção ficou com um incidente: não se espera, dá-se a nota das fechadas
                    como provisória e uma nova tentativa (#787). */}
                {correcao.kind === 'falhou' && (
                  <CorrecaoEmCurso
                    correcaoId={idDaEspera}
                    simulationId={resultadoDoBackend.simulationId}
                    provisoria={notaProvisoria(resultadoDoBackend)}
                    falha={correcao.motivo}
                  />
                )}
              </Card>
              <div className="flex flex-wrap items-start gap-2.5">
                {statementId != null && refazivel && <RefazerSimulacao statementId={statementId} />}
                <Button asChild variant="ghost" className="text-primary"><Link href="/provas">Voltar às provas</Link></Button>
              </div>
            </Column>
          </Page>
        );
      }
      if (correcao.kind === 'corrigida') {
        result = comCorrecao(resultadoDoBackend, correcao.resultado);
        // A nota do motor é 0–20, mas a prova tem a sua cotação (10, 14, 20…): a nota estampada e o anel falam na cotação
        // da prova, não numa escala que o aluno nunca viu. Sem cotação conhecida fica a escala do motor.
        const posta = notaNaCotacao(result.finalScore ?? 0, escalaDaNota(correcao.resultado), view.totalMaxScore);
        if (result.finalScore != null) result = { ...result, finalScore: posta.nota };
        totalMax = posta.total;
      }
    }
  }
  const classId = me?.currentClass?.id ?? null;
  const questions = inOrder(result.questions);
  const time = formatDuration(result.timeSpentSeconds);
  // Dissertativas por rever: a prova corrigida só chega ao aluno depois de o professor as avaliar.
  const aguarda = aguardaCorrecao(result) || aguardaRevisao(result);
  const score = aguarda ? null : formatScore(result.finalScore);
  const pending = result.pendingReviewCount ?? 0;
  const hasMistakes = questions.some((q) => ['wrong', 'blank'].includes(verdict(q)));

  const breakdown: ScoreBreakdownData = calculateScoreBreakdown(questions);

  // A leitura da nota (#492) só usa números do servidor: a média da turma vem da
  // comunidade da prova, e o XP, a sequência e as medalhas vêm de /me. Cada bloco
  // que falha fica omisso em vez de derrubar o resultado.
  const [stats, badges, community, classRanking] = await Promise.all([
    getStats(),
    getBadges(),
    statementId != null ? getCommunityStats(statementId) : Promise.resolve(null),
    // O `totalStudents` do ranking de turma é a contagem de matrículas activas na
    // turma; serve só para dizer «(N colegas)» antes de publicar (#801).
    classId != null ? getLeaderboard('class') : Promise.resolve(null),
  ]);
  const classmateCount = classRanking?.ok
    ? Math.max(classRanking.data.totalStudents - 1, 0)
    : null;
  const reading = gradeReading({
    score: result.finalScore,
    totalMax,
    meanScore: community?.ok ? community.data.meanScore : null,
    sampleSize: community?.ok ? community.data.sampleSize : null,
    delta: comparison?.delta ?? null,
  });
  const certas = contagemDeCertas(questions);
  // Sem veredicto não há medalhas: «Tema dominado» sobre uma prova por corrigir seria um elogio sem nota.
  const medalhasNovas = aguarda ? [] : badgesUnlockedIn(badges, view.startedAt, view.finishedAt);

  // A prova entregue na folha, corrigida. O cabeçalho e as figuras são extras: se algum falhar, a folha leva o
  // molde em branco e a revisão questão a questão, mais abaixo, continua a ser a fonte de tudo.
  const statement = statementId != null ? await getStatementFull(statementId, { cached: true }) : null;
  const paperMeta = statement?.ok ? await loadPaperMeta(statement.data) : { kind: 'Prova', totalMaxScore: totalMax };
  const figures = await getQuestionImagesBatch(questions.map((q) => q.questionId));
  const stamp = aguarda ? null : stampOf(result.finalScore, totalMax, pending);

  return (
    <Page>
      <FireEventOnce param="submetida" event="exam_submitted" />
      <ClearExamLocal simulationId={id} />
      <Column className="gap-5">
        <section className="flex items-center gap-[22px] px-1 pb-2 pt-1">
          <div className="relative size-[132px] shrink-0" role="img" aria-label={`${score ?? '—'} de ${totalMax != null ? formatScore(totalMax) : '—'} valores`}>
            <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
              <circle cx="60" cy="60" r="52" fill="none" stroke="#eef0ec" strokeWidth="10" />
              <circle cx="60" cy="60" r="52" fill="none" stroke="#1f5a2c" strokeWidth="10" strokeLinecap="round" strokeDasharray="326.7" strokeDashoffset={326.7 * (1 - Math.min(1, Math.max(0, totalMax ? (result.finalScore ?? 0) / totalMax : 0)))} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[38px] leading-none font-extrabold tracking-[-0.03em] tabular-nums">{score ? <CountUp value={score} /> : '—'}</span>
              {totalMax != null && <span className="text-[13px] font-semibold text-[#5f6b63]">de {formatScore(totalMax)}</span>}
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[15px] font-semibold text-[#1f5a2c]">{view.title}</span>
            <h1 className="m-0 text-[28px] leading-[1.15] font-extrabold tracking-[-0.02em]">{aguarda ? 'A aguardar a correção.' : me?.first_name ? `Bom trabalho, ${me.first_name}.` : 'Bom trabalho.'}</h1>
            <span data-testid={reading ? 'resultado-leitura' : undefined} role={reading ? 'status' : undefined} className="text-[15px] leading-[1.4] text-[#3d4a41]">
              {aguarda
                ? `Entregaste a prova${time ? ` em ${time}` : ''}. O resultado aparece quando for corrigida.`
                : reading ? reading.text : certas.corrigidas > 0 ? `${certas.certas} de ${certas.corrigidas} respostas certas${certas.porCorrigir > 0 ? ` (${certas.porCorrigir} por corrigir)` : ''}${time ? ` em ${time}` : ''}.` : `${result.correctAnswers ?? '—'}${result.totalQuestions != null ? ` de ${result.totalQuestions}` : ''} respostas certas${time ? ` em ${time}` : ''}.`}
            </span>
            <div className="mt-1 flex flex-wrap gap-2" aria-label="O que ganhaste" role="group">
              {/* Sem nota (por corrigir) o XP e a sequência escondem-se: mostrá-los diria que há resultado (N9). */}
              {stats != null && !aguarda && <span className="flex h-[30px] items-center rounded-full bg-[#eef6ea] px-3 text-[13px] font-bold text-[#1b4d27]">{stats.xp} XP · nível {stats.level}</span>}
              {stats != null && !aguarda && <span className="flex h-[30px] items-center rounded-full bg-[#fbe9ea] px-3 text-[13px] font-bold text-[#8a2a2e]">{stats.streak} {stats.streak === 1 ? 'dia' : 'dias'} de sequência</span>}
              {comparison && <span className="flex h-[30px] items-center rounded-full bg-[#fbf1d6] px-3 text-[13px] font-bold text-[#8a5a00]">{formatDelta(comparison.delta)} face à anterior</span>}
            </div>
          </div>
        </section>
        {pending > 0 && (
          <p className="-mt-2 text-sm text-muted-foreground" role="status">
            {pending === 1 ? '1 resposta aberta ainda está' : `${pending} respostas abertas ainda estão`} a ser corrigida{pending === 1 ? '' : 's'}: a nota pode mudar quando terminar.
          </p>
        )}
        {medalhasNovas.map((badge) => (
          <div key={badge.code} className="flex items-start gap-3 rounded-2xl bg-[#fef8e8] px-4 py-3.5">
            <Award className="mt-0.5 size-5 shrink-0 text-[#9a6400]" aria-hidden />
            <div className="leading-snug"><b className="block text-sm">Medalha nova: {badge.name}</b><span className="text-[13px] text-[#617066]">{badge.description}</span></div>
          </div>
        ))}

        <div className="flex flex-wrap items-center gap-2.5">
          {statementId != null && hasMistakes && (
            <Button asChild size="lg">
              <Link href={`/tutor?statementId=${statementId}&questoes=${wholeNumbers(toReview(result.questions)).join(',')}${wrongAnswersParam(givenAnswers(result.questions))}&de=resultado&simulacao=${result.simulationId}`}><MessageCircle aria-hidden />Estudar os erros com o tutor</Link>
            </Button>
          )}
          {statementId != null && refazivel && <RefazerSimulacao statementId={statementId} />}
          <Button asChild variant="ghost" className="text-primary"><Link href="/provas">Voltar às provas</Link></Button>
        </div>

        {questions.length > 0 && !aguarda && (
          <ScoreBreakdown
            objectiveScore={breakdown.objectiveScore}
            objectiveGraded={breakdown.objectiveGraded}
            objectiveMax={breakdown.objectiveMax}
            openScore={breakdown.openScore}
            openMax={breakdown.openMax}
            openPendingScore={breakdown.openPendingScore}
            openPendingMax={breakdown.openPendingMax}
            hasAiGraded={breakdown.hasAiGraded}
            hasSchoolOpsGraded={breakdown.hasSchoolOpsGraded}
          />
        )}

        {questions.length > 0 && (
          <Card className="gap-3 p-3 sm:p-5" aria-label={aguarda ? 'A tua prova entregue' : 'A tua prova corrigida'}>
            <div>
              <h2 className="text-[17px] font-bold tracking-tight">{aguarda ? 'A tua prova entregue' : 'A tua prova corrigida'}</h2>
              <p className="text-sm text-muted-foreground">{aguarda ? 'Como a entregaste. A correção ainda não terminou: não há certas nem erradas por agora.' : 'Como a entregaste: a verde o que acertaste, a vermelho o que falhaste, com a resposta certa.'}</p>
            </div>
            <div className="overflow-x-auto rounded-lg border bg-muted/50 p-2 sm:p-3">
              <FolhaDaProva
                meta={paperMeta}
                questions={paperQuestions(questions)}
                images={figures}
                answers={answersOf(questions)}
                marks={aguarda ? undefined : marksOf(questions)}
                stamp={stamp ?? undefined}
              />
            </div>
          </Card>
        )}

        {!aguarda && <Card className="gap-0 py-0" aria-label="Revisão questão a questão">
          <CardHeader className="pt-5 pb-3"><CardTitle>{!aguarda && questions.filter((q) => ['wrong', 'blank'].includes(verdict(q))).length > 0 ? 'As que falhaste e as que acertaste' : 'Revisão questão a questão'}</CardTitle></CardHeader>
          {questions.length === 0 ? (
            <p className="border-t px-5 py-4 text-sm text-muted-foreground">Não respondeste a nenhuma questão desta prova.</p>
          ) : (
            <ul className="divide-y border-t">
              {questions.map((question, i) => <Review key={question.questionId} question={question} context={showsContext(questions, i)} simulationId={result.simulationId} />)}
            </ul>
          )}
        </Card>}

        {partilha(classId, result.finalScore, me != null) === 'sem-perfil' && (
          <p data-testid="resultado-sem-perfil" className="rounded-xl border border-dashed px-5 py-4 text-sm text-muted-foreground">
            Não conseguimos confirmar a tua turma agora, por isso o botão de partilhar não aparece. O resultado está guardado: recarrega a página para o partilhares com a turma.
          </p>
        )}

        {classId != null && result.finalScore != null && !aguarda && (
          <PublishResult
            classId={classId}
            simulationId={result.simulationId}
            classGrade={me?.currentClass?.grade ?? null}
            classCode={me?.currentClass?.code ?? null}
            classmateCount={classmateCount}
            card={{
              simulationId: result.simulationId,
              statementId,
              schoolName: me?.school?.name ?? null,
              statementTitle: view.title,
              paperKind: paperMeta.kind,
              grade: paperMeta.grade,
              subject: paperMeta.subject,
              durationMinutes: paperMeta.durationMinutes,
              schoolYear: paperMeta.schoolYear,
              variant: paperMeta.variant,
              // A pré-visualização usa os números que o servidor vai gravar no
              // instantâneo (SimulationShowcase): a nota e as contagens do resultado
              // do backend, e a cotação do enunciado — não a nota do SchoolOps, que
              // só chega ao feed quando o kixi#609 estiver feito. Enquanto houver
              // respostas abertas por corrigir, `pendingReviewCount` faz o cartão
              // dizer «A corrigir» em vez de estampar a nota parcial (kixi#788).
              finalScore: resultadoDoBackend.finalScore ?? null,
              maxScore: view.totalMaxScore,
              correctAnswers: resultadoDoBackend.correctAnswers ?? null,
              totalQuestions: resultadoDoBackend.totalQuestions ?? null,
              timeSpentSeconds: resultadoDoBackend.timeSpentSeconds ?? null,
              pendingReviewCount: resultadoDoBackend.pendingReviewCount ?? 0,
            }}
          />
        )}

      </Column>
    </Page>
  );
}
