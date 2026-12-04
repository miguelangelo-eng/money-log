/** Gastos fixos e parcelas em curso: o que já está comprometido todo mês.
 *
 *  Gasto fixo vem de dois jeitos:
 *  - **recorrência** lançada no app (série sem número de parcela), ainda
 *    ativa: tem ocorrência neste mês ou depois;
 *  - **detectado**: a mesma descrição (sem acento, caixa e sufixo de
 *    parcela) aparecendo UMA vez por mês em pelo menos 3 dos últimos 6
 *    meses, com valor parecido (até 20% da mediana), e vista nos últimos
 *    45 dias. "Uma vez por mês" é o que separa a assinatura do Uber: quem
 *    aparece várias vezes no mês na maioria dos meses não é fixo.
 *
 *  Parcela em curso vem de dois jeitos também:
 *  - **parcelado no app**: as parcelas futuras já existem (série
 *    materializada); falta = a soma delas;
 *  - **importado**: a descrição termina em "(n/m)" e a mais recente foi
 *    vista nos últimos 45 dias com n < m; falta = (m − n) × valor.
 */

import { addDays, addMonths, monthStart, type CivilDate } from '@/lib/civil-date';
import { normalizar } from '@/lib/extrato/regras';
import type { Cents } from '@/lib/money';

export interface LinhaDeGasto {
  id: string;
  descricao: string;
  amountCents: Cents;
  competencia: CivilDate;
  categoryId: string | null;
  creditCardId: string | null;
  seriesId: string | null;
  parcelaN: number | null;
  parcelaDe: number | null;
}

export interface GastoFixo {
  chave: string;
  nome: string;
  /** O valor mais recente: é o que vem no próximo mês. */
  valorCents: Cents;
  origem: 'recorrencia' | 'detectado';
  /** Quantos meses dos últimos 6 ele apareceu (detectado). */
  meses: number;
  ultimaData: CivilDate;
  categoryId: string | null;
  noCartao: boolean;
  /** Um lançamento dele, para abrir ao tocar. */
  ultimoId: string;
}

export interface ParcelaEmCurso {
  chave: string;
  nome: string;
  valorCents: Cents;
  /** Parcela atual e total: "7 de 10". */
  n: number;
  de: number;
  restantes: number;
  faltaCents: Cents;
  categoryId: string | null;
  noCartao: boolean;
  ultimoId: string;
}

export interface Compromissos {
  fixos: GastoFixo[];
  parcelas: ParcelaEmCurso[];
  fixosCents: Cents;
  parcelasCents: Cents;
  /** O que já sai todo mês, antes de qualquer gasto novo. */
  totalMensalCents: Cents;
  /** Soma do que falta das parcelas. */
  faltaParcelasCents: Cents;
}

export const MESES_JANELA = 6;
const MESES_MIN = 3;
const TOLERANCIA = 0.2;
const DIAS_ATIVO = 45;

const SUFIXO_PARCELA = /\s*\((\d+)\/(\d+)\)\s*$/;

/** Descrição sem o "(7/10)" do fim. */
export const nomeSemParcela = (d: string) => d.replace(SUFIXO_PARCELA, '').trim();
const chaveDe = (d: string) => normalizar(nomeSemParcela(d));

/** O primeiro dia da janela de detecção: 6 meses contando o atual. */
export const inicioDaJanela = (hoje: CivilDate) => monthStart(addMonths(hoje, -(MESES_JANELA - 1)));

