'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Calculator, Check, GraduationCap, PenLine, ScanText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { BASE_PATH } from '@/lib/base-path';
import { tentarCorrecaoDeNovo } from '@/lib/correcao-actions';
import { etapaDaCorrecao, ETAPAS_DA_CORRECAO, progressoDaCorrecao, TRANSICAO_MS } from '@/lib/correcao-etapas';
import { faseDaEspera } from '@/lib/correcao-espera';
import { passoDepoisDaLeitura } from '@/lib/correcao-polling';
import { progressoValido, type ProgressoDoMotor } from '@/lib/schoolops/correcao-rules';

/** De quanto em quanto tempo uma prova de sala, à espera do professor, volta a ler o resultado (só com o ecrã à vista). */
const INTERVALO_PROFESSOR_MS = 20_000;

/** O raio do anel e o seu perímetro, para o traço (`stroke-dasharray`) andar de 0 a 100 %. */
const RAIO = 54;
const PERIMETRO = 2 * Math.PI * RAIO;

const ICONES = { ler: ScanText, corrigir: PenLine, calcular: Calculator } as const;

export type ModoDaEspera = 'ia' | 'professor' | 'falha';

/**
 * O ecrã de espera pela correção: uma só animação e uma frase.
 *
 * - `ia` (uma simulação): o anel avança por etapas, «a ler as respostas», «a corrigir», «a calcular a nota». O resultado é
 *   final, sem professor. Se o motor diz o progresso das abertas usa-se esse; senão o anel anda por tempo e nunca chega
 *   ao fim antes de a correção terminar (assintótico). Quando a correção termina o anel fecha e o resultado entra.
 * - `professor` (uma prova de sala): sem progresso, porque ninguém o sabe. O anel gira de forma indeterminada e diz que o
 *   professor está a rever.
 * - `falha` (uma simulação em que a IA falhou): estado de erro com «Tentar de novo», nunca «fala com o professor».
 *
 * O ecrã continua a ler o estado enquanto está à vista (rota leve `/api/correcao/status/{id}` quando há `correcaoId`, #794,
 * ou `router.refresh()`), e pára quando está escondido. Com «reduzir movimento» o anel não anima: mostra a etapa e o valor.
 */
