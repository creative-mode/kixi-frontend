/**
 * Preços dos planos para escolas: o único sítio a preencher.
 *
 * Não há preços oficiais no projeto, por isso todos os valores estão a `null` e a página mostra
 * «Sob proposta». Para publicar um preço, preenche `moeda`, `ciclo` e o `valor` do plano, por exemplo:
 *
 *   moeda: 'Kz', ciclo: 'por aluno, por mês', planos.escola.valor: 1234
 *
 * (o número acima é só um exemplo de formato; nunca ponhas valores que a escola comercial não confirmou).
 */
export type PlanoId = 'escola' | 'rede';

export const PRECOS: {
  moeda: string | null;
  ciclo: string | null;
  planos: Record<PlanoId, { valor: number | null }>;
} = {
  moeda: null,
  ciclo: null,
  planos: { escola: { valor: null }, rede: { valor: null } },
};

/** O texto do preço de um plano: «Sob proposta» enquanto o valor ou a moeda não estiverem definidos. */
export function textoDoPreco(id: PlanoId): { principal: string; detalhe: string | null } {
  const { valor } = PRECOS.planos[id];
  if (valor === null || !PRECOS.moeda) return { principal: 'Sob proposta', detalhe: null };
  return { principal: `${new Intl.NumberFormat('pt-AO').format(valor)} ${PRECOS.moeda}`, detalhe: PRECOS.ciclo };
}
