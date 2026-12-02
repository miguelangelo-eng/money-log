/** S14 — Nova categoria, ou editar uma (com `?id=`).
 *
 *  Na edição o tipo não muda: os lançamentos da categoria são daquele tipo.
 *
 *  A cor vem dos 8 slots categóricos validados (ordem fixa, separação para
 *  daltonismo medida), não de um seletor livre: cor escolhida à mão quase
 *  sempre cai perto de outra e some no relatório.
 *
 *  Ícone de um catálogo fechado (src/lib/categoria-icones.ts), mostrado já na
 *  cor escolhida: é assim que ele vai aparecer na lista de lançamentos.
 */

import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import { corNoModo, IconeCategoria } from '@/components/ui/icone-categoria';
import { Button, Field, SectionHeader, Txt } from '@/components/ui/primitives';
import { addCategory, arquivarCategoria, listCategories, updateCategory } from '@/data/ledger';
import { useAsync } from '@/data/use-async';
import { categorical, radius, space, TARGET_MIN, useMode, useTheme } from '@/design/theme';
import { ICONE_PADRAO, ICONES_CATEGORIA } from '@/lib/categoria-icones';

type Glifo = ComponentProps<typeof Ionicons>['name'];

const NOMES_COR = ['azul', 'laranja', 'verde-água', 'amarelo', 'rosa', 'verde', 'roxo', 'vermelho'];

