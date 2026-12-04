import { useSyncExternalStore } from 'react';

/** Abaixo de `md` (768 px, o breakpoint do Tailwind) as listas viram cartões em vez de tabela. */
const QUERY = '(max-width: 767.98px)';

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

/**
 * Só uma das duas apresentações (cartões ou tabela) existe no DOM de cada vez: com as duas e `display:none`
 * os mesmos textos e botões apareciam duas vezes a leitores de ecrã e a testes. No servidor assume ecrã largo.
 */
export function useCompact(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
