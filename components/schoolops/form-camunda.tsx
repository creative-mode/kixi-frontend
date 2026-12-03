'use client';

import { useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { pedeLeituras, problemaDosDados, type Componente } from '@/lib/schoolops/tarefas';
import { moduloDeTraducao } from '@/lib/schoolops/traducao';
import './calendario.css';
import './form-camunda.css';

type Props = {
  schema: Componente;
  dados: Record<string, unknown>;
  aEnviar: boolean;
  onEnviar: (dados: Record<string, unknown>) => void;
};

/**
 * Mostra um form do Camunda (o mesmo do Tasklist) com o desenho do Kixi: o viewer do form-js escreve o HTML e
 * `form-camunda.css` aplica-lhe os tokens do design system. O botão de enviar é do Kixi, não do form.
 */
export function FormCamunda({ schema, dados, aEnviar, onEnviar }: Props) {
  const contentor = useRef<HTMLDivElement>(null);
  const form = useRef<import('@bpmn-io/form-js-viewer').Form | null>(null);
  const [pronto, setPronto] = useState(false);
  const [problemas, setProblemas] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let cancelado = false;
    void (async () => {
      const { Form } = await import('@bpmn-io/form-js-viewer');
      if (cancelado || !contentor.current) return;
      const instancia = new Form({ container: contentor.current, additionalModules: [moduloDeTraducao] });
      form.current = instancia;
      try {
        await instancia.importSchema(schema, dados);
        if (!cancelado) setPronto(true);
      } catch (e) {
        console.error('[schoolops] form:', e);
        if (!cancelado) setFalhou(true);
      }
    })();
    return () => {
      cancelado = true;
      form.current?.destroy();
      form.current = null;
    };
  }, [schema, dados]);

  // Com a lista das leituras por chegar, concluir mandava `alunoId: null` ao motor (G1): o botão espera pelos dados.
  const carregado = !pedeLeituras(schema) || Array.isArray(dados.leituras);

  function submeter() {
    const instancia = form.current;
    if (!instancia) return;
    const { data, errors } = instancia.submit();
    const invalidos = Object.keys(errors ?? {}).length;
    if (invalidos > 0) {
      setProblemas(invalidos === 1 ? 'Há um campo por corrigir.' : `Há ${invalidos} campos por corrigir.`);
      // Leva o professor ao primeiro campo com erro: o erro está junto ao campo, mas pode estar fora do ecrã.
      window.requestAnimationFrame(() => {
        const campo = contentor.current?.querySelector<HTMLElement>('.fjs-has-errors');
        campo?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        campo?.querySelector<HTMLElement>('input:not([type=hidden]), textarea, [tabindex="0"]')?.focus({ preventScroll: true });
      });
      return;
    }
    const doServidor = problemaDosDados(data as Record<string, unknown>, schema);
    if (doServidor) {
      setProblemas(doServidor);
      return;
    }
    setProblemas(null);
    onEnviar(data as Record<string, unknown>);
  }

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
      {!pronto && !falhou && (
        <div className="grid gap-4" role="status" aria-label="A carregar o formulário">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
      )}
      <div ref={contentor} className="form-camunda" aria-busy={!pronto} />
      {falhou && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft p-3 text-sm text-destructive">
          <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
          Não foi possível mostrar o formulário desta tarefa. Conclua-a no Tasklist.
        </p>
      )}
      {/* Barra de ação: fixa ao fundo do ecrã em telemóvel (o botão principal nunca fica fora de alcance) e em linha em ecrãs largos. */}
      <div className="sticky bottom-0 z-10 -mx-4 -mb-4 border-t bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur supports-[backdrop-filter]:bg-card/85 md:-mx-6 md:-mb-6 md:rounded-b-xl md:px-6">
        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
          {problemas ? (
            <p role="alert" className="flex items-start gap-2 text-sm font-medium text-destructive sm:mr-auto">
              <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
              {problemas}
            </p>
          ) : pronto && carregado ? (
            <p className="hidden items-center gap-2 text-sm text-muted-foreground sm:mr-auto sm:flex">
              <CircleCheck size={16} aria-hidden className="text-success" />
              Os campos com * são obrigatórios.
            </p>
          ) : null}
          <Button onClick={submeter} disabled={!pronto || aEnviar || !carregado} size="lg" className="w-full sm:w-auto">
            {aEnviar ? 'A concluir…' : 'Concluir tarefa'}
          </Button>
        </div>
      </div>
    </div>
  );
}
