/** S15 — Relatórios. Três leituras:
 *
 *  - Mês · Gastos: por competência (a compra no cartão conta no dia dela).
 *    É a pergunta "quanto eu gastei e com o quê";
 *  - Mês · Movimento da conta: o dinheiro que de fato entrou e saiu de uma
 *    conta (src/lib/movimento.ts) — a leitura do extrato do banco, com a
 *    fatura paga e a caixinha;
 *  - Ano: gastos por categoria no ano, mês a mês, com a média por mês
 *    (src/lib/anual.ts).
 *
 *  Gráficos, conforme replica/design/components.md:
 *   - barras receita × despesa, par polar azul↔vermelho (medido: ΔE 21,6 sob
 *     protanopia, contra 7,2 do verde↔vermelho);
 *   - lista ranqueada de categorias, hue única, porque o comprimento da barra
 *     já carrega a magnitude e gastar o canal de cor para repetir isso é
 *     desperdício. A identidade vem do nome.
 *   - rosca COM DESTAQUE (src/components/ui/rosca.tsx): a leitura de relance
 *     de "como está dividido". Uma fatia por vez na cor da categoria, o resto
 *     em cinza; tocar numa fatia ou numa linha da lista troca a selecionada.
 *     Até 6 fatias (5 + "Outras"); com menos de 3, sem rosca — a lista basta.
 *
 *  A lista ranqueada é a visão de tabela da rosca, e é ela que responde "qual
 *  categoria me sangrou": comparar ângulos parecidos não é tarefa de rosca.
 */

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { IconeCategoria } from '@/components/ui/icone-categoria';
import { Button, Card, EmptyState, SectionHeader, Txt } from '@/components/ui/primitives';
import { Rosca, type FatiaDaRosca } from '@/components/ui/rosca';
import { MonthSwitcher, nomeDoMes, OptionList } from '@/components/ui/widgets';
import {
  expensesByCategory,
  gastosDoAno,
  listAccounts,
  monthTotals,
  movimentoDoMes,
} from '@/data/ledger';
import { useAsync } from '@/data/use-async';
import { polar, radius, space, useMode, useTheme } from '@/design/theme';
import { monthStart, parse, today } from '@/lib/civil-date';
import { useDinheiro } from '@/data/privacidade';
import { agruparParaRosca, FATIAS_MIN, ID_OUTRAS } from '@/lib/rosca';

const SEM_CATEGORIA = '__sem_categoria__';
const TODAS_AS_CONTAS = '__todas__';
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

type Visao = 'gastos' | 'movimento' | 'ano';

export default function Relatorios() {
  const t = useTheme();
  const router = useRouter();
  const [visao, setVisao] = useState<Visao>('gastos');
  const [mes, setMes] = useState(monthStart(today()));
  const [ano, setAno] = useState(parse(today()).year);

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.tela}>
      <View style={styles.abas} accessibilityRole="tablist">
        {(
          [
            ['gastos', 'Gastos'],
            ['movimento', 'Movimento'],
            ['ano', 'Ano'],
          ] as const
        ).map(([k, rotulo]) => (
          <Button
            key={k}
            label={rotulo}
            size="sm"
            variant={visao === k ? 'primary' : 'secondary'}
            onPress={() => setVisao(k)}
            style={styles.flex}
          />
        ))}
      </View>

      {visao === 'ano' ? (
        <>
          <View style={styles.seletorAno}>
            <Button label={'‹'} variant="ghost" size="sm" onPress={() => setAno(ano - 1)} />
            <Txt variant="lg" style={styles.anoRotulo}>
              {String(ano)}
            </Txt>
            <Button label={'›'} variant="ghost" size="sm" onPress={() => setAno(ano + 1)} />
          </View>
          <VisaoAnual ano={ano} />
        </>
      ) : (
        <>
          <MonthSwitcher mes={mes} onChange={setMes} />
          {visao === 'gastos' ? <GastosDoMes mes={mes} /> : <MovimentoDaConta mes={mes} />}
        </>
      )}

      <Button
        label="Gastos fixos e parcelas"
        variant="secondary"
        onPress={() => router.push('/fixos')}
        style={{ marginTop: space[6] }}
      />
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------
// Mês · Gastos
// ---------------------------------------------------------------------------

