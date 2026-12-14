# MaturityEx landing page

Landing page do MaturityEx (https://www.maturityex.com.br/). Site estático com fonte em `public/` (publicado via `dist/`) (`index.html` de ~200 KB + `assets/` com WebP, MP4 e a fonte Inter em woff2). pt-BR. O conteúdo é montado por JS a partir de um `<template>`.

## Cloudflare (conexões)

- Hospedagem: Cloudflare **Workers & Pages**, como Worker com static assets.
- Worker de produção: **`maturityex`** (conta `thiago.anselme@gmail.com`, account id `f9dd089639b83e883374b1b0903bb237`). O domínio `www.maturityex.com.br` está ligado a ele.
- URL workers.dev: https://maturityex.thiago-anselme.workers.dev
- Não existe projeto Pages clássico nesta conta. Existe também um Worker de teste `maturityex-landingpage`, que pode ser apagado.
- Autenticação: `wrangler login` (OAuth). Não ler nem copiar o token de `~/.config/.wrangler`.
- Fonte do site: `public/`. O que vai para a Cloudflare é só `dist/` (gerado, ignorado pelo git; `wrangler.jsonc` aponta para `./dist`).
- `./build`: recria `dist/` copiando apenas `index.html`, `_headers` e assets `.webp/.mp4/.woff2`. Falha se houver asset referenciado e ausente, asset órfão, mídia em base64 no HTML, `index.html` > 300 KiB ou asset > 600 KiB.
- `./deploy`: roda `./build` e depois `npx wrangler deploy`. Não use `wrangler deploy` direto sem antes rodar `./build`.
- `public/_headers` define cache longo para `/assets/*`.
- Deploy publica em produção. Reverter com `npx wrangler rollback --name maturityex`.

## Relação com ADRs e requisito de desempenho

O MaturityEx segue ADRs que **exigem desempenho** (Core Web Vitals / PageSpeed). Ver [ADR 0001](docs/adr/0001-requisitos-de-desempenho-do-site.md), com os limites obrigatórios e o orçamento de recursos. Toda mudança nesta landing page deve ser avaliada contra esse requisito antes do deploy.

Medição de referência (PageSpeed Insights, celular, 4G lento, 13/12/2026):

| Métrica | Valor | Situação |
|---|---|---|
| Desempenho | 55 | Abaixo do exigido |
| FCP / LCP / Speed Index | 14,6 s | Vermelho |
| TBT | 0 ms | OK |
| CLS | 0 | OK |
| Acessibilidade / Boas práticas / SEO | 98 / 100 / 100 | OK |

Causas apontadas pelo relatório: payload total de 2.687 KiB, recursos que bloqueiam a renderização (economia estimada de 740 ms), cache ineficiente, JavaScript legado (~10 KiB) e uma tarefa longa na thread principal. O `index.html` único com assets embutidos (~4,1 MB) agrava o problema.

Diretrizes ao mexer no site:

- Não embutir imagens, vídeos ou fontes em base64 no HTML. Servir como arquivos separados, comprimidos (WebP/AVIF, vídeo otimizado), com `width`/`height` e `loading="lazy"` abaixo da dobra.
- Evitar CSS e JS que bloqueiam a renderização. Colocar inline só o CSS crítico e usar `defer` no resto.
- Definir cabeçalhos de cache para assets estáticos (`.assetsignore`/`_headers`).
- Adicionar um ponto de referência `<main>` (única falha de acessibilidade do relatório) e `<track kind="captions">` nos vídeos.
- Depois de cada deploy, rodar o PageSpeed Insights em https://www.maturityex.com.br/ (celular) e registrar o resultado aqui.

## Validação de desempenho

`./validation [URL] [mobile|desktop]` roda o Lighthouse (padrão: produção, mobile) e confere os limites da ADR 0001. Sai com código 1 se algum for violado. Relatórios em `.lighthouse/` (ignorado pelo git). Requer Chrome/Chromium (`CHROME_PATH`).

## Estado atual

Em 14/12/2026, após as otimizações (mídia fora do HTML, WebP, vídeos `preload="none"`, imagens e posters carregados por IntersectionObserver, chamada ao ipify adiada para depois do `load`, fonte local, `<main>`), o `./validation` em produção dá: Desempenho 92-96, TBT 0-26 ms, CLS 0, peso inicial ~112 KiB. **FCP/LCP ficam entre 2,2 e 2,7 s (limite do FCP: 1,8 s), então a ADR 0001 não é atendida de forma estável.** Antes: nota 55 e FCP de 14,6 s.

Diagnóstico: o FCP simulado é dominado pelo HTML de ~54 KB comprimido (200 KB bruto, 129 KB de SVG inline: logos e decorações `.fx`) mais a conexão TLS no 4G lento simulado. Localmente (sem TLS) o FCP é ~1,1 s. Tentativas sem efeito medido: remover o preload da fonte e `content-visibility:auto` nas seções. Próximo passo provável: reduzir o HTML (externalizar/adiar os SVGs decorativos). O beacon do Cloudflare Web Analytics (injetado pela zona) também entra na conta e só se desliga no painel.

Medição: o PageSpeed Insights sem chave estourou a cota diária (429); usar uma chave de API para comparar com o Google.
