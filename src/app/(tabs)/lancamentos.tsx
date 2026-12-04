/** S04 — Lançamentos do mês, com busca e filtros.
 *  Estados: carregando, vazio, preenchido, nada achado, erro.
 *
 *  Sem filtro, é a lista do mês agrupada por dia. Com texto ou filtro, a
 *  mesma lista passa a mostrar só o que casa e um resumo no topo (quantos,
 *  quanto saiu, quanto entrou). "Todos os meses" tira o limite do mês: é o
 *  que responde "quanto gastei no iFood desde agosto?".
 */

import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button, Card, EmptyState, Field, SectionHeader, Txt } from '@/components/ui/primitives';
import { MonthSwitcher, nomeDoMes, OptionList, TransactionRow } from '@/components/ui/widgets';
import {
  buscarLancamentos,
  cards,
  listAccounts,
  listCategories,
  type FiltroBusca,
} from '@/data/ledger';
import { useAsync } from '@/data/use-async';
import { space, useTheme } from '@/design/theme';
import { resumirBusca } from '@/lib/busca';
import { monthStart, parse, today } from '@/lib/civil-date';
import { useDinheiro } from '@/data/privacidade';

type Tipo = NonNullable<FiltroBusca['tipo']>;

const TIPOS: Array<{ id: Tipo | 'todos'; nome: string }> = [
  { id: 'todos', nome: 'Todos' },
  { id: 'despesa', nome: 'Gastos' },
  { id: 'receita', nome: 'Entradas' },
  { id: 'transferencia', nome: 'Transferências' },
  { id: 'pagamento_fatura', nome: 'Faturas pagas' },
];

const TODAS = '__todas__';
const SEM_CATEGORIA = '__sem__';

