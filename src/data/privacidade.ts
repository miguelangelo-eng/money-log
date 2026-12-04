/** Modo privacidade: esconde os valores com um toque (o olho no topo das
 *  abas). Fica guardado NO APARELHO, fora do banco que sincroniza: é uma
 *  preferência de quem está segurando o celular, não um dado da conta.
 *
 *  Por que hook e não um `if` dentro de formatCents: o React Compiler
 *  memoriza os componentes, e uma leitura de variável global no meio do
 *  render não faz a tela redesenhar quando o modo muda. `useDinheiro()`
 *  devolve formatadores novos quando o modo muda, e isso sim redesenha.
 */

import Storage from 'expo-sqlite/kv-store';
import { useMemo, useSyncExternalStore } from 'react';

import { formatadores } from '@/lib/money';

const CHAVE = 'privacidade.oculto';

function ler(): boolean {
  try {
    return Storage.getItemSync(CHAVE) === '1';
  } catch {
    return false;
  }
}

let oculto = ler();
const ouvintes = new Set<() => void>();

export function alternarPrivacidade() {
  oculto = !oculto;
  try {
    Storage.setItemSync(CHAVE, oculto ? '1' : '0');
  } catch {
    // Sem gravar, o modo ainda vale até fechar o app.
  }
  for (const o of ouvintes) o();
}

function ouvir(o: () => void) {
  ouvintes.add(o);
  return () => {
    ouvintes.delete(o);
  };
}

export function usePrivacidade(): boolean {
  return useSyncExternalStore(ouvir, () => oculto);
}

/** `fmt(cents)` e `sinal(cents, kind)`, que respeitam o modo privacidade. */
export function useDinheiro() {
  const o = usePrivacidade();
  return useMemo(() => formatadores(o), [o]);
}
