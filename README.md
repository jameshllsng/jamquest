# FACERES Quiz

Aplicação web para condução de gincanas acadêmicas da FACERES, desenvolvida com foco em tablets, operação offline e uma experiência visual dinâmica para mediadores e equipes.

## Destaques

- PWA instalável, preparada para uso offline após a primeira abertura.
- Persistência local com IndexedDB para perguntas, rodadas, placares e histórico.
- Banco de perguntas incluído no app: cada tablet carrega as perguntas sozinho, sem servidor.
- Importação manual de arquivo JSON como alternativa.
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

| Necessidade              | Solução                                                        |
| ------------------------ | -------------------------------------------------------------- |
| Uso sem conexão          | PWA com Service Worker e cache de arquivos estáticos           |
| Dados locais no tablet   | IndexedDB                                                      |
| Atualização de perguntas | JSON embutido no build, aplicado por versão; importação manual |
| Evitar repetições        | Histórico de uso por pergunta e seleção aleatória equilibrada  |
| Correção de placar       | Eventos de pontuação e eventos de reversão                     |
| Interface leve           | TypeScript, Vite e CSS nativo, sem framework de interface      |

## Arquitetura

```text
src/
  core/                         # contratos independentes de distribuição
  distributions/
    faceres/                    # configuração, identidade e questions.json da distribuição
  db/                           # abertura e estrutura do IndexedDB
  services/                     # regras genéricas de perguntas e rodadas
  types/                        # contratos e modelos TypeScript
  main.ts                       # composição da aplicação FACERES
  style.css                     # identidade visual, animações e responsividade
public/         # arquivos públicos e ícone do PWA
```

O projeto trata a FACERES como a primeira distribuição da plataforma JamQuest, desenvolvida pela Jam. A configuração centraliza identidade, versão, PWA, tema e armazenamento local, preparando o código para outras distribuições sem alterar o núcleo do quiz.

## Atualizar as perguntas dos tablets

1. Edite `src/distributions/faceres/questions.json`.
2. Aumente a versão em `package.json` e em `src/distributions/faceres/config.ts`.
3. Rode `pnpm check` (valida o build) e publique o app.

Na próxima vez que cada tablet abrir o app com internet, ele baixa a nova versão e troca as perguntas automaticamente na tela inicial. A troca nunca acontece durante uma rodada em andamento; fica para quando a rodada for encerrada. O histórico, os placares e as rodadas são mantidos.

Um arquivo importado manualmente pelo botão **Importar arquivo de perguntas** continua valendo até que uma versão do app com perguntas diferentes seja publicada.

## Stack

`TypeScript` · `Vite` · `IndexedDB` · `PWA` · `CSS nativo`

## Desenvolvimento

```bash
pnpm install
pnpm dev
```

Para verificar o projeto:

```bash
pnpm check
```
