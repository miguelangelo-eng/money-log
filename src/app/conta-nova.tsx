/** S09 — Nova conta, ou editar uma (com `?id=`).
 *
 *  Na edição o valor é o SALDO INICIAL, o ponto de partida: os lançamentos
 *  somam e subtraem a partir dele. Mudá-lo desloca o saldo de hoje pela
 *  mesma diferença — é assim que se acerta uma conta que não bate com o
 *  banco. Arquivar só com saldo zero (regra no repositório).
 */

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { MoneyInput } from '@/components/ui/money-input';
import { Button, Field, SectionHeader, Txt } from '@/components/ui/primitives';
import {
  accountBalances,
  addAccount,
  arquivarConta,
  ROTULO_TIPO_CONTA,
  TIPOS_CONTA,
  updateAccount,
  type TipoConta,
} from '@/data/ledger';
import { useAsync } from '@/data/use-async';
import { space, useTheme } from '@/design/theme';
import { formatCents } from '@/lib/money';

export default function NovaConta() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editando = !!id;

  const contas = useAsync(() => (id ? accountBalances() : Promise.resolve([])), ['conta-edit', id ?? null]);
  const atual = id ? (contas.data?.find((c) => c.id === id) ?? null) : null;

  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<TipoConta>('corrente');
  const [saldo, setSaldo] = useState(0);
  // A entrada de valor só digita positivo; o sinal é uma escolha explícita.
  const [negativo, setNegativo] = useState(false);
  const [pronto, setPronto] = useState(!editando);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Preenche uma vez, quando a conta chega.
  useEffect(() => {
    if (!atual || pronto) return;
    setNome(atual.nome);
    setTipo(atual.tipo as TipoConta);
    setSaldo(Math.abs(atual.saldoInicialCents));
    setNegativo(atual.saldoInicialCents < 0);
    setPronto(true);
  }, [atual, pronto]);

  function sair() {
    if (router.canGoBack()) router.back();
    else router.replace('/contas');
  }

  async function salvar() {
    setTentou(true);
    if (nome.trim() === '') return;
    setSalvando(true);
    setErro(null);
    try {
      const input = { nome, tipo, saldoInicialCents: negativo ? -saldo : saldo };
      if (id) await updateAccount(id, input);
      else await addAccount(input);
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
      await arquivarConta(atual.id, !atual.arquivada);
      sair();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setSalvando(false);
    }
  }

  if (editando && !pronto) {
    return (
      <View style={[styles.tela, { backgroundColor: t.bg, flex: 1 }]}>
        <Stack.Screen options={{ title: 'Editar conta' }} />
        <Txt variant="sm" color={contas.error || (!contas.loading && !atual) ? 'danger' : 'textMuted'}>
          {contas.error
            ? contas.error.message
            : !contas.loading && !atual
              ? 'Conta não encontrada.'
              : 'Carregando…'}
        </Txt>
      </View>
    );
  }

  const saldoInicial = negativo ? -saldo : saldo;
  // Saldo de hoje com o saldo inicial digitado: a diferença desloca tudo.
  const saldoHoje = atual ? atual.saldoCents - atual.saldoInicialCents + saldoInicial : null;

  return (
    <ScrollView
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={styles.tela}
      keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: editando ? 'Editar conta' : 'Nova conta' }} />
      <Field
        label="Nome da conta"
        value={nome}
        onChangeText={setNome}
        placeholder="Ex.: Nubank, Poupança, Carteira"
        maxLength={40}
        erro={tentou && nome.trim() === '' ? 'Dê um nome à conta.' : null}
      />

      <SectionHeader>Tipo</SectionHeader>
      <View style={styles.grade}>
        {TIPOS_CONTA.map((k) => (
          <Button
            key={k}
            label={ROTULO_TIPO_CONTA[k]}
            size="sm"
            variant={tipo === k ? 'primary' : 'secondary'}
            onPress={() => setTipo(k)}
            style={styles.metade}
          />
        ))}
      </View>

      <SectionHeader>{editando ? 'Saldo inicial' : 'Saldo hoje'}</SectionHeader>
      <MoneyInput valueCents={saldo} onChange={setSaldo} kind="neutro" />
      <View style={styles.grade}>
        <Button
          label="Positivo"
          size="sm"
          variant={!negativo ? 'primary' : 'secondary'}
          onPress={() => setNegativo(false)}
          style={styles.metade}
        />
        <Button
          label="Negativo"
          size="sm"
          variant={negativo ? 'primary' : 'secondary'}
          onPress={() => setNegativo(true)}
          style={styles.metade}
        />
      </View>
      <Txt variant="xs" color="textMuted" style={{ marginTop: space[2] }}>
        {saldoHoje !== null
          ? `Com este saldo inicial, a conta fica hoje em ${formatCents(saldoHoje)}.`
          : negativo && saldo > 0
            ? `A conta começa em ${formatCents(-saldo)} (cheque especial, por exemplo).`
            : 'O saldo de hoje é o ponto de partida; os lançamentos somam e subtraem a partir dele.'}
      </Txt>

      {erro ? (
        <Txt variant="sm" color="danger" style={{ marginTop: space[2] }}>
          {erro}
        </Txt>
      ) : null}

      <Button
        label={editando ? 'Salvar alterações' : 'Salvar conta'}
        onPress={salvar}
        loading={salvando}
        disabled={salvando}
        size="lg"
        style={{ marginTop: space[4] }}
      />
      {atual ? (
        <>
          <Button
            label={atual.arquivada ? 'Desarquivar conta' : 'Arquivar conta'}
            variant="secondary"
            onPress={alternarArquivo}
            disabled={salvando}
            style={{ marginTop: space[3] }}
          />
          <Txt variant="xs" color="textMuted" style={{ marginTop: space[2] }}>
            {atual.arquivada
              ? 'Arquivada: não aparece para escolher em lançamentos nem na importação.'
              : 'Arquivar esconde a conta das escolhas; os lançamentos antigos continuam. Só com saldo zero.'}
          </Txt>
        </>
      ) : null}
      <Button label="Cancelar" variant="ghost" onPress={sair} style={{ marginTop: space[2] }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tela: { padding: space[4], paddingBottom: space[8] },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[2] },
  metade: { flexBasis: '47%', flexGrow: 1 },
});
