/** S11 — Cadastrar cartão, ou editar um (com `?id=`).
 *
 *  Na edição, fechamento e vencimento novos valem para as faturas que ainda
 *  vão ser criadas; as que já existem guardam as datas delas.
 *
 *  Além do formulário, uma prévia ao vivo: em que fatura uma compra de hoje
 *  entraria e quando ela vence. O erro mais comum aqui é inverter
 *  fechamento e vencimento, e a prévia o torna visível antes de salvar.
 */

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { Button, Card, Field, SectionHeader, Txt } from '@/components/ui/primitives';
import { MoneyInput } from '@/components/ui/money-input';
import { diaMes, mesCurto, OptionList } from '@/components/ui/widgets';
import { cards, listAccounts } from '@/data/ledger';
import { useAsync } from '@/data/use-async';
import { space, useTheme } from '@/design/theme';
import { today } from '@/lib/civil-date';
import { invoiceForPurchase } from '@/lib/invoice';

/** '05' -> 5; vazio ou fora de 1..31 -> null. */
function dia(txt: string): number | null {
  if (!/^\d{1,2}$/.test(txt)) return null;
  const n = Number(txt);
  return n >= 1 && n <= 31 ? n : null;
}

export default function NovoCartao() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editando = !!id;
  const existente = useAsync(() => (id ? cards.getCard(id) : Promise.resolve(null)), ['cartao-edit', id ?? null]);
  const atual = existente.data;
  const [pronto, setPronto] = useState(!editando);

  const [nome, setNome] = useState('');
  const [limite, setLimite] = useState(0);
  const [fechamentoTxt, setFechamentoTxt] = useState('');
  const [vencimentoTxt, setVencimentoTxt] = useState('');
  const [contaId, setContaId] = useState<string | null>(null);
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const contas = useAsync(() => listAccounts(), ['contas']);
  // Conta arquivada não se escolhe, a não ser a que já paga este cartão.
  const opcoesConta = (contas.data ?? []).filter(
    (c) => !c.arquivada || c.id === atual?.contaPagamentoId,
  );
  const contaEfetiva = contaId ?? opcoesConta[0]?.id ?? null;

  // Preenche uma vez, quando o cartão chega.
  useEffect(() => {
    if (!atual || pronto) return;
    setNome(atual.nome);
    setLimite(atual.limiteCents);
    setFechamentoTxt(String(atual.diaFechamento));
    setVencimentoTxt(String(atual.diaVencimento));
    setContaId(atual.contaPagamentoId);
    setPronto(true);
  }, [atual, pronto]);

  const fechamento = dia(fechamentoTxt);
  const vencimento = dia(vencimentoTxt);

  // Erros só aparecem depois da primeira tentativa: vermelho num campo que a
  // pessoa ainda nem começou a preencher é ruído.
  const erroNome = tentouSalvar && nome.trim() === '' ? 'Dê um nome ao cartão.' : null;
  const erroFech = tentouSalvar && fechamento === null ? 'Um dia entre 1 e 31.' : null;
  const erroVenc = tentouSalvar && vencimento === null ? 'Um dia entre 1 e 31.' : null;

  const previa =
    fechamento !== null && vencimento !== null
      ? invoiceForPurchase(today(), { diaFechamento: fechamento, diaVencimento: vencimento })
      : null;

  function sair() {
    if (router.canGoBack()) router.back();
    else router.replace('/cartoes');
  }

  async function salvar() {
    setTentouSalvar(true);
    if (nome.trim() === '' || fechamento === null || vencimento === null) return;
    setSalvando(true);
    setErro(null);
    try {
      const input = {
        nome,
        limiteCents: limite,
        diaFechamento: fechamento,
        diaVencimento: vencimento,
        contaPagamentoId: contaEfetiva,
      };
      if (id) await cards.updateCard(id, input);
      else await cards.addCard(input);
      sair();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setSalvando(false);
    }
  }

  async function alternarArquivo() {
    if (!atual) return;
    setSalvando(true);
    setErro(null);
    try {
      await cards.arquivarCartao(atual.id, !atual.arquivado, today());
      // Arquivado sai da lista de cartões: volta para ela, não para a fatura.
      router.replace('/cartoes');
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setSalvando(false);
    }
  }

  if (editando && !pronto) {
    return (
      <View style={[styles.tela, { backgroundColor: t.bg, flex: 1 }]}>
        <Stack.Screen options={{ title: 'Editar cartão' }} />
        <Txt
          variant="sm"
          color={existente.error || (!existente.loading && !atual) ? 'danger' : 'textMuted'}>
          {existente.error
            ? existente.error.message
            : !existente.loading && !atual
              ? 'Cartão não encontrado.'
              : 'Carregando…'}
        </Txt>
      </View>
    );
  }

  const mudouCiclo =
    !!atual &&
    ((fechamento !== null && fechamento !== atual.diaFechamento) ||
      (vencimento !== null && vencimento !== atual.diaVencimento));

  return (
    <ScrollView
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={styles.tela}
      keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: editando ? 'Editar cartão' : 'Novo cartão' }} />
      <Field
        label="Nome do cartão"
        value={nome}
        onChangeText={setNome}
        placeholder="Ex.: Nubank, Inter"
        maxLength={40}
        erro={erroNome}
      />

      <Txt variant="sm" style={{ fontWeight: '600' }}>
        Limite
      </Txt>
      <MoneyInput valueCents={limite} onChange={setLimite} kind="neutro" />

      <View style={styles.dias}>
        <View style={styles.flex}>
          <Field
            label="Fecha no dia"
            value={fechamentoTxt}
            onChangeText={setFechamentoTxt}
            keyboardType="number-pad"
            maxLength={2}
            erro={erroFech}
          />
        </View>
        <View style={styles.flex}>
          <Field
            label="Vence no dia"
            value={vencimentoTxt}
            onChangeText={setVencimentoTxt}
            keyboardType="number-pad"
            maxLength={2}
            erro={erroVenc}
          />
        </View>
      </View>

      {previa ? (
        <Card style={{ marginBottom: space[3] }}>
          <Txt variant="sm">
            {`Uma compra hoje entra na fatura de ${mesCurto(previa.mesReferencia)}, ` +
              `que fecha em ${diaMes(previa.dataFechamento)} e vence em ${diaMes(previa.dataVencimento)}.`}
          </Txt>
          {fechamento !== null && fechamento > 28 ? (
            <Txt variant="xs" color="textMuted" style={{ marginTop: space[2] }}>
              {`Nos meses sem dia ${fechamento}, a fatura fecha no último dia do mês.`}
            </Txt>
          ) : null}
          {mudouCiclo ? (
            <Txt variant="xs" color="textMuted" style={{ marginTop: space[2] }}>
              As faturas que já existem ficam com as datas delas; os dias novos valem a partir da
              próxima fatura criada.
            </Txt>
          ) : null}
        </Card>
      ) : null}

      {opcoesConta.length > 0 ? (
        <>
          <SectionHeader>Conta que paga a fatura</SectionHeader>
          <OptionList
            itens={opcoesConta}
            selecionadoId={contaEfetiva}
            rotulo={(c) => c.nome}
            onSelect={(c) => setContaId(c.id)}
          />
        </>
      ) : null}

      {erro ? (
        <Txt variant="sm" color="danger" style={{ marginTop: space[2] }}>
          {erro}
        </Txt>
      ) : null}

      <Button
        label={editando ? 'Salvar alterações' : 'Salvar cartão'}
        onPress={salvar}
        loading={salvando}
        disabled={salvando}
        size="lg"
        style={{ marginTop: space[4] }}
      />
      {atual ? (
        <>
          <Button
            label={atual.arquivado ? 'Desarquivar cartão' : 'Arquivar cartão'}
            variant="secondary"
            onPress={alternarArquivo}
            disabled={salvando}
            style={{ marginTop: space[3] }}
          />
          <Txt variant="xs" color="textMuted" style={{ marginTop: space[2] }}>
            {atual.arquivado
              ? 'Arquivado: não aparece na lista de cartões nem para escolher.'
              : 'Arquivar esconde o cartão; as compras antigas continuam. Só sem fatura devendo.'}
          </Txt>
        </>
      ) : null}
      <Button label="Cancelar" variant="ghost" onPress={sair} style={{ marginTop: space[2] }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tela: { padding: space[4], paddingBottom: space[8] },
  dias: { flexDirection: 'row', gap: space[3], marginTop: space[3] },
  flex: { flex: 1 },
});
