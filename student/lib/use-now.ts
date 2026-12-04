import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * O instante atual, só depois da hidratação. No servidor e na primeira pintura do cliente devolve `null`: um texto
 * relativo («há 1 min») calculado com `Date.now()` no render dá um valor ao servidor e outro ao cliente quando passa
 * a fronteira de um minuto entre os dois, e o React rejeita a hidratação (erro #418). Com `null` as duas pinturas são
 * iguais; logo a seguir o cliente repinta com a hora real.
 */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, () => Date.now(), () => null);
}
