# MaturityEx: landing page

Site de apresentação do MaturityEx, publicado em **https://www.maturityex.com.br/**.

É uma página estática em português (pt-BR) hospedada na Cloudflare, no Worker `maturityex` (Workers & Pages), com static assets. Não há etapa de build de framework: o conteúdo é HTML, CSS e JS escritos à mão, e a página monta a si mesma a partir de um `<template>`.

## Estrutura

```
public/                 código-fonte do site (o que você edita)
  index.html            a página (HTML + CSS + JS inline)
  favicon.ico
  _headers              cache longo para /assets/*
  assets/               imagens WebP, vídeos MP4, fonte Inter (woff2), ícones PNG
dist/                   gerado por ./build; é o que vai para a Cloudflare (não versionado)
docs/adr/               decisões de arquitetura (ADR)
tests/                  testes unitários (tests/unit) e web (tests/web)
apps-script/Code.gs     cópia de referência do Apps Script que recebe o formulário e as métricas
build                   monta o dist/ e valida o que pode ser publicado
deploy                  roda o build e publica
validation              mede desempenho com o Lighthouse
wrangler.jsonc          configuração do Worker (publica ./dist)
CLAUDE.md               contexto do projeto para o Claude Code
```

## Requisitos

- Node.js (usado via `npx`: Wrangler e Lighthouse)
- Acesso à conta Cloudflare: `npx wrangler login`
- Chrome ou Chromium, só para o `./validation`

## Como trabalhar

1. Edite os arquivos em `public/`.
2. Gere o `dist/`:
   ```bash
   ./build
   ```
3. Para ver localmente:
   ```bash
   npx wrangler dev
   ```
   O site abre em `http://localhost:8787`.
4. Meça o desempenho (veja abaixo) e publique.

### `./build`

Recria `dist/` copiando só o necessário: `index.html`, `favicon.ico`, `_headers` e os assets `.webp`, `.mp4`, `.woff2` e `.png`. O build falha, e o `dist/` não deve ser publicado, se encontrar:

- asset referenciado no HTML que não existe;
- asset órfão (no `dist/`, mas não usado pelo HTML);
- imagem, vídeo ou fonte embutida em base64 no HTML;
- `index.html` acima de 300 KiB ou algum asset acima de 600 KiB.

Arquivos fora da lista permitida (como `.DS_Store` ou originais em JPG) são ignorados.

### `./deploy`

Roda `./build` e, em seguida, `npx wrangler deploy`. **Publica em produção.** Para reverter:

```bash
npx wrangler rollback --name maturityex
```

## Desempenho

O site segue a [ADR 0001](docs/adr/0001-requisitos-de-desempenho-do-site.md), que exige, em celular:

| Critério | Limite |
|---|---|
| Desempenho | ≥ 90 |
| FCP | ≤ 1,8 s |
| LCP | ≤ 2,5 s |
| Speed Index | ≤ 3,4 s |
| TBT | ≤ 200 ms |
| CLS | ≤ 0,1 |
| Acessibilidade, Boas práticas, SEO | ≥ 95 |
| Peso total na primeira carga | ≤ 1 MiB |

Referência atual (PageSpeed Insights, celular, 14/12/2026): 100 em todas as categorias, FCP/LCP de 1,1 s.

Para medir com o Lighthouse local:

```bash
CHROME_PATH=/snap/bin/chromium ./validation                  # produção, celular
CHROME_PATH=/snap/bin/chromium ./validation http://localhost:8787/   # local
./validation https://exemplo.com desktop                     # outra URL e formato
```

O script imprime `OK` ou `FAIL` por critério e sai com código 1 se algum falhar. Os relatórios ficam em `.lighthouse/`. O Lighthouse rodando em máquina local costuma ser mais pessimista que o PageSpeed do Google; use-o para comparar antes e depois de uma mudança.

Regras para manter o desempenho:

- Não embutir imagens, vídeos ou fontes em base64 no HTML.
- Imagens em WebP com `width`/`height`; as abaixo da dobra carregam sob demanda.
- Vídeos com `preload="none"` e poster leve.
- Evitar CSS e JS que bloqueiam a renderização.

## Testes

```bash
npm install          # uma vez (puppeteer-core)
npm run test:unit    # análise do HTML/CSS, sem navegador
npm run test:web     # navegador real em 320, 340, 360 e 390 px, mais desktop (1280 px)
npm test             # os dois
```

Os testes web rodam o `./build` e servem o `dist/` localmente; precisam de Chrome/Chromium (`CHROME_PATH=/snap/bin/chromium`). Cobrem o comportamento no celular:

- antes de rolar, o cabeçalho não mostra "Teste grátis" (o CTA da primeira dobra continua);
- ao rolar, a logo e o botão "Teste grátis" do menu fixo ficam lado a lado, numa linha só;
- "Maturidade atual" e "Maturidade Meta" ficam dentro do quadro;
- o carrossel não mostra o título "Gestor experiente..." nem o subtítulo (o `h2` continua no DOM para leitores de tela);
- a página não ganha rolagem horizontal, e o desktop não muda;
- a tela de solicitação se chama "Solicitando o MaturityEx", sem subtítulo, só com os campos;
- sem FAQ e sem link para o Instagram;
- **contrato com o Apps Script:** o `doPost` real (`apps-script/Code.gs`, rodando num sandbox que simula planilha e e-mail) recebe exatamente o que a página envia (pedido e métricas).

Para testar outra pasta: `SITE_DIR=/caminho npm run test:web`.

## Hospedagem

| Item | Valor |
|---|---|
| Plataforma | Cloudflare Workers (static assets) |
| Worker | `maturityex` |
| Domínio | `www.maturityex.com.br` |
| URL do Worker | https://maturityex.thiago-anselme.workers.dev |
| Cache | assets por 1 ano (`immutable`); HTML sempre revalidado |

Não leia nem copie o token OAuth do Wrangler (`~/.config/.wrangler`); use apenas `wrangler login`.

## Dados e privacidade

O formulário e as métricas de visita (sem cookie, nome ou e-mail) enviam dados para um endpoint do Google Apps Script configurado no JS da página. A página também consulta `api.ipify.org` depois do carregamento para registrar o IP da visita.