export function CorrecaoEmCurso({
  modo,
  desdeMs = 0,
  simulationId,
  correcaoId,
  progresso,
}: {
  modo: ModoDaEspera;
  desdeMs?: number;
  simulationId: number;
  correcaoId?: string | null;
  progresso?: ProgressoDoMotor;
}) {
  const router = useRouter();
  const inicio = useRef(Date.now() - desdeMs);
  const [decorrido, setDecorrido] = useState(desdeMs);
  const [lido, setLido] = useState<ProgressoDoMotor | undefined>(undefined);
  const [concluida, setConcluida] = useState(false);
  // Nunca recua: uma leitura mais baixa do motor não faz o anel voltar atrás.
  const maximo = useRef(0);

  // A animação do anel: um relógio curto, só enquanto se corrige pela IA.
  useEffect(() => {
    if (modo !== 'ia' || concluida) return;
    const id = setInterval(() => setDecorrido(Date.now() - inicio.current), 400);
    return () => clearInterval(id);
  }, [modo, concluida]);

  // O polling do estado da correção.
  useEffect(() => {
    if (modo === 'falha') return; // não há nada para ler; a saída é «Tentar de novo»
    let timer: ReturnType<typeof setTimeout> | undefined;
    let parado = false;
    const controller = new AbortController();

    const entrar = (corrigida: boolean) => {
      // Uma recarga só: para o ciclo e ignora uma leitura que ainda esteja em voo.
      parado = true;
      clearTimeout(timer);
      if (!corrigida) return router.refresh();
      setConcluida(true);
      timer = setTimeout(() => router.refresh(), TRANSICAO_MS);
    };

    const consultar = async () => {
      if (parado) return;
      if (modo === 'ia' && correcaoId) {
        try {
          // BASE_PATH: a app serve em /aluno; um fetch do browser não o recebe de graça.
          const res = await fetch(
            `${BASE_PATH}/api/correcao/status/${encodeURIComponent(correcaoId)}?simulationId=${simulationId}`,
            { cache: 'no-store', signal: controller.signal },
          );
          if (!res.ok) return; // 404/403/5xx: o anel continua e volta a ler; nada de alarmes
          const data = (await res.json()) as { kind: string; progresso?: ProgressoDoMotor | null };
          if (data.kind === 'a-corrigir') setLido(progressoValido(data.progresso) ?? undefined);
          if (passoDepoisDaLeitura(data.kind) === 'terminar' && !parado) entrar(data.kind === 'corrigida');
        } catch {
          /* sem ligação: tenta na próxima */
        }
      } else {
        // Sem correcaoId (ou à espera do professor): a página inteira volta a ler o resultado.
        router.refresh();
      }
    };

    const intervalo = () => (modo === 'professor' ? INTERVALO_PROFESSOR_MS : faseDaEspera(Date.now() - inicio.current).intervaloMs);
    const passo = () => {
      if (parado) return;
      if (!document.hidden) void consultar();
      timer = setTimeout(passo, intervalo());
    };
    const aoVoltar = () => {
      if (!document.hidden && !parado) {
        clearTimeout(timer);
        passo();
      }
    };

    if (modo === 'ia' && correcaoId) void consultar(); // leitura inicial imediata; sem id a página acabou de ler
    timer = setTimeout(passo, intervalo());
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      parado = true;
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [router, modo, correcaoId, simulationId]);

  if (modo === 'falha') return <Falha simulationId={simulationId} />;

  const valor = concluida ? 1 : progressoDaCorrecao({ decorridoMs: decorrido, progresso: lido ?? progresso });
  maximo.current = Math.max(maximo.current, valor);
  const etapa = etapaDaCorrecao(concluida ? 1 : maximo.current);
  const professor = modo === 'professor';
  const Icone = professor ? GraduationCap : ICONES[etapa.id];
  const frase = professor ? 'O professor está a rever.' : concluida ? 'Pronto.' : etapa.frase;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={professor ? 'espera-professor' : 'correcao-em-curso'}
      data-modo={modo}
      data-etapa={professor ? undefined : concluida ? 'pronto' : etapa.id}
      className="grid min-h-[min(70dvh,34rem)] content-center justify-items-center gap-7 px-4 py-10 text-center"
    >
      <div className="relative size-44">
        <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r={RAIO} fill="none" strokeWidth="8" style={{ stroke: 'var(--border)' }} />
          {professor ? (
            // Indeterminado: um arco que gira. Sem progresso inventado.
            <g className="espera-giro" style={{ transformOrigin: '60px 60px' }}>
              <circle cx="60" cy="60" r={RAIO} fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${PERIMETRO * 0.22} ${PERIMETRO}`} style={{ stroke: 'var(--primary)' }} />
            </g>
          ) : (
            <circle
              cx="60"
              cy="60"
              r={RAIO}
              fill="none"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={PERIMETRO}
              strokeDashoffset={PERIMETRO * (1 - Math.min(1, Math.max(0.02, maximo.current)))}
              style={{ stroke: concluida ? 'var(--success)' : 'var(--primary)', transition: 'stroke-dashoffset .9s cubic-bezier(.22,.8,.3,1), stroke .3s' }}
            />
          )}
        </svg>
        {!professor && !concluida ? <span aria-hidden className="espera-pulso absolute inset-3 rounded-full" /> : null}
        <span key={concluida ? 'pronto' : professor ? 'professor' : etapa.id} aria-hidden className="espera-troca absolute inset-0 grid place-items-center text-primary">
          {concluida ? <Check className="size-12 text-success" strokeWidth={2.5} /> : <Icone className="size-12" strokeWidth={1.75} />}
        </span>
      </div>

      <div className="grid justify-items-center gap-3">
        <p key={frase} className="espera-troca text-xl font-bold leading-snug tracking-tight">{frase}</p>
        {professor ? null : (
          <ol className="flex items-center gap-1.5" aria-label="Etapas da correção">
            {ETAPAS_DA_CORRECAO.map((e, i) => (
              <li
                key={e.id}
                aria-current={!concluida && e.id === etapa.id ? 'step' : undefined}
                className={'h-1.5 rounded-full transition-all duration-500 ' + (concluida || i < ETAPAS_DA_CORRECAO.indexOf(etapa) ? 'w-6 bg-primary' : e.id === etapa.id ? 'w-9 bg-primary' : 'w-6 bg-border')}
              >
                <span className="sr-only">{e.frase}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
        <Link href="/provas">Voltar às provas</Link>
      </Button>
    </div>
  );
}

/** A IA não conseguiu corrigir a simulação: a nota não existe, tenta-se de novo. Nunca remete para o professor. */
function Falha({ simulationId }: { simulationId: number }) {
  const router = useRouter();
  const [aTentar, tentar] = useTransition();
  const [erro, setErro] = useState(false);

  const tentarDeNovo = () =>
    tentar(async () => {
      setErro(false);
      const r = await tentarCorrecaoDeNovo(simulationId).catch(() => ({ ok: false }));
      if (!r.ok) setErro(true);
      router.refresh();
    });

  return (
    <div role="status" data-testid="correcao-falhou" className="grid min-h-[min(70dvh,34rem)] content-center justify-items-center gap-7 px-4 py-10 text-center">
      <div className="relative size-44">
        <svg viewBox="0 0 120 120" className="size-full" aria-hidden="true">
          <circle cx="60" cy="60" r={RAIO} fill="none" strokeWidth="8" style={{ stroke: 'var(--warning-soft)' }} />
        </svg>
        <span aria-hidden className="absolute inset-0 grid place-items-center text-warning">
          <AlertTriangle className="size-12" strokeWidth={1.75} />
        </span>
      </div>
      <div className="grid justify-items-center gap-2">
        <p className="text-xl font-bold leading-snug tracking-tight">Não conseguimos corrigir agora.</p>
        {erro ? <p role="alert" className="text-sm text-muted-foreground">Ainda não foi possível. Tenta daqui a pouco.</p> : null}
      </div>
      <div className="grid justify-items-center gap-1">
        <Button type="button" onClick={tentarDeNovo} disabled={aTentar} aria-busy={aTentar}>
          {aTentar ? <Spinner className="size-4" /> : null}
          {aTentar ? 'A tentar…' : 'Tentar de novo'}
        </Button>
        <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
          <Link href="/provas">Voltar às provas</Link>
        </Button>
      </div>
    </div>
  );
}
