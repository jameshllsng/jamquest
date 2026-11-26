# JamQuest

Plataforma de quizzes para gincanas e eventos, com app offline para tablet e painel de gestão de perguntas por empresa. Desenvolvida pela Jam.

Cada empresa recebe uma **distribuição**: o mesmo núcleo de quiz com identidade visual, temas e banco de perguntas próprios. A primeira distribuição é o [FACERES Quiz](apps/quiz/README.md).

## Estrutura

Monorepo com workspaces do pnpm:

```text
apps/
  quiz/     # @jamquest/quiz — app do quiz (PWA offline para tablet)
packages/
  core/     # @jamquest/core — tipos, validação e hash das perguntas,
            # contrato de distribuição (compartilhado entre os apps)
```

## Roadmap

1. ✅ Workspaces e pacote `core` compartilhado.
2. Banco no Supabase com as perguntas de cada distribuição, protegidas por código de acesso.
3. Painel admin (`apps/panel`) para editar as perguntas de cada distribuição.
4. Publicação de versões das perguntas, baixadas pelo app sem reinstalar.
5. Métricas de uso e app nativo com atualização remota.

## Stack

`TypeScript` · `Vite` · `IndexedDB` · `PWA` · `CSS nativo` · `pnpm workspaces`

## Desenvolvimento

```bash
pnpm install
pnpm dev        # roda o app do quiz
```

Para verificar todos os pacotes (tipos, lint e build):

```bash
pnpm check
```
