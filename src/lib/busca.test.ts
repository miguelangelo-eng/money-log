import { test } from 'node:test';
import assert from 'node:assert/strict';

import { casaTexto, resumirBusca } from './busca';

test('texto: ignora acento, maiúscula e espaço repetido', () => {
  assert.equal(casaTexto('  FARMÁCIA ', ['farmacia do bairro']), true);
  assert.equal(casaTexto('farmacia', ['Farmácia Central']), true);
  assert.equal(casaTexto('padaria', ['Farmácia Central']), false);
});

test('texto: toda palavra precisa aparecer, em qualquer campo', () => {
  const campos = ['Loja Fictícia', null, 'Mercado'];
  assert.equal(casaTexto('loja mercado', campos), true);
  assert.equal(casaTexto('loja lazer', campos), false);
});

test('texto vazio casa com tudo', () => {
  assert.equal(casaTexto('   ', ['qualquer']), true);
  assert.equal(casaTexto('', []), true);
});

test('resumo: só despesa é saída e só receita é entrada', () => {
  const r = resumirBusca([
    { kind: 'despesa', amountCents: 1000 },
    { kind: 'despesa', amountCents: 250 },
    { kind: 'receita', amountCents: 5000 },
    { kind: 'transferencia', amountCents: 9999 },
    { kind: 'pagamento_fatura', amountCents: 7777 },
  ]);
  assert.deepEqual(r, { quantidade: 5, saiuCents: 1250, entrouCents: 5000 });
});