export default function NovaCategoria() {
  const t = useTheme();
  const modo = useMode();
  const router = useRouter();
  const params = useLocalSearchParams<{ tipo?: string; id?: string }>();
  const id = params.id;
  const editando = !!id;
  const cats = useAsync(
    () => (id ? listCategories() : Promise.resolve([])),
    ['cat-edit', id ?? null],
  );
  const atual = id ? (cats.data?.find((c) => c.id === id) ?? null) : null;
  const [pronto, setPronto] = useState(!editando);

  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<'despesa' | 'receita'>(
    params.tipo === 'receita' ? 'receita' : 'despesa',
  );
  // Guarda o hex do modo claro, como a semente: é o valor de referência dos
  // slots; o escuro é o mesmo slot com outro passo.
  const [cor, setCor] = useState<string>(categorical.light[0]);
  const [icone, setIcone] = useState<string>(ICONE_PADRAO);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Preenche uma vez, quando a categoria chega.
  useEffect(() => {
    if (!atual || pronto) return;
    setNome(atual.nome);
    setTipo(atual.tipo);
    setCor(atual.cor);
    setIcone(atual.icone);
    setPronto(true);
  }, [atual, pronto]);

  function sair() {
    if (router.canGoBack()) router.back();
    else router.replace('/categorias');
  }

  async function salvar() {
    setTentou(true);
    if (nome.trim() === '') return;
    setSalvando(true);
    setErro(null);
    try {
      if (id) await updateCategory(id, { nome, cor, icone });
      else await addCategory({ nome, tipo, cor, icone });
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
      await arquivarCategoria(atual.id, !atual.arquivada);
      sair();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setSalvando(false);
    }
  }

  if (editando && !pronto) {
    return (
      <View style={[styles.tela, { backgroundColor: t.bg, flex: 1 }]}>
        <Stack.Screen options={{ title: 'Editar categoria' }} />
        <Txt variant="sm" color={cats.error || (!cats.loading && !atual) ? 'danger' : 'textMuted'}>
          {cats.error
            ? cats.error.message
            : !cats.loading && !atual
              ? 'Categoria não encontrada.'
              : 'Carregando…'}
        </Txt>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={styles.tela}
      keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: editando ? 'Editar categoria' : 'Nova categoria' }} />
      <Field
        label="Nome"
        value={nome}
        onChangeText={setNome}
        placeholder={tipo === 'despesa' ? 'Ex.: Pet, Academia' : 'Ex.: Freelas'}
        maxLength={30}
        erro={tentou && nome.trim() === '' ? 'Dê um nome à categoria.' : null}
      />

      {editando ? null : <SectionHeader>Tipo</SectionHeader>}
      {editando ? null : (
        <View style={styles.linha}>
          <Button
            label="Despesa"
            size="sm"
            variant={tipo === 'despesa' ? 'primary' : 'secondary'}
            onPress={() => setTipo('despesa')}
            style={styles.flex}
          />
          <Button
            label="Receita"
            size="sm"
            variant={tipo === 'receita' ? 'primary' : 'secondary'}
            onPress={() => setTipo('receita')}
            style={styles.flex}
          />
        </View>
      )}

      <SectionHeader>Cor</SectionHeader>
      <View style={styles.cores}>
        {categorical.light.map((hex, i) => {
          const ativa = hex === cor;
          return (
            <Pressable
              key={hex}
              onPress={() => setCor(hex)}
              accessibilityRole="radio"
              accessibilityLabel={NOMES_COR[i]}
              accessibilityState={{ selected: ativa }}
              style={[
                styles.cor,
                {
                  backgroundColor: hex,
                  borderColor: ativa ? t.text : t.surface,
                  borderWidth: ativa ? 3 : 2,
                },
              ]}>
              {/* Selecionada tem marca, não só a borda. A marca vai num círculo
                  na cor da superfície: branco direto sobre o amarelo (#eda100)
                  ficaria em ~2:1, abaixo do piso. */}
              {ativa ? (
                <View style={[styles.marca, { backgroundColor: t.surface }]}>
                  <Txt variant="sm" style={{ fontWeight: '700' }}>
                    {'✓'}
                  </Txt>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <SectionHeader>Ícone</SectionHeader>
      <View style={styles.cores}>
        {ICONES_CATEGORIA.map((i) => {
          const ativo = i.chave === icone;
          return (
            <Pressable
              key={i.chave}
              onPress={() => setIcone(i.chave)}
              accessibilityRole="radio"
              accessibilityLabel={i.rotulo}
              accessibilityState={{ selected: ativo }}
              style={[
                styles.cor,
                {
                  backgroundColor: ativo ? t.surfaceSunken : 'transparent',
                  borderColor: ativo ? t.accent : t.border,
                  borderWidth: ativo ? 2 : StyleSheet.hairlineWidth,
                },
              ]}>
              <Ionicons name={i.glifo as Glifo} size={22} color={corNoModo(cor, modo)} />
            </Pressable>
          );
        })}
      </View>

      {/* Prévia: como a categoria vai aparecer nas listas. */}
      <View style={styles.previa}>
        <IconeCategoria icone={icone} cor={cor} />
        <Txt variant="base">{nome.trim() || 'Nova categoria'}</Txt>
      </View>

      {erro ? (
        <Txt variant="sm" color="danger" style={{ marginTop: space[2] }}>
          {erro}
        </Txt>
      ) : null}

      <Button
        label={editando ? 'Salvar alterações' : 'Salvar categoria'}
        onPress={salvar}
        loading={salvando}
        disabled={salvando}
        size="lg"
        style={{ marginTop: space[4] }}
      />
      {atual ? (
        <>
          <Button
            label={atual.arquivada ? 'Desarquivar categoria' : 'Arquivar categoria'}
            variant="secondary"
            onPress={alternarArquivo}
            disabled={salvando}
            style={{ marginTop: space[3] }}
          />
          <Txt variant="xs" color="textMuted" style={{ marginTop: space[2] }}>
            {atual.arquivada
              ? 'Arquivada: não aparece para escolher nem é sugerida na importação.'
              : 'Arquivar esconde a categoria das escolhas; lançamentos antigos e relatórios continuam com ela.'}
          </Txt>
        </>
      ) : null}
      <Button label="Cancelar" variant="ghost" onPress={sair} style={{ marginTop: space[2] }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tela: { padding: space[4], paddingBottom: space[8] },
  linha: { flexDirection: 'row', gap: space[2] },
  flex: { flex: 1 },
  cores: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
    marginTop: space[2],
  },
  previa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    marginTop: space[4],
  },
  marca: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cor: {
    width: TARGET_MIN,
    height: TARGET_MIN,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
