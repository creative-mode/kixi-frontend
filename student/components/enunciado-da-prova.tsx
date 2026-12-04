import { ChevronDown, FileText } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { FolhaDaProva } from '@/components/folha-da-prova';
import { getQuestionImages, getStatementFull, loadPaperMeta } from '@/lib/exam';

/**
 * O enunciado da prova na folha oficial, só para ler, na página da prova: o aluno vê o que vai fazer antes de escolher
 * o modo. O servidor entrega a variante de aluno, sem a chave: a resposta certa só aparece na prova corrigida.
 *
 * Fechado por omissão (#820): a folha inteira é o conteúdo mais pesado da página e é consulta, não decisão. O aluno
 * abre-a quando quer ver as questões; quem só quer a nota ou continuar não paga os dois ecrãs de rolo.
 */
export async function EnunciadoDaProva({ statementId }: { statementId: number }) {
  const full = await getStatementFull(statementId, { cached: true });
  // 403: o enunciado é de uma prova que ainda não terminou (kixi#659). Diz-se porquê em vez de a folha desaparecer sem rasto.
  if (!full.ok && full.status === 403) {
    return (
      <div className="mx-auto w-full max-w-[760px] pb-24 md:pb-10">
        <Alert variant="info" role="status" data-testid="aluno-enunciado-embargado" className="mx-4 w-auto md:mx-0 md:w-full">
          <AlertDescription>{full.message}</AlertDescription>
        </Alert>
      </div>
    );
  }
  if (!full.ok || full.data.questions.length === 0) return null;
  const questions = full.data.questions;
  const [meta, entries] = await Promise.all([
    loadPaperMeta(full.data),
    Promise.all(questions.map(async (q) => [q.id, await getQuestionImages(q.id)] as const)),
  ]);

  return (
    <div className="mx-auto w-full max-w-[760px] pb-24 md:pb-10">
      <details className="group overflow-hidden border-y bg-white text-black md:rounded-xl md:border">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 bg-card px-4 py-3 text-card-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/40 md:px-5 [&::-webkit-details-marker]:hidden">
          <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0">
            <span className="block text-[15px] font-bold leading-tight tracking-tight">Ver o enunciado</span>
          </span>
          <ChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        {/* A folha ocupa o cartão de lés a lés: o papel já traz a sua própria margem, e outra moldura à volta só a encolhia. */}
        <div className="overflow-x-auto border-t">
          <FolhaDaProva meta={meta} questions={questions} images={Object.fromEntries(entries)} className="shadow-none" />
        </div>
      </details>
    </div>
  );
}
