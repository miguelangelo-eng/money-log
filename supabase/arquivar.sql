-- Arquivar categoria (2026-12-02) — para um projeto Supabase CRIADO ANTES
-- desta versão. Projeto novo já recebe isto pelo replica/schema.sql.
--
-- Colar no SQL Editor e rodar. Pode rodar mais de uma vez.
--
-- O push grava só as colunas que existem no servidor (as outras são
-- ignoradas em silêncio): sem esta coluna, a categoria arquivada no
-- celular voltaria desarquivada num aparelho restaurado do backup.

alter table public.categories add column if not exists arquivada boolean not null default false;
