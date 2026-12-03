/** Visão anual: gastos por categoria mês a mês, e a média por mês.
 *
 *  A média divide pelos meses que contam, não por 12: do primeiro mês do ano
 *  com algum lançamento até o mês de hoje (ano corrente) ou dezembro (ano
 *  passado). Quem começou a usar o app em agosto não quer a média diluída
 *  por sete meses vazios, nem o mês que ainda não chegou.
 */

import type { Cents } from '@/lib/money';

export interface SomaDoMes {
  categoryId: string | null;
  /** 1–12. */
  mes: number;
  kind: 'despesa' | 'receita';
  totalCents: Cents;
}

export interface CategoriaDoAno {
  categoryId: string | null;
  totalCents: Cents;
  mediaCents: Cents;
  /** Índice 0 = janeiro. */
  porMes: Cents[];
}

export interface Ano {
  categorias: CategoriaDoAno[];
  despesaPorMes: Cents[];
  receitaPorMes: Cents[];
  despesaCents: Cents;
  receitaCents: Cents;
  /** Meses usados na média (0 se o ano ainda não tem nada). */
  mesesContados: number;
  mediaDespesaCents: Cents;
}

const doze = () => Array.from({ length: 12 }, () => 0);

/** `ultimoMes`: 12 para ano passado, o mês de hoje para o ano corrente, 0
 *  para ano futuro. */
export function montarAno(somas: SomaDoMes[], ultimoMes: number): Ano {
  const despesaPorMes = doze();
  const receitaPorMes = doze();
  const porCategoria = new Map<string | null, Cents[]>();
  let primeiro = 13;

  for (const s of somas) {
    if (s.mes < 1 || s.mes > 12 || s.totalCents === 0) continue;
    primeiro = Math.min(primeiro, s.mes);
    if (s.kind === 'receita') {
      receitaPorMes[s.mes - 1] += s.totalCents;
      continue;
    }
    despesaPorMes[s.mes - 1] += s.totalCents;
    const meses = porCategoria.get(s.categoryId) ?? doze();
    meses[s.mes - 1] += s.totalCents;
    porCategoria.set(s.categoryId, meses);
  }

  const mesesContados = primeiro <= ultimoMes ? ultimoMes - primeiro + 1 : 0;
  const media = (total: Cents) => (mesesContados === 0 ? 0 : Math.round(total / mesesContados));
  const soma = (xs: Cents[]) => xs.reduce((a, b) => a + b, 0);

  const categorias = [...porCategoria.entries()]
    .map(([categoryId, porMes]) => {
      const totalCents = soma(porMes);
      return { categoryId, totalCents, mediaCents: media(totalCents), porMes };
    })
    .sort((a, b) => b.totalCents - a.totalCents);

  const despesaCents = soma(despesaPorMes);
  return {
    categorias,
    despesaPorMes,
    receitaPorMes,
    despesaCents,
    receitaCents: soma(receitaPorMes),
    mesesContados,
    mediaDespesaCents: media(despesaCents),
  };
}
