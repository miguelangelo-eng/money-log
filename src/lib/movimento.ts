/** Movimento da conta: o dinheiro que de fato entrou e saiu de um conjunto
 *  de contas no mês. É a leitura do extrato do banco, diferente da de
 *  "Gastos" (por competência, onde a compra no cartão conta no dia dela):
 *
 *  - compra no cartão não mexe na conta (não tem account_id); o que sai é o
 *    PAGAMENTO da fatura;
 *  - transferência para fora do conjunto é saída, de fora para dentro é
 *    entrada (caixinha, outra conta). Entre duas contas do conjunto não é
 *    nada: o dinheiro não saiu, só mudou de lugar.
 */

import type { Cents } from '@/lib/money';

export interface LinhaDeMovimento {
  kind: 'despesa' | 'receita' | 'transferencia' | 'pagamento_fatura';
  amountCents: Cents;
  accountId: string | null;
  transferAccountId: string | null;
}

export interface Movimento {
  entrou: { receitasCents: Cents; transferenciasCents: Cents; totalCents: Cents };
  saiu: { gastosCents: Cents; faturasCents: Cents; transferenciasCents: Cents; totalCents: Cents };
  resultadoCents: Cents;
}

export function movimentoDasContas(linhas: LinhaDeMovimento[], contas: Set<string>): Movimento {
  const dentro = (id: string | null) => id !== null && contas.has(id);
  let receitas = 0;
  let recebidas = 0;
  let gastos = 0;
  let faturas = 0;
  let enviadas = 0;

  for (const l of linhas) {
    switch (l.kind) {
      case 'receita':
        if (dentro(l.accountId)) receitas += l.amountCents;
        break;
      case 'despesa':
        if (dentro(l.accountId)) gastos += l.amountCents;
        break;
      case 'pagamento_fatura':
        if (dentro(l.accountId)) faturas += l.amountCents;
        break;
      case 'transferencia': {
        const sai = dentro(l.accountId);
        const chega = dentro(l.transferAccountId);
        if (sai && !chega) enviadas += l.amountCents;
        if (chega && !sai) recebidas += l.amountCents;
        break;
      }
    }
  }

  const entrou = receitas + recebidas;
  const saiu = gastos + faturas + enviadas;
  return {
    entrou: { receitasCents: receitas, transferenciasCents: recebidas, totalCents: entrou },
    saiu: { gastosCents: gastos, faturasCents: faturas, transferenciasCents: enviadas, totalCents: saiu },
    resultadoCents: entrou - saiu,
  };
}
