import type { ProgressoDoMotor } from './schoolops/correcao-rules.ts';

// A animação da espera pela correção de uma simulação (a IA corrige e o resultado é final): um anel que avança por
// etapas. Tudo puro, para se testar sem ecrã nem relógio.

export type EtapaId = 'ler' | 'corrigir' | 'calcular';
export type Etapa = { id: EtapaId; frase: string; /** A partir de que fração do anel (0 a 1) esta etapa começa. */ desde: number };

export const ETAPAS_DA_CORRECAO: readonly Etapa[] = [
  { id: 'ler', frase: 'A ler as respostas…', desde: 0 },
  { id: 'corrigir', frase: 'A corrigir…', desde: 0.22 },
  { id: 'calcular', frase: 'A calcular a nota…', desde: 0.72 },
];

/** Quanto tempo o anel fechado se mostra antes de o resultado entrar. */
export const TRANSICAO_MS = 700;

/** A fração do anel em que a leitura já acabou e a correção das abertas começa; e onde acaba, para a nota. */
const LEITURA = 0.22;
const CORRECAO_ATE = 0.72;
/** O anel por tempo nunca passa daqui: só a correção terminada o fecha. */
const TETO_POR_TEMPO = 0.92;
/** Constante de tempo do avanço por tempo: ~57 % do caminho aos 18 s, ~80 % aos 40 s. */
const TAU_MS = 18_000;

/**
 * Onde está o anel (0 a 1). Com o progresso do motor (as abertas já corrigidas) a correção mexe o anel entre a leitura e o
 * cálculo da nota; sem ele o anel anda por tempo, devagar e sem nunca chegar ao fim (assintótico).
 */
export function progressoDaCorrecao(args: { decorridoMs: number; progresso?: ProgressoDoMotor | null }): number {
  const t = Math.max(0, args.decorridoMs);
  const porTempo = TETO_POR_TEMPO * (1 - Math.exp(-t / TAU_MS));
  const p = args.progresso;
  if (p && p.total > 0 && Number.isFinite(p.corrigidas)) {
    const fracao = Math.min(1, Math.max(0, p.corrigidas / p.total));
    const porMotor = LEITURA + (CORRECAO_ATE - LEITURA) * fracao + (fracao >= 1 ? 0.1 : 0);
    // O motor manda, mas o anel nunca fica parado enquanto ele não diz nada de novo.
    return Math.min(TETO_POR_TEMPO, Math.max(porMotor, Math.min(porTempo, porMotor + 0.12)));
  }
  return porTempo;
}

/** A etapa que o anel está a mostrar para essa fração. */
export function etapaDaCorrecao(fracao: number): Etapa {
  const f = Number.isFinite(fracao) ? fracao : 0;
  return [...ETAPAS_DA_CORRECAO].reverse().find((e) => f >= e.desde) ?? ETAPAS_DA_CORRECAO[0];
}