export default function Lancamentos() {
  const { fmt } = useDinheiro();
  const t = useTheme();
  const router = useRouter();
  const [mes, setMes] = useState(monthStart(today()));

  const [texto, setTexto] = useState('');
  const [painel, setPainel] = useState(false);
  const [tipo, setTipo] = useState<Tipo | 'todos'>('todos');
  /** TODAS, SEM_CATEGORIA ou o id. */
  const [categoria, setCategoria] = useState(TODAS);
  /** TODAS, 'conta:<id>' ou 'cartao:<id>'. */
  const [origem, setOrigem] = useState(TODAS);
  const [todosOsMeses, setTodosOsMeses] = useState(false);

  const filtro: FiltroBusca = {
    texto,
    mes: todosOsMeses ? undefined : mes,
    tipo: tipo === 'todos' ? undefined : tipo,
    categoryId: categoria === TODAS ? undefined : categoria === SEM_CATEGORIA ? null : categoria,
    contaId: origem.startsWith('conta:') ? origem.slice(6) : undefined,
    cartaoId: origem.startsWith('cartao:') ? origem.slice(7) : undefined,
  };
  const qtdFiltros =
    Number(tipo !== 'todos') +
    Number(categoria !== TODAS) +
    Number(origem !== TODAS) +
    Number(todosOsMeses);
  const filtrando = texto.trim() !== '' || qtdFiltros > 0;

  const lista = useAsync(() => buscarLancamentos(filtro), ['lista', JSON.stringify(filtro)]);
  const cats = useAsync(() => listCategories(), ['cats-todas']);
  const contas = useAsync(() => listAccounts(), ['contas']);
  const cartoes = useAsync(
    async () => [...(await cards.listCards()), ...(await cards.listArchivedCards())],
    ['cartoes-todos'],
  );

  const porId = useMemo(() => {
    const m = new Map<string, { nome: string; cor: string; icone: string }>();
    for (const c of cats.data ?? []) m.set(c.id, { nome: c.nome, cor: c.cor, icone: c.icone });
    return m;
  }, [cats.data]);

  /** Agrupa por dia. O cabeçalho de data é o que torna a lista legível quando
   *  há 40 lançamentos no mês. */
  const porDia = useMemo(() => {
    const grupos = new Map<string, typeof lista.data>();
    for (const tx of lista.data ?? []) {
      const atual = grupos.get(tx.competencia) ?? [];
      atual.push(tx);
      grupos.set(tx.competencia, atual);
    }
    return [...grupos.entries()];
  }, [lista.data]);

  const resumo = useMemo(() => resumirBusca(lista.data ?? []), [lista.data]);

  // Categoria: as do tipo escolhido (gasto ou entrada); arquivadas também,
  // porque a busca é sobre o passado.
  const opcoesCategoria = [
    { id: TODAS, nome: 'Todas' },
    { id: SEM_CATEGORIA, nome: 'Sem categoria' },
    ...(cats.data ?? [])
      .filter((c) => (tipo !== 'despesa' && tipo !== 'receita' ? true : c.tipo === tipo))
      .map((c) => ({ id: c.id, nome: c.arquivada ? `${c.nome} (arquivada)` : c.nome })),
  ];
  const opcoesOrigem = [
    { id: TODAS, nome: 'Todas as contas e cartões' },
    ...(contas.data ?? []).map((c) => ({ id: `conta:${c.id}`, nome: `Conta · ${c.nome}` })),
    ...(cartoes.data ?? []).map((c) => ({ id: `cartao:${c.id}`, nome: `Cartão · ${c.nome}` })),
  ];

  function limpar() {
    setTexto('');
    setTipo('todos');
    setCategoria(TODAS);
    setOrigem(TODAS);
    setTodosOsMeses(false);
  }

  if (lista.error) {
    return (
      <View style={[styles.tela, { backgroundColor: t.bg, flex: 1 }]}>
        <Txt variant="lg" color="danger">
          Não foi possível carregar os lançamentos
        </Txt>
        <Txt variant="sm" color="textMuted" style={{ marginTop: space[2] }}>
          {lista.error.message}
        </Txt>
        <Button label="Tentar de novo" onPress={lista.reload} style={{ marginTop: space[4] }} />
      </View>
    );
  }

  const rotuloDoDia = (dia: string) =>
    todosOsMeses ? `${parse(dia).day} de ${nomeDoMes(dia)}` : `dia ${parse(dia).day}`;

  return (
    <ScrollView
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={styles.tela}
      keyboardShouldPersistTaps="handled">
      {todosOsMeses ? (
        <Txt variant="lg" style={styles.todos}>
          Todos os meses
        </Txt>
      ) : (
        <MonthSwitcher mes={mes} onChange={setMes} />
      )}

      <Field
        label="Buscar"
        value={texto}
        onChangeText={setTexto}
        placeholder="Descrição, observação ou categoria"
        autoCapitalize="none"
        maxLength={60}
      />
      <View style={styles.linha}>
        <Button
          label={qtdFiltros > 0 ? `Filtros (${qtdFiltros})` : 'Filtros'}
          variant={painel || qtdFiltros > 0 ? 'primary' : 'secondary'}
          size="sm"
          onPress={() => setPainel((p) => !p)}
          style={styles.flex}
        />
        {filtrando ? (
          <Button label="Limpar" variant="ghost" size="sm" onPress={limpar} style={styles.flex} />
        ) : null}
      </View>

      {painel ? (
        <Card style={{ marginTop: space[3] }}>
          <SectionHeader>Período</SectionHeader>
          <View style={styles.grade}>
            <Button
              label="Mês escolhido"
              size="sm"
              variant={!todosOsMeses ? 'primary' : 'secondary'}
              onPress={() => setTodosOsMeses(false)}
              style={styles.metade}
            />
            <Button
              label="Todos os meses"
              size="sm"
              variant={todosOsMeses ? 'primary' : 'secondary'}
              onPress={() => setTodosOsMeses(true)}
              style={styles.metade}
            />
          </View>

          <SectionHeader>Tipo</SectionHeader>
          <View style={styles.grade}>
            {TIPOS.map((k) => (
              <Button
                key={k.id}
                label={k.nome}
                size="sm"
                variant={tipo === k.id ? 'primary' : 'secondary'}
                onPress={() => {
                  setTipo(k.id);
                  // Categoria de outro tipo não faria sentido com o tipo novo.
                  setCategoria(TODAS);
                }}
                style={styles.metade}
              />
            ))}
          </View>

          {tipo !== 'transferencia' && tipo !== 'pagamento_fatura' ? (
            <>
              <SectionHeader>Categoria</SectionHeader>
              <OptionList
                itens={opcoesCategoria}
                selecionadoId={categoria}
                rotulo={(c) => c.nome}
                onSelect={(c) => setCategoria(c.id)}
              />
            </>
          ) : null}

          <SectionHeader>Conta ou cartão</SectionHeader>
          <OptionList
            itens={opcoesOrigem}
            selecionadoId={origem}
            rotulo={(c) => c.nome}
            onSelect={(c) => setOrigem(c.id)}
          />
          <Button
            label="Ver resultado"
            onPress={() => setPainel(false)}
            style={{ marginTop: space[3] }}
          />
        </Card>
      ) : null}

      {filtrando && lista.data ? (
        <Card style={{ marginTop: space[3] }}>
          <Txt variant="sm" color="textMuted">
            {`${resumo.quantidade} ${resumo.quantidade === 1 ? 'lançamento' : 'lançamentos'}`}
          </Txt>
          <View style={styles.linha}>
            <View style={styles.flex}>
              <Txt variant="xs" color="textMuted">
                Saiu
              </Txt>
              <Txt variant="base" color="danger" style={styles.negrito}>
                {fmt(resumo.saiuCents)}
              </Txt>
            </View>
            <View style={styles.flex}>
              <Txt variant="xs" color="textMuted">
                Entrou
              </Txt>
              <Txt variant="base" color="success" style={styles.negrito}>
                {fmt(resumo.entrouCents)}
              </Txt>
            </View>
          </View>
        </Card>
      ) : null}

      {lista.loading && !lista.data ? (
        <Txt variant="sm" color="textMuted" style={{ paddingVertical: space[6] }}>
          {'Carregando…'}
        </Txt>
      ) : porDia.length === 0 ? (
        filtrando ? (
          <EmptyState
            titulo="Nada encontrado"
            texto={
              todosOsMeses
                ? 'Nenhum lançamento casa com a busca e os filtros.'
                : 'Nada neste mês. Tente "Todos os meses" nos filtros.'
            }
            acao={{ label: 'Limpar busca e filtros', onPress: limpar }}
          />
        ) : (
          <EmptyState
            titulo="Nada lançado neste mês"
            texto="Quando você registrar um gasto ou uma entrada, ele aparece aqui, agrupado por dia."
            acao={{ label: 'Lançar agora', onPress: () => router.push('/novo') }}
          />
        )
      ) : (
        porDia.map(([dia, txs]) => (
          <View key={dia}>
            <SectionHeader>{rotuloDoDia(dia)}</SectionHeader>
            {(txs ?? []).map((tx) => (
              <TransactionRow
                key={tx.id}
                tx={tx}
                categoria={tx.categoryId ? porId.get(tx.categoryId) : undefined}
                onPress={() => router.push(`/lancamento/${tx.id}`)}
              />
            ))}
          </View>
        ))
      )}

      <Button
        label="Novo lançamento"
        onPress={() => router.push('/novo')}
        style={{ marginTop: space[6] }}
      />
      <Button
        label="Importar extrato do banco"
        variant="secondary"
        onPress={() => router.push('/importar')}
        style={{ marginTop: space[3] }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tela: { padding: space[4], paddingBottom: space[8] },
  todos: { textAlign: 'center', paddingVertical: space[2] },
  linha: { flexDirection: 'row', gap: space[2], marginTop: space[2] },
  flex: { flex: 1 },
  negrito: { fontWeight: '600' },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  metade: { flexBasis: '47%', flexGrow: 1 },
});
