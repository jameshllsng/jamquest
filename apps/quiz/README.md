# FACERES Quiz

Aplicação web para condução de gincanas acadêmicas da FACERES, desenvolvida com foco em tablets, operação offline e uma experiência visual dinâmica para mediadores e equipes. É a primeira distribuição da plataforma [JamQuest](../../README.md).

## Destaques

- PWA instalável, preparada para uso offline após a primeira abertura.
- Persistência local com IndexedDB para perguntas, rodadas, placares e histórico.
- Perguntas publicadas pelo painel JamQuest e guardadas no tablet; o app também traz um banco inicial embutido.
- Sorteio equilibrado que evita repetição na mesma rodada e prioriza perguntas menos utilizadas.
- Controle de placar para duas equipes com confirmações de ações sensíveis.
- Correção de pontuação com desfazer do último ponto e registro do evento de reversão.
- Histórico por rodada, incluindo perguntas utilizadas e placar final.
- Interface responsiva para tablets em retrato e paisagem.
- Suporte a tela cheia, animações reduzidas quando solicitado pelo dispositivo e identidade visual inspirada na FACERES.

## Experiência do quiz

O mediador seleciona o tema da pergunta conforme a dinâmica da gincana. A resposta permanece em uma área fixa e é revelada enquanto a lupa é pressionada, evitando que o dedo cubra o conteúdo no tablet.

As ações de pontuação exigem confirmação. O sistema destaca visualmente situações que merecem atenção, como avançar sem pontuar ou conceder mais de um ponto para uma equipe na mesma pergunta.

## Decisões técnicas

| Necessidade              | Solução                                                       |
| ------------------------ | ------------------------------------------------------------- |
| Uso sem conexão          | PWA com Service Worker e cache de arquivos estáticos          |
| Dados locais no tablet   | IndexedDB                                                     |
| Atualização de perguntas | Publicação do painel (Supabase), com JSON embutido de reserva |
| Evitar repetições        | Histórico de uso por pergunta e seleção aleatória equilibrada |
| Correção de placar       | Eventos de pontuação e eventos de reversão                    |
| Interface leve           | TypeScript, Vite e CSS nativo, sem framework de interface     |

## Estrutura

```text
src/
  distributions/
    faceres/      # configuração, identidade e questions.json da distribuição
  db/             # abertura e estrutura do IndexedDB
  services/       # regras de perguntas e rodadas no tablet
  main.ts         # composição da aplicação FACERES
  style.css       # identidade visual, animações e responsividade
public/           # arquivos públicos e ícone do PWA
```

## Atualizar as perguntas dos tablets

1. Edite as perguntas no painel (`pnpm dev:panel`) e clique em **Publicar**.
2. Na primeira vez, digite no tablet o código de acesso da distribuição em **Sobre → Código de acesso**. O código é gerado no painel e fica guardado só no aparelho; ele nunca vai no código do app.

Sempre que a tela inicial abre com internet (no máximo a cada 5 minutos), o app confere se há uma publicação nova, baixa e troca as perguntas. A troca nunca acontece durante uma rodada em andamento. Sem internet, o tablet continua com as últimas perguntas baixadas. O histórico, os placares e as rodadas são mantidos.

Enquanto o tablet não tiver código, ele usa as perguntas de `src/distributions/faceres/questions.json`, incluídas no app. Depois da primeira publicação baixada, as perguntas publicadas têm prioridade.

## Deploy

O deploy no Netlify é definido em `netlify.toml`, na raiz do repositório: build de `apps/quiz`, publicação de `apps/quiz/dist` e cabeçalhos que fazem o PWA buscar versões novas.

## App Android

O mesmo quiz também é distribuído como app Android (Capacitor), em `android/`. O tablet instala o APK uma única vez:

```text
https://github.com/jameshllsng/jamquest/releases/latest/download/faceres-quiz.apk
```

Depois disso, o app se atualiza sozinho:

- O build do Netlify publica `/app-update/manifest.json` e um zip com o quiz (`pnpm build:update`).
- Ao abrir com internet, o app compara a versão do manifest com a sua, baixa a nova em segundo plano e troca na tela inicial, nunca durante uma rodada. Se a nova versão falhar ao abrir, volta para a anterior.
- As perguntas publicadas seguem a mesma regra de troca descrita acima.

Um APK novo só é necessário quando a parte nativa muda (plugins, ícone, permissões, `capacitor.config.ts`). Nesse caso:

1. Aumente a versão em `package.json` e em `src/distributions/faceres/config.ts`.
2. Envie para a `main` e crie a tag `quiz-v<versão>` (ex.: `git tag quiz-v1.2.0 && git push origin quiz-v1.2.0`).
3. O GitHub Actions (`.github/workflows/android.yml`) gera o APK assinado e publica uma Release.
4. No tablet, abra o link acima e instale por cima do app atual. Os dados são mantidos.

A chave de assinatura fica nos secrets do repositório e precisa estar guardada fora dele: sem ela, o tablet não aceita APKs novos.

Para mexer na parte nativa localmente (requer Android Studio): `pnpm android:sync` e abra `android/` no Android Studio.
