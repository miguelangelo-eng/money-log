import { test } from 'node:test';
import assert from 'node:assert/strict';

import { montarAno, type SomaDoMes } from './anual';

const d = (categoryId: string | null, mes: number, totalCents: number): SomaDoMes => ({
  categoryId,
  mes,
  kind: 'despesa',
  totalCents,
});
const r = (mes: number, totalCents: number): SomaDoMes => ({ categoryId: 's', mes, kind: 'receita', totalCents });

test('categorias do ano, da maior para a menor, com o mês a mês', () => {
  const a = montarAno([d('mercado', 8, 1000), d('lazer', 8, 5000), d('mercado', 9, 3000), r(8, 9000)], 12);
  assert.deepEqual(a.categorias.map((c) => [c.categoryId, c.totalCents]), [
    ['lazer', 5000],
    ['mercado', 4000],
  ]);
  assert.equal(a.categorias[1].porMes[7], 1000);
  assert.equal(a.categorias[1].porMes[8], 3000);
  assert.equal(a.despesaPorMes[7], 6000);
  assert.equal(a.receitaPorMes[7], 9000);
  assert.equal(a.despesaCents, 9000);
  assert.equal(a.receitaCents, 9000);
});

test('média: do primeiro mês com lançamento até o último que conta', () => {
  // Começou em agosto; ano passado (conta até dezembro): 5 meses.
  const passado = montarAno([d('m', 8, 1000), d('m', 10, 4000)], 12);
  assert.equal(passado.mesesContados, 5);
  assert.equal(passado.mediaDespesaCents, 1000);
  assert.equal(passado.categorias[0].mediaCents, 1000);

  // Ano corrente, hoje em outubro: agosto a outubro, 3 meses.
  const corrente = montarAno([d('m', 8, 1000), d('m', 10, 2000)], 10);
  assert.equal(corrente.mesesContados, 3);
  assert.equal(corrente.mediaDespesaCents, 1000);
});

test('uma receita também marca o início; ano vazio ou futuro não divide por zero', () => {
  assert.equal(montarAno([r(6, 100), d('m', 8, 1000)], 12).mesesContados, 7);
  assert.equal(montarAno([], 12).mediaDespesaCents, 0);
  assert.equal(montarAno([d('m', 3, 1000)], 0).mesesContados, 0);
  assert.equal(montarAno([d('m', 3, 1000)], 0).mediaDespesaCents, 0);
});

test('sem categoria é uma linha própria', () => {
  const a = montarAno([d(null, 1, 700)], 12);
  assert.equal(a.categorias[0].categoryId, null);
});