function mediana(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const porData = (a: LinhaDeGasto, b: LinhaDeGasto) => a.competencia.localeCompare(b.competencia);

function agrupar<K>(xs: LinhaDeGasto[], chave: (l: LinhaDeGasto) => K | null): Map<K, LinhaDeGasto[]> {
  const m = new Map<K, LinhaDeGasto[]>();
  for (const l of xs) {
    const k = chave(l);
    if (k === null) continue;
    const g = m.get(k) ?? [];
    g.push(l);
    m.set(k, g);
  }
  for (const g of m.values()) g.sort(porData);
  return m;
}

/** `linhas`: despesas desde `inicioDaJanela(hoje)`, inclusive as futuras
 *  (parcelas e recorrências já materializadas). */
export function detectarCompromissos(linhas: LinhaDeGasto[], hoje: CivilDate): Compromissos {
  const inicio = inicioDaJanela(hoje);
  const ativoDesde = addDays(hoje, -DIAS_ATIVO);
  const mesAtual = monthStart(hoje);
  const fixos: GastoFixo[] = [];
  const parcelas: ParcelaEmCurso[] = [];

  // Parcelado no app: série com número de parcela.
  for (const [seriesId, g] of agrupar(linhas, (l) => (l.seriesId && l.parcelaN !== null ? l.seriesId : null))) {
    const futuras = g.filter((l) => l.competencia > hoje);
    if (futuras.length === 0) continue;
    const de = g[0].parcelaDe ?? g.length;
    parcelas.push({
      chave: `serie:${seriesId}`,
      nome: nomeSemParcela(g[0].descricao) || 'Compra parcelada',
      valorCents: futuras[0].amountCents,
      n: de - futuras.length,
      de,
      restantes: futuras.length,
      faltaCents: futuras.reduce((a, l) => a + l.amountCents, 0),
      categoryId: g[0].categoryId,
      noCartao: g[0].creditCardId !== null,
      ultimoId: futuras[0].id,
    });
  }

  // Importado: "(n/m)" na descrição. Mesma loja, mesmo total de parcelas e
  // mesmo valor = mesma compra.
  const importadas = agrupar(linhas, (l) => {
    if (l.seriesId || l.competencia > hoje) return null;
    const p = SUFIXO_PARCELA.exec(l.descricao);
    return p ? `${chaveDe(l.descricao)}|${p[2]}|${l.amountCents}` : null;
  });
  for (const [k, g] of importadas) {
    const ultima = g[g.length - 1];
    const [, n, de] = SUFIXO_PARCELA.exec(ultima.descricao)!.map(Number);
    if (n >= de || ultima.competencia < ativoDesde) continue;
    parcelas.push({
      chave: `importada:${k}`,
      nome: nomeSemParcela(ultima.descricao),
      valorCents: ultima.amountCents,
      n,
      de,
      restantes: de - n,
      faltaCents: (de - n) * ultima.amountCents,
      categoryId: ultima.categoryId,
      noCartao: ultima.creditCardId !== null,
      ultimoId: ultima.id,
    });
  }

  // Recorrência do app ainda ativa.
  const nomesDeRecorrencia = new Set<string>();
  for (const [seriesId, g] of agrupar(linhas, (l) => (l.seriesId && l.parcelaN === null ? l.seriesId : null))) {
    const proxima = g.find((l) => l.competencia >= mesAtual);
    if (!proxima) continue;
    const ultimaPassada = [...g].reverse().find((l) => l.competencia <= hoje) ?? proxima;
    nomesDeRecorrencia.add(chaveDe(proxima.descricao));
    fixos.push({
      chave: `serie:${seriesId}`,
      nome: proxima.descricao || 'Recorrência',
      valorCents: proxima.amountCents,
      origem: 'recorrencia',
      meses: g.filter((l) => l.competencia >= inicio && l.competencia <= hoje).length,
      ultimaData: ultimaPassada.competencia,
      categoryId: proxima.categoryId,
      noCartao: proxima.creditCardId !== null,
      ultimoId: proxima.id,
    });
  }

  // Detectado pela repetição.
  const candidatos = agrupar(linhas, (l) => {
    if (l.seriesId || l.parcelaN !== null || l.competencia > hoje || l.competencia < inicio) return null;
    if (SUFIXO_PARCELA.test(l.descricao)) return null;
    const k = chaveDe(l.descricao);
    return k === '' || nomesDeRecorrencia.has(k) ? null : k;
  });
  for (const [k, g] of candidatos) {
    const ultima = g[g.length - 1];
    if (ultima.competencia < ativoDesde) continue;
    const porMes = agrupar(g, (l) => l.competencia.slice(0, 7));
    const unicos = [...porMes.values()].filter((m) => m.length === 1).map((m) => m[0].amountCents);
    const repetidos = porMes.size - unicos.length;
    if (unicos.length < MESES_MIN || repetidos >= unicos.length) continue;
    const med = mediana(unicos);
    const parecidos = unicos.filter((v) => Math.abs(v - med) <= TOLERANCIA * med);
    if (parecidos.length < MESES_MIN) continue;
    fixos.push({
      chave: `detectado:${k}`,
      nome: ultima.descricao,
      valorCents: ultima.amountCents,
      origem: 'detectado',
      meses: porMes.size,
      ultimaData: ultima.competencia,
      categoryId: ultima.categoryId,
      noCartao: ultima.creditCardId !== null,
      ultimoId: ultima.id,
    });
  }

  fixos.sort((a, b) => b.valorCents - a.valorCents);
  parcelas.sort((a, b) => b.valorCents - a.valorCents);
  const fixosCents = fixos.reduce((a, f) => a + f.valorCents, 0);
  const parcelasCents = parcelas.reduce((a, p) => a + p.valorCents, 0);
  return {
    fixos,
    parcelas,
    fixosCents,
    parcelasCents,
    totalMensalCents: fixosCents + parcelasCents,
    faltaParcelasCents: parcelas.reduce((a, p) => a + p.faltaCents, 0),
  };
}
