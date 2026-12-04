import { test } from 'node:test';
import assert from 'node:assert/strict';

import { detectarCompromissos, inicioDaJanela, type LinhaDeGasto } from './fixos';

const HOJE = '2026-11-20';
let seq = 0;
const g = (descricao: string, amountCents: number, competencia: string, extra: Partial<LinhaDeGasto> = {}): LinhaDeGasto => ({
  id: `t${++seq}`,
  descricao,
  amountCents,
  competencia,
  categoryId: null,
  creditCardId: 'cartao',
  seriesId: null,
  parcelaN: null,
  parcelaDe: null,
  ...extra,
});
const mensal = (descricao: string, valores: Array<[string, number]>) =>
  valores.map(([data, v]) => g(descricao, v, data));

test('janela: 6 meses contando o atual', () => {
  assert.equal(inicioDaJanela(HOJE), '2026-06-01');
});

test('detecta assinatura: uma vez por mês, valor parecido, 3 meses ou mais', () => {
  const r = detectarCompromissos(
    mensal('Streaming Fictício', [
      ['2026-08-12', 2190],
      ['2026-09-12', 2190],
      ['2026-10-12', 2390], // reajuste de 9%: ainda parecido
      ['2026-11-12', 2390],
    ]),
    HOJE,
  );
  assert.equal(r.fixos.length, 1);
  assert.deepEqual(
    [r.fixos[0].nome, r.fixos[0].valorCents, r.fixos[0].origem, r.fixos[0].meses],
    ['Streaming Fictício', 2390, 'detectado', 4],
  );
  assert.equal(r.totalMensalCents, 2390);
});

test('acento e caixa diferentes são a mesma assinatura', () => {
  const r = detectarCompromissos(
    [g('ACADEMIA BÁSICA', 9990, '2026-09-05'), g('Academia Basica', 9990, '2026-10-05'), g('academia basica', 9990, '2026-11-05')],
    HOJE,
  );
  assert.equal(r.fixos.length, 1);
});

test('não é fixo: só 2 meses, valor que varia muito, várias vezes por mês, ou parado há tempo', () => {
  const doisMeses = mensal('Loja A', [
    ['2026-10-01', 1000],
    ['2026-11-01', 1000],
  ]);
  const variaMuito = mensal('Mercado B', [
    ['2026-09-03', 10000],
    ['2026-10-03', 25000],
    ['2026-11-03', 4000],
  ]);
  // Transporte: várias corridas na maioria dos meses.
  const varias = [
    ...mensal('App de Corrida', [
      ['2026-09-01', 1500],
      ['2026-09-08', 1500],
      ['2026-10-01', 1500],
      ['2026-10-09', 1500],
      ['2026-11-01', 1500],
      ['2026-11-02', 1500],
    ]),
    g('App de Corrida', 1500, '2026-08-01'),
  ];
  const parado = mensal('Clube Antigo', [
    ['2026-06-10', 5000],
    ['2026-07-10', 5000],
    ['2026-08-10', 5000],
  ]);
  const r = detectarCompromissos([...doisMeses, ...variaMuito, ...varias, ...parado], HOJE);
  assert.deepEqual(r.fixos, []);
});

test('aparece uma vez em metade dos meses e várias na outra metade: não é fixo', () => {
  const linhas = [
    ...mensal('Padaria do Bairro', [
      ['2026-06-03', 1500],
      ['2026-07-03', 1500],
      ['2026-08-03', 1500],
    ]),
    ...['09', '10', '11'].flatMap((m) => [
      g('Padaria do Bairro', 1500, `2026-${m}-03`),
      g('Padaria do Bairro', 1500, `2026-${m}-17`),
    ]),
  ];
  assert.deepEqual(detectarCompromissos(linhas, HOJE).fixos, []);
});

test('fora da janela de 6 meses não conta', () => {
  const r = detectarCompromissos(
    mensal('Revista', [
      ['2026-03-01', 1000],
      ['2026-04-01', 1000],
      ['2026-11-01', 1000],
    ]),
    HOJE,
  );
  assert.deepEqual(r.fixos, []);
});

test('recorrência do app: ativa se tem ocorrência neste mês ou depois', () => {
  const ativa = [
    g('Aluguel', 150000, '2026-10-05', { seriesId: 's1', creditCardId: null }),
    g('Aluguel', 150000, '2026-11-05', { seriesId: 's1', creditCardId: null }),
    g('Aluguel', 160000, '2026-12-05', { seriesId: 's1', creditCardId: null }),
  ];
  const encerrada = [g('Curso', 30000, '2026-09-05', { seriesId: 's2' })];
  const r = detectarCompromissos([...ativa, ...encerrada], HOJE);
  assert.equal(r.fixos.length, 1);
  assert.deepEqual(
    [r.fixos[0].origem, r.fixos[0].valorCents, r.fixos[0].noCartao, r.fixos[0].ultimaData],
    ['recorrencia', 150000, false, '2026-11-05'],
  );
});

test('parcelado no app: falta = parcelas futuras', () => {
  const serie = [1, 2, 3, 4].map((n) =>
    g('Geladeira', 25000, `2026-${String(9 + n).padStart(2, '0')}-10`, { seriesId: 'p1', parcelaN: n, parcelaDe: 4 }),
  ); // out, nov, dez, jan
  const r = detectarCompromissos(serie, HOJE);
  assert.equal(r.fixos.length, 0);
  assert.deepEqual(
    [r.parcelas[0].n, r.parcelas[0].de, r.parcelas[0].restantes, r.parcelas[0].faltaCents],
    [2, 4, 2, 50000],
  );
});

test('parcelado importado: "(n/m)" na descrição; terminada ou parada some', () => {
  const emCurso = [
    g('Loja de Móveis (6/10)', 12000, '2026-10-13'),
    g('Loja de Móveis (7/10)', 12000, '2026-11-13'),
  ];
  const terminada = [g('Celular (12/12)', 8000, '2026-11-13')];
  const parada = [g('Bicicleta (3/5)', 5000, '2026-07-13')];
  const r = detectarCompromissos([...emCurso, ...terminada, ...parada], HOJE);
  assert.equal(r.parcelas.length, 1);
  assert.deepEqual(
    [r.parcelas[0].nome, r.parcelas[0].n, r.parcelas[0].restantes, r.parcelas[0].faltaCents],
    ['Loja de Móveis', 7, 3, 36000],
  );
  // Parcela não vira "gasto fixo" mesmo aparecendo todo mês.
  assert.deepEqual(r.fixos, []);
});

test('totais: o que sai todo mês e o que falta das parcelas', () => {
  const r = detectarCompromissos(
    [
      ...mensal('Streaming', [
        ['2026-09-01', 2000],
        ['2026-10-01', 2000],
        ['2026-11-01', 2000],
      ]),
      g('TV (2/3)', 10000, '2026-11-02'),
    ],
    HOJE,
  );
  assert.deepEqual(
    [r.fixosCents, r.parcelasCents, r.totalMensalCents, r.faltaParcelasCents],
    [2000, 10000, 12000, 10000],
  );
});
