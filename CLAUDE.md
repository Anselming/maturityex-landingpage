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

Medição de referência: PageSpeed Insights (Google), celular, 14/12/2026 00:15: Desempenho 100, Acessibilidade 100, Boas práticas 100, SEO 100, FCP 1,1 s, LCP 1,1 s, Speed Index 1,1 s, TBT 0 ms, CLS 0. **A ADR 0001 é atendida.** Antes das otimizações: nota 55 e FCP de 14,6 s.

Favicon: ícone do logo (pentágono com raios e setor amarelo) da logo de fundo claro (traços escuros) em quadrado branco; SVG inline + `assets/favicon-32.png`, `assets/apple-touch-icon.png` e `public/favicon.ico`.

Otimizações aplicadas: mídia fora do HTML, imagens em WebP, vídeos recomprimidos com `preload="none"`, imagens e posters carregados por IntersectionObserver, chamada ao ipify adiada para depois do `load`, fonte Inter local, `<main>`.

Atenção: o `./validation` local (Lighthouse neste WSL) é mais pessimista que o PageSpeed do Google: dá FCP/LCP de 2,2 a 2,7 s para a mesma versão. Para decidir se a ADR passa, usar o PageSpeed Insights; o `./validation` serve para comparar antes e depois de uma mudança.

## Testes

`npm test` roda `tests/unit` (análise do HTML/CSS) e `tests/web` (puppeteer-core + Chromium, 320/340/360/390 px e desktop). Cobrem: sem "Teste grátis" no cabeçalho da primeira dobra no celular; logo e botão lado a lado no menu fixo; rótulos "Maturidade atual/Meta" dentro do quadro; sem título/subtítulo do carrossel (`#video .sec-topo`) no celular, mantendo o `h2` no DOM. Rode `npm test` antes de `./deploy` quando mexer no layout. Cuidado: ao inspecionar manualmente com Chromium, desligue o cache (`setCacheEnabled(false)`), senão a captura mostra a versão antiga.

## Apps Script (formulário e métricas)

O formulário e as métricas de visita são enviados por POST `text/plain` para um Apps Script (endpoint em `ENDPOINT`, no JS de `public/index.html`). `apps-script/Code.gs` é uma cópia de referência (o `DESTINO` está com e-mail de exemplo; no Google o valor real fica no script). Os testes de contrato (`tests/unit/apps-script-contrato.test.mjs`, `tests/web/apps-script-contrato.test.mjs`) executam esse código com serviços simulados. Se mudar o formulário, as métricas ou o script, mantenha os dois lados alinhados: planos, nomes dos campos, chaves de métrica e o formato do código de visita (`^[a-z0-9]{8,32}$`). A coluna "Perguntas (s)" da planilha continua existindo (a página envia 0, pois o FAQ foi removido).

Mudanças recentes: formulário com título "Solicitando o MaturityEx" e sem subtítulo; FAQ removido; sem link para o Instagram.

## Google Analytics, Hotjar e cookies

GA4 `G-9QP7TRHD9B`, no script do fim de `public/index.html`. Consentimento negado por padrão; o aviso (`.ck`) libera só `analytics_storage`. O `gtag.js` carrega depois do `load` e apenas em `*.maturityex.com.br`. O envio do formulário gera o evento `generate_lead` (só o plano; nunca nome, e-mail ou telefone). Hotjar `6857574`: grava a navegação, então só é baixado depois do "Aceitar"; o formulário tem `data-hj-suppress`. Teste: `tests/web/cookies-analytics.test.mjs`.
