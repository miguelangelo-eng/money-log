import { test } from 'node:test';
import assert from 'node:assert/strict';

import { movimentoDasContas, type LinhaDeMovimento } from './movimento';

const l = (
  kind: LinhaDeMovimento['kind'],
  amountCents: number,
  accountId: string | null,
  transferAccountId: string | null = null,
): LinhaDeMovimento => ({ kind, amountCents, accountId, transferAccountId });

const MES = [
  l('receita', 500000, 'nu'), // salário
  l('despesa', 3000, 'nu'), // Pix na padaria
  l('despesa', 20000, null), // compra no cartão: não mexe na conta
  l('pagamento_fatura', 150000, 'nu'),
  l('transferencia', 100000, 'nu', 'caixinha'), // guardou
  l('transferencia', 40000, 'caixinha', 'nu'), // resgatou
  l('receita', 999, 'outra'), // outra conta
];

test('uma conta: o extrato do banco — fatura e caixinha contam, cartão não', () => {
  const m = movimentoDasContas(MES, new Set(['nu']));
  assert.deepEqual(m.entrou, { receitasCents: 500000, transferenciasCents: 40000, totalCents: 540000 });
  assert.deepEqual(m.saiu, {
    gastosCents: 3000,
    faturasCents: 150000,
    transferenciasCents: 100000,
    totalCents: 253000,
  });
  assert.equal(m.resultadoCents, 287000);
});

test('várias contas: transferência entre elas não é entrada nem saída', () => {
  const m = movimentoDasContas(MES, new Set(['nu', 'caixinha', 'outra']));
  assert.equal(m.entrou.transferenciasCents, 0);
  assert.equal(m.saiu.transferenciasCents, 0);
  assert.equal(m.entrou.totalCents, 500999);
  assert.equal(m.saiu.totalCents, 153000);
});

test('conta sem movimento: tudo zero', () => {
  const m = movimentoDasContas(MES, new Set(['vazia']));
  assert.equal(m.entrou.totalCents + m.saiu.totalCents + m.resultadoCents, 0);
});
