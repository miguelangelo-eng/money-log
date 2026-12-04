/** Gastos fixos e parcelas em curso: o que já sai todo mês antes de
 *  qualquer gasto novo. A detecção está em src/lib/fixos.ts; tocar numa
 *  linha abre um lançamento dela. */

import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { IconeCategoria } from '@/components/ui/icone-categoria';
import { Button, Card, EmptyState, Row, SectionHeader, Txt } from '@/components/ui/primitives';
import { compromissos, listCategories } from '@/data/ledger';
import { useAsync } from '@/data/use-async';
import { space, useTheme } from '@/design/theme';
import { formatCents } from '@/lib/money';

export default function Fixos() {
  const t = useTheme();
  const router = useRouter();
  const dados = useAsync(() => compromissos(), ['compromissos']);
  const cats = useAsync(() => listCategories(), ['cats-todas']);

  const porId = useMemo(
    () => new Map((cats.data ?? []).map((c) => [c.id, c] as const)),
    [cats.data],
  );

  if (dados.error) {
    return (
      <View style={[styles.tela, { backgroundColor: t.bg, flex: 1 }]}>
        <Txt variant="lg" color="danger">
          Não foi possível carregar os gastos fixos
        </Txt>
        <Txt variant="sm" color="textMuted" style={{ marginTop: space[2] }}>
          {dados.error.message}
        </Txt>
        <Button label="Tentar de novo" onPress={dados.reload} style={{ marginTop: space[4] }} />
      </View>
    );
  }

  const c = dados.data;
  if (!c) {
    return (
      <View style={[styles.tela, { backgroundColor: t.bg, flex: 1 }]}>
        <Txt variant="sm" color="textMuted">
          {'Carregando…'}
        </Txt>
      </View>
    );
  }

  const icone = (categoryId: string | null) => {
    const cat = categoryId ? porId.get(categoryId) : undefined;
    return <IconeCategoria icone={cat?.icone} cor={cat?.cor ?? null} />;
  };
  const abrir = (id: string) => router.push(`/lancamento/${id}`);

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.tela}>
      {c.fixos.length === 0 && c.parcelas.length === 0 ? (
        <EmptyState
          titulo="Nenhum gasto fixo encontrado"
          texto="Aparecem aqui as recorrências que você lançou, o que se repete uma vez por mês em 3 dos últimos 6 meses e as compras parceladas em andamento."
        />
      ) : (
        <>
          <Card>
            <Txt variant="sm" color="textMuted">
              Já comprometido todo mês
            </Txt>
            <Txt variant="money" style={{ marginTop: space[1] }}>
              {formatCents(c.totalMensalCents)}
            </Txt>
            <Txt variant="xs" color="textMuted" style={{ marginTop: space[1] }}>
              {`Fixos ${formatCents(c.fixosCents)} · parcelas ${formatCents(c.parcelasCents)}`}
            </Txt>
            {c.faltaParcelasCents > 0 ? (
              <Txt variant="xs" color="textMuted" style={{ marginTop: space[1] }}>
                {`Ainda faltam ${formatCents(c.faltaParcelasCents)} das parcelas.`}
              </Txt>
            ) : null}
          </Card>

          {c.fixos.length > 0 ? (
            <>
              <SectionHeader>{`Assinaturas e contas fixas (${c.fixos.length})`}</SectionHeader>
              {c.fixos.map((f) => (
                <Row
                  key={f.chave}
                  onPress={() => abrir(f.ultimoId)}
                  accessibilityLabel={`${f.nome}, ${formatCents(f.valorCents)} por mês`}>
                  {icone(f.categoryId)}
                  <View style={styles.flex}>
                    <Txt variant="base" numberOfLines={1}>
                      {f.nome}
                    </Txt>
                    <Txt variant="xs" color="textMuted">
                      {[
                        f.origem === 'recorrencia' ? '↻ recorrência' : `visto em ${f.meses} meses`,
                        f.noCartao ? 'cartão' : 'conta',
                      ].join(' · ')}
                    </Txt>
                  </View>
                  <Txt variant="base" style={styles.valor}>
                    {formatCents(f.valorCents)}
                  </Txt>
                </Row>
              ))}
            </>
          ) : null}

          {c.parcelas.length > 0 ? (
            <>
              <SectionHeader>{`Parcelas em andamento (${c.parcelas.length})`}</SectionHeader>
              {c.parcelas.map((p) => (
                <Row
                  key={p.chave}
                  onPress={() => abrir(p.ultimoId)}
                  accessibilityLabel={`${p.nome}, parcela ${p.n} de ${p.de}, ${formatCents(p.valorCents)} por mês, faltam ${formatCents(p.faltaCents)}`}>
                  {icone(p.categoryId)}
                  <View style={styles.flex}>
                    <Txt variant="base" numberOfLines={1}>
                      {p.nome}
                    </Txt>
                    <Txt variant="xs" color="textMuted">
                      {`${p.n}/${p.de} · ${p.restantes === 1 ? 'falta 1' : `faltam ${p.restantes}`} (${formatCents(p.faltaCents)})`}
                    </Txt>
                  </View>
                  <Txt variant="base" style={styles.valor}>
                    {formatCents(p.valorCents)}
                  </Txt>
                </Row>
              ))}
            </>
          ) : null}

          <Txt variant="xs" color="textMuted" style={{ marginTop: space[4] }}>
            Detectado = mesma descrição uma vez por mês, com valor parecido, em pelo menos 3 dos
            últimos 6 meses, e vista nos últimos 45 dias. O valor mostrado é o da última cobrança.
          </Txt>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tela: { padding: space[4], paddingBottom: space[8] },
  flex: { flex: 1 },
  valor: { fontWeight: '600' },
});