function GastosDoMes({ mes }: { mes: string }) {
  const { fmt } = useDinheiro();
  const t = useTheme();
  const mode = useMode();
  const [selecionado, setSelecionado] = useState<{ mes: string; id: string } | null>(null);

  const totais = useAsync(() => monthTotals(mes), ['tot', mes]);
  const porCategoria = useAsync(() => expensesByCategory(mes), ['cat', mes]);

  const erro = totais.error ?? porCategoria.error;
  if (erro) {
    return (
      <Erro
        mensagem={erro.message}
        onRetry={() => {
          totais.reload();
          porCategoria.reload();
        }}
      />
    );
  }

  const receita = totais.data?.receitaCents ?? 0;
  const despesa = totais.data?.despesaCents ?? 0;
  const maiorTotal = Math.max(receita, despesa, 1);
  const fatias = porCategoria.data ?? [];
  const maiorFatia = Math.max(...fatias.map((f) => f.totalCents), 1);
  const cores = polar[mode];

  // Rosca: 5 maiores + "Outras". O id de cada fatia é o da categoria.
  const idDe = (f: { categoryId: string | null }) => f.categoryId ?? SEM_CATEGORIA;
  const grupos = agruparParaRosca(fatias.map((f) => ({ ...f, id: idDe(f) })));
  const fatiasDaRosca: FatiaDaRosca[] = grupos.map((g) =>
    'agrupadas' in g
      ? { id: ID_OUTRAS, nome: `Outras (${g.agrupadas})`, cor: null, totalCents: g.totalCents }
      : { id: g.id, nome: g.nome, cor: g.categoryId ? g.cor : null, totalCents: g.totalCents },
  );
  const naRosca = new Set(fatiasDaRosca.map((f) => f.id));
  /** Selecionar uma categoria que caiu em "Outras" destaca "Outras". */
  const fatiaDe = (id: string) => (naRosca.has(id) ? id : ID_OUTRAS);
  // A seleção vale só para o mês em que foi feita.
  const escolhida = selecionado?.mes === mes ? selecionado.id : null;
  const selecionadaEfetiva =
    escolhida && fatiasDaRosca.some((f) => f.id === fatiaDe(escolhida))
      ? fatiaDe(escolhida)
      : (fatiasDaRosca[0]?.id ?? '');

  if (!totais.loading && receita === 0 && despesa === 0) {
    return (
      <EmptyState
        titulo={`Sem dados em ${nomeDoMes(mes)}`}
        texto="O relatório aparece assim que houver lançamento no mês."
      />
    );
  }

  return (
    <>
      <Card>
        <Txt variant="sm" color="textMuted">
          Entrou e saiu
        </Txt>
        {/* Legenda sempre presente com 2 séries, e cada barra tem rótulo
            direto: identidade nunca depende só da cor. */}
        <Barra
          rotulo="Entrou"
          valor={receita}
          fracao={receita / maiorTotal}
          cor={cores.receita}
          trilha={t.surfaceSunken}
        />
        <Barra
          rotulo="Saiu"
          valor={despesa}
          fracao={despesa / maiorTotal}
          cor={cores.despesa}
          trilha={t.surfaceSunken}
        />
        <Txt variant="sm" style={{ marginTop: space[3], fontWeight: '600' }}>
          {`Resultado: ${fmt(receita - despesa)}`}
        </Txt>
        <Txt variant="xs" color="textMuted" style={{ marginTop: space[2] }}>
          Compra no cartão conta no dia da compra. Para ver o que saiu da conta, use "Movimento".
        </Txt>
      </Card>

      <SectionHeader>Para onde foi o dinheiro</SectionHeader>
      {fatiasDaRosca.length >= FATIAS_MIN ? (
        <Rosca
          fatias={fatiasDaRosca}
          selecionadoId={selecionadaEfetiva}
          onSelect={(id) => setSelecionado({ mes, id })}
        />
      ) : null}
      {porCategoria.loading && !porCategoria.data ? (
        <Txt variant="sm" color="textMuted">
          {'Carregando…'}
        </Txt>
      ) : fatias.length === 0 ? (
        <Txt variant="sm" color="textMuted">
          Nenhuma despesa neste mês.
        </Txt>
      ) : (
        fatias.map((f) => {
          const ativa =
            fatiasDaRosca.length >= FATIAS_MIN && fatiaDe(idDe(f)) === selecionadaEfetiva;
          return (
            <Pressable
              key={idDe(f)}
              onPress={() => setSelecionado({ mes, id: idDe(f) })}
              accessibilityRole="button"
              accessibilityState={{ selected: ativa }}
              style={[styles.itemCategoria, ativa ? { backgroundColor: t.surfaceSunken } : null]}>
              <IconeCategoria icone={f.icone} cor={f.categoryId ? f.cor : null} />
              <View style={styles.flex}>
                <Barra
                  rotulo={f.nome}
                  valor={f.totalCents}
                  fracao={f.totalCents / maiorFatia}
                  // Hue única de propósito: o comprimento já diz a magnitude.
                  cor={t.accent}
                  trilha={t.surfaceSunken}
                  destaque={ativa}
                />
              </View>
            </Pressable>
          );
        })
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Mês · Movimento da conta
// ---------------------------------------------------------------------------

function MovimentoDaConta({ mes }: { mes: string }) {
  const { fmt } = useDinheiro();
  const t = useTheme();
  const mode = useMode();
  const [escolhida, setEscolhida] = useState<string | null>(null);

  const contas = useAsync(() => listAccounts(), ['contas']);
  const ativas = (contas.data ?? []).filter((c) => !c.arquivada);
  // Padrão: a primeira conta corrente — é onde o extrato do banco mora.
  const padrao = ativas.find((c) => c.tipo === 'corrente')?.id ?? ativas[0]?.id ?? TODAS_AS_CONTAS;
  const contaId = escolhida ?? padrao;

  const mov = useAsync(
    () => movimentoDoMes(mes, contaId === TODAS_AS_CONTAS ? undefined : contaId),
    ['mov', mes, contaId],
  );

  if (mov.error || contas.error) {
    return (
      <Erro
        mensagem={(mov.error ?? contas.error)!.message}
        onRetry={() => {
          contas.reload();
          mov.reload();
        }}
      />
    );
  }

  const m = mov.data;
  const cores = polar[mode];
  const maior = Math.max(m?.entrou.totalCents ?? 0, m?.saiu.totalCents ?? 0, 1);
  const opcoes = [
    ...ativas.map((c) => ({ id: c.id, nome: c.nome })),
    { id: TODAS_AS_CONTAS, nome: 'Todas as contas juntas' },
  ];

  return (
    <>
      {m ? (
        <Card>
          <Txt variant="sm" color="textMuted">
            Entrou e saiu da conta
          </Txt>
          <Barra
            rotulo="Entrou"
            valor={m.entrou.totalCents}
            fracao={m.entrou.totalCents / maior}
            cor={cores.receita}
            trilha={t.surfaceSunken}
          />
          <Detalhe rotulo="Receitas" valor={m.entrou.receitasCents} />
          <Detalhe rotulo="Transferências recebidas" valor={m.entrou.transferenciasCents} />
          <Barra
            rotulo="Saiu"
            valor={m.saiu.totalCents}
            fracao={m.saiu.totalCents / maior}
            cor={cores.despesa}
            trilha={t.surfaceSunken}
          />
          <Detalhe rotulo="Gastos (débito, Pix, boleto)" valor={m.saiu.gastosCents} />
          <Detalhe rotulo="Faturas de cartão pagas" valor={m.saiu.faturasCents} />
          <Detalhe rotulo="Transferências enviadas" valor={m.saiu.transferenciasCents} />
          <Txt variant="sm" style={{ marginTop: space[3], fontWeight: '600' }}>
            {`Resultado: ${fmt(m.resultadoCents)}`}
          </Txt>
          <Txt variant="xs" color="textMuted" style={{ marginTop: space[2] }}>
            {contaId === TODAS_AS_CONTAS
              ? 'Todas as contas juntas: transferência entre elas não conta, o dinheiro só mudou de lugar.'
              : 'Como no extrato do banco: compra no cartão aparece quando a fatura é paga, e a caixinha conta como transferência.'}
          </Txt>
        </Card>
      ) : (
        <Txt variant="sm" color="textMuted">
          {'Carregando…'}
        </Txt>
      )}

      <SectionHeader>Conta</SectionHeader>
      <OptionList
        itens={opcoes}
        selecionadoId={contaId}
        rotulo={(c) => c.nome}
        onSelect={(c) => setEscolhida(c.id)}
      />
    </>
  );
}

function Detalhe({ rotulo, valor }: { rotulo: string; valor: number }) {
  const { fmt } = useDinheiro();
  if (valor === 0) return null;
  return (
    <View style={styles.detalhe} accessibilityLabel={`${rotulo}: ${fmt(valor)}`}>
      <Txt variant="xs" color="textMuted" style={styles.flex} numberOfLines={1}>
        {rotulo}
      </Txt>
      <Txt variant="xs" color="textMuted">
        {fmt(valor)}
      </Txt>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Ano
// ---------------------------------------------------------------------------

function VisaoAnual({ ano }: { ano: number }) {
  const { fmt } = useDinheiro();
  const t = useTheme();
  const mode = useMode();
  const [aberta, setAberta] = useState<string | null>(null);
  const dados = useAsync(() => gastosDoAno(ano), ['ano', ano]);

  if (dados.error) return <Erro mensagem={dados.error.message} onRetry={dados.reload} />;
  const a = dados.data;
  if (!a) {
    return (
      <Txt variant="sm" color="textMuted">
        {'Carregando…'}
      </Txt>
    );
  }
  if (a.despesaCents === 0 && a.receitaCents === 0) {
    return (
      <EmptyState
        titulo={`Sem dados em ${ano}`}
        texto="A visão do ano aparece assim que houver lançamento."
      />
    );
  }

  const cores = polar[mode];
  const maiorAno = Math.max(a.receitaCents, a.despesaCents, 1);
  // Mês a mês: do primeiro ao último mês com algum lançamento.
  const comDados = a.despesaPorMes
    .map((v, i) => v + a.receitaPorMes[i])
    .flatMap((v, i) => (v > 0 ? [i] : []));
  const meses = Array.from(
    { length: comDados[comDados.length - 1] - comDados[0] + 1 },
    (_, k) => comDados[0] + k,
  );
  const maiorMes = Math.max(...a.despesaPorMes, 1);
  const maiorCat = Math.max(...a.categorias.map((c) => c.totalCents), 1);

  return (
    <>
      <Card>
        <Txt variant="sm" color="textMuted">
          {`Entrou e saiu em ${ano}`}
        </Txt>
        <Barra
          rotulo="Entrou"
          valor={a.receitaCents}
          fracao={a.receitaCents / maiorAno}
          cor={cores.receita}
          trilha={t.surfaceSunken}
        />
        <Barra
          rotulo="Saiu"
          valor={a.despesaCents}
          fracao={a.despesaCents / maiorAno}
          cor={cores.despesa}
          trilha={t.surfaceSunken}
        />
        <Txt variant="sm" style={{ marginTop: space[3], fontWeight: '600' }}>
          {`Resultado: ${fmt(a.receitaCents - a.despesaCents)}`}
        </Txt>
        {a.mesesContados > 0 ? (
          <Txt variant="sm" style={{ marginTop: space[1] }}>
            {`Gasto médio: ${fmt(a.mediaDespesaCents)} por mês`}
          </Txt>
        ) : null}
        {a.mesesContados > 0 ? (
          <Txt variant="xs" color="textMuted" style={{ marginTop: space[1] }}>
            {`Média de ${a.mesesContados} ${a.mesesContados === 1 ? 'mês' : 'meses'}, desde o primeiro lançamento do ano.`}
          </Txt>
        ) : null}
      </Card>

      <SectionHeader>Gastos mês a mês</SectionHeader>
      {meses.map((i) => (
        <Barra
          key={i}
          rotulo={MESES_CURTOS[i]}
          valor={a.despesaPorMes[i]}
          fracao={a.despesaPorMes[i] / maiorMes}
          cor={cores.despesa}
          trilha={t.surfaceSunken}
        />
      ))}

      <SectionHeader>Por categoria</SectionHeader>
      {a.categorias.map((c) => {
        const id = c.categoryId ?? SEM_CATEGORIA;
        const expandida = aberta === id;
        return (
          <Pressable
            key={id}
            onPress={() => setAberta(expandida ? null : id)}
            accessibilityRole="button"
            accessibilityState={{ expanded: expandida }}
            accessibilityHint="Mostra o valor de cada mês"
            style={[styles.itemCategoria, expandida ? { backgroundColor: t.surfaceSunken } : null]}>
            <IconeCategoria icone={c.icone} cor={c.categoryId ? c.cor : null} />
            <View style={styles.flex}>
              <Barra
                rotulo={c.nome}
                valor={c.totalCents}
                fracao={c.totalCents / maiorCat}
                cor={t.accent}
                trilha={t.surfaceSunken}
                destaque={expandida}
              />
              <Txt variant="xs" color="textMuted" style={{ marginTop: space[1] }}>
                {`média ${fmt(c.mediaCents)}/mês`}
              </Txt>
              {expandida ? (
                <Txt variant="xs" style={{ marginTop: space[1] }}>
                  {c.porMes
                    .flatMap((v, i) => (v > 0 ? [`${MESES_CURTOS[i]} ${fmt(v)}`] : []))
                    .join(' · ')}
                </Txt>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------

function Erro({ mensagem, onRetry }: { mensagem: string; onRetry: () => void }) {
  return (
    <View>
      <Txt variant="lg" color="danger">
        Não foi possível montar o relatório
      </Txt>
      <Txt variant="sm" color="textMuted" style={{ marginTop: space[2] }}>
        {mensagem}
      </Txt>
      <Button label="Tentar de novo" onPress={onRetry} style={{ marginTop: space[4] }} />
    </View>
  );
}

function Barra({
  rotulo,
  valor,
  fracao,
  cor,
  trilha,
  destaque,
}: {
  rotulo: string;
  valor: number;
  fracao: number;
  cor: string;
  trilha: string;
  destaque?: boolean;
}) {
  const { fmt } = useDinheiro();
  const largura = `${Math.max(2, Math.min(100, fracao * 100))}%` as const;
  return (
    <View style={{ marginTop: space[3] }} accessibilityLabel={`${rotulo}: ${fmt(valor)}`}>
      <View style={styles.rotuloLinha}>
        <Txt
          variant="sm"
          numberOfLines={1}
          style={[styles.rotulo, destaque ? { fontWeight: '700' } : null]}>
          {rotulo}
        </Txt>
        <Txt variant="sm" style={{ fontWeight: '600' }}>
          {fmt(valor)}
        </Txt>
      </View>
      <View style={[styles.trilha, { backgroundColor: trilha }]}>
        {/* Extremidade arredondada ancorada na linha de base, 2px de gap na
            cor da superfície: especificação de marca do dataviz. */}
        <View style={[styles.preenchimento, { width: largura, backgroundColor: cor }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { padding: space[4], paddingBottom: space[8] },
  abas: { flexDirection: 'row', gap: space[2], marginBottom: space[2] },
  flex: { flex: 1 },
  seletorAno: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  anoRotulo: { flex: 1, textAlign: 'center' },
  rotuloLinha: { flexDirection: 'row', justifyContent: 'space-between', gap: space[3] },
  rotulo: { flex: 1 },
  trilha: { height: 10, borderRadius: radius.pill, marginTop: space[1], overflow: 'hidden' },
  preenchimento: { height: '100%', borderRadius: radius.pill },
  detalhe: { flexDirection: 'row', gap: space[3], marginTop: space[1], paddingLeft: space[2] },
  itemCategoria: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[2],
    paddingBottom: space[2],
    borderRadius: radius.md,
  },
});
