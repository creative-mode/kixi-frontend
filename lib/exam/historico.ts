/** Histórico de desfazer/refazer do rascunho: passos a desfazer, o valor actual e passos a refazer. */
export interface Historico<T> {
  passado: T[];
  presente: T;
  futuro: T[];
  /** Quando foi registado o último passo, para fundir as alterações seguidas (escrever uma frase é um passo). */
  ultimoEm: number;
}

export const JANELA_MS = 800;
export const LIMITE = 100;

export function criarHistorico<T>(inicial: T): Historico<T> {
  return { passado: [], presente: inicial, futuro: [], ultimoEm: 0 };
}

/** Regista um novo valor. Dentro de `janelaMs` do anterior funde-se no mesmo passo; apagar o futuro faz parte de registar. */
export function registar<T>(h: Historico<T>, proximo: T, agora: number, janelaMs = JANELA_MS, limite = LIMITE): Historico<T> {
  if (Object.is(proximo, h.presente)) return h;
  const fundir = h.passado.length > 0 && h.futuro.length === 0 && agora - h.ultimoEm <= janelaMs;
  const passado = fundir ? h.passado : [...h.passado, h.presente].slice(-limite);
  return { passado, presente: proximo, futuro: [], ultimoEm: agora };
}

export const podeDesfazer = <T,>(h: Historico<T>) => h.passado.length > 0;
export const podeRefazer = <T,>(h: Historico<T>) => h.futuro.length > 0;

export function desfazer<T>(h: Historico<T>): Historico<T> {
  if (!podeDesfazer(h)) return h;
  const passado = h.passado.slice(0, -1);
  return { passado, presente: h.passado[h.passado.length - 1], futuro: [h.presente, ...h.futuro], ultimoEm: 0 };
}

export function refazer<T>(h: Historico<T>): Historico<T> {
  if (!podeRefazer(h)) return h;
  const [proximo, ...futuro] = h.futuro;
  return { passado: [...h.passado, h.presente], presente: proximo, futuro, ultimoEm: 0 };
}
