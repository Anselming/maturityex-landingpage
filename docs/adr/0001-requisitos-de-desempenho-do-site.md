# ADR 0001: Requisitos de desempenho do site MaturityEx

- **Status:** Proposta
- **Data:** 2026-12-13
- **Escopo:** https://www.maturityex.com.br/ (Worker `maturityex` na Cloudflare)

## Contexto

A landing page é a porta de entrada do MaturityEx e depende de tráfego móvel e de busca orgânica. Em 13/12/2026, o PageSpeed Insights (celular, 4G lento) deu:

| Métrica | Medido |
|---|---|
| Desempenho | 55 |
| FCP / LCP / Speed Index | 14,6 s |
| TBT / CLS | 0 ms / 0 |
| Payload total | 2.687 KiB |
| Acessibilidade / Boas práticas / SEO | 98 / 100 / 100 |

O site é um único `index.html` de ~4,1 MB com assets embutidos, hospedado como Worker com static assets. Um carregamento lento prejudica a conversão e o ranking de busca (Core Web Vitals).

## Decisão

Nenhuma versão do site vai para produção se não cumprir os critérios abaixo, medidos no PageSpeed Insights (ou Lighthouse equivalente) em **celular**, com a URL de produção ou de preview.

### Limites obrigatórios

| Critério | Limite |
|---|---|
| Pontuação de Desempenho | ≥ 90 |
| First Contentful Paint (FCP) | ≤ 1,8 s |
| Largest Contentful Paint (LCP) | ≤ 2,5 s |
| Speed Index | ≤ 3,4 s |
| Total Blocking Time (TBT) | ≤ 200 ms |
| Cumulative Layout Shift (CLS) | ≤ 0,1 |
| Acessibilidade, Boas práticas e SEO | ≥ 95 cada |

### Orçamento de recursos

- HTML (comprimido): ≤ 100 KiB.
- Peso total de transferência na primeira carga: ≤ 1 MiB.
- Nenhum asset binário (imagem, vídeo, fonte) embutido em base64 no HTML.
- Imagens em WebP/AVIF, com `width`/`height` e `loading="lazy"` abaixo da dobra. A imagem do LCP tem prioridade (`fetchpriority="high"`) e nunca é lazy.
- CSS/JS que bloqueiam a renderização: apenas o CSS crítico inline. O resto usa `defer` ou `async`.
- Assets estáticos com cabeçalhos de cache longos e nomes versionados.

### Processo

1. Antes de cada deploy, medir o preview ou a produção e conferir a tabela.
2. Depois do deploy em produção, rodar o PageSpeed Insights em celular e registrar nota e métricas no `CLAUDE.md`.
3. Se algum limite for violado, o deploy é revertido (`npx wrangler rollback --name maturityex`) ou corrigido no mesmo dia.
4. Alterar um limite exige uma nova ADR que substitua esta.

## Consequências

- **Positivas:** carregamento previsível, melhor conversão e SEO, e um critério objetivo de aceite para mudanças.
- **Negativas:** o site atual **não cumpre** esta ADR. É preciso um trabalho de otimização antes do próximo deploy (extrair assets do HTML, comprimir mídia, tirar CSS/JS bloqueante). Conteúdo pesado, como vídeos e animações, fica restrito ou carregado sob demanda.
- **Fora do escopo:** o ponto de referência `<main>` e as legendas (`<track>`) são tratados pelo critério de acessibilidade ≥ 95.

## Alternativas consideradas

- **Só monitorar, sem barrar o deploy:** descartada, porque a nota 55 mostra que o monitoramento sozinho não evitou a regressão.
- **Limites menos rígidos (nota ≥ 75):** descartada, porque Core Web Vitals "bom" é o patamar que afeta a busca.
