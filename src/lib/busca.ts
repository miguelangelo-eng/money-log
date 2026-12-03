/** Busca nos lançamentos: regra de texto e o resumo do que foi achado.
 *
 *  Texto ignora acento, maiúscula e espaço repetido, e cada palavra digitada
 *  precisa aparecer em algum dos campos ("uber viagem" acha "Uber - viagem
 *  ao centro", mas não só "Uber"). Os campos são a descrição, a observação e
 *  o nome da categoria: buscar "mercado" acha o que está na categoria
 *  Mercado mesmo sem a palavra na descrição.
 */

import { normalizar } from '@/lib/extrato/regras';
import type { Cents } from '@/lib/money';

export function casaTexto(busca: string, campos: Array<string | null | undefined>): boolean {
  const palavras = normalizar(busca).split(' ').filter(Boolean);
  if (palavras.length === 0) return true;
  const alvo = normalizar(campos.filter(Boolean).join(' '));
  return palavras.every((p) => alvo.includes(p));
}

export interface ResumoDaBusca {
  quantidade: number;
  /** Só despesa: transferência e pagamento de fatura não são gasto. */
  saiuCents: Cents;
  /** Só receita. */
  entrouCents: Cents;
}

export function resumirBusca(
  txs: Array<{ kind: string; amountCents: Cents }>,
): ResumoDaBusca {
  let saiuCents = 0;
  let entrouCents = 0;
  for (const t of txs) {
    if (t.kind === 'despesa') saiuCents += t.amountCents;
    if (t.kind === 'receita') entrouCents += t.amountCents;
  }
  return { quantidade: txs.length, saiuCents, entrouCents };
}
