/** S08 — Contas: lista com saldo de cada uma e o total. Tocar edita; as
 *  arquivadas ficam numa seção à parte, fora do total. */

import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button, Card, EmptyState, SectionHeader, Txt } from '@/components/ui/primitives';
import { accountBalances, ROTULO_TIPO_CONTA, type TipoConta } from '@/data/ledger';
import { useAsync } from '@/data/use-async';
import { space, useTheme } from '@/design/theme';
import { useDinheiro } from '@/data/privacidade';

export default function Contas() {
  const { fmt } = useDinheiro();
  const t = useTheme();
  const router = useRouter();
  const contas = useAsync(() => accountBalances(), ['saldos']);

  if (contas.error) {
    return (
      <View style={[styles.tela, { backgroundColor: t.bg, flex: 1 }]}>
        <Txt variant="lg" color="danger">
          Não foi possível carregar as contas
        </Txt>
        <Txt variant="sm" color="textMuted" style={{ marginTop: space[2] }}>
          {contas.error.message}
        </Txt>
        <Button label="Tentar de novo" onPress={contas.reload} style={{ marginTop: space[4] }} />
      </View>
    );
  }

  const todas = contas.data ?? [];
  const lista = todas.filter((c) => !c.arquivada);
  const arquivadas = todas.filter((c) => c.arquivada);
  const total = lista.reduce((a, c) => a + c.saldoCents, 0);
  const editar = (id: string) => router.push({ pathname: '/conta-nova', params: { id } });

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.tela}>
      {contas.loading && !contas.data ? (
        <Txt variant="sm" color="textMuted">
          {'Carregando…'}
        </Txt>
      ) : todas.length === 0 ? (
        <EmptyState
          titulo="Nenhuma conta"
          texto="Cadastre onde o seu dinheiro fica: banco, poupança, dinheiro vivo."
          acao={{
            label: 'Nova conta',
            onPress: () => router.push('/conta-nova'),
          }}
        />
      ) : (
        <>
          <Card>
            <Txt variant="sm" color="textMuted">
              Total nas contas
            </Txt>
            <Txt
              variant="money"
              color={total < 0 ? 'danger' : 'text'}
              style={{ marginTop: space[1] }}>
              {fmt(total)}
            </Txt>
          </Card>

          {lista.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => editar(c.id)}
              accessibilityRole="button"
              accessibilityLabel={`${c.nome}, ${fmt(c.saldoCents)}. Tocar para editar`}>
              <Card style={styles.conta}>
                <View style={styles.linha}>
                  <View style={styles.flex}>
                    <Txt variant="base" numberOfLines={1}>
                      {c.nome}
                    </Txt>
                    <Txt variant="xs" color="textMuted">
                      {ROTULO_TIPO_CONTA[c.tipo as TipoConta]}
                    </Txt>
                  </View>
                  <Txt
                    variant="base"
                    color={c.saldoCents < 0 ? 'danger' : 'text'}
                    style={{ fontWeight: '600' }}>
                    {fmt(c.saldoCents)}
                  </Txt>
                </View>
                {c.saldoCents < 0 ? (
                  <Txt variant="xs" color="danger" style={{ marginTop: space[1] }}>
                    saldo negativo
                  </Txt>
                ) : null}
              </Card>
            </Pressable>
          ))}

          {arquivadas.length > 0 ? (
            <>
              <SectionHeader>Arquivadas</SectionHeader>
              {arquivadas.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => editar(c.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.nome}, arquivada. Tocar para editar ou desarquivar`}>
                  <Card style={styles.conta}>
                    <Txt variant="base" color="textMuted" numberOfLines={1}>
                      {c.nome}
                    </Txt>
                    <Txt variant="xs" color="textMuted">
                      {`${ROTULO_TIPO_CONTA[c.tipo as TipoConta]} · arquivada`}
                    </Txt>
                  </Card>
                </Pressable>
              ))}
            </>
          ) : null}

          <Button
            label="Nova conta"
            variant="secondary"
            onPress={() => router.push('/conta-nova')}
            style={{ marginTop: space[3] }}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tela: { padding: space[4], paddingBottom: space[8], gap: space[2] },
  conta: { marginTop: space[1] },
  linha: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
});
