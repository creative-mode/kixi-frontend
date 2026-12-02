/** Os painéis das laterais do novo construtor de provas. */
export type PainelId = 'indice' | 'definicoes' | 'originais' | 'notas' | 'questao';

/** Clicar no painel aberto fecha-o; clicar noutro troca. Só há um painel aberto por lateral. */
export function alternarPainel(aberto: PainelId | null, clicado: PainelId): PainelId | null {
  return aberto === clicado ? null : clicado;
}

/** O painel que abre com a prova: o que pede atenção primeiro (notas do OCR), depois os originais, depois o índice. */
export function painelInicial(temOriginais: boolean, temNotas: boolean): PainelId {
  if (temNotas) return 'notas';
  if (temOriginais) return 'originais';
  return 'indice';
}
