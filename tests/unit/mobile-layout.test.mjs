import { test } from 'node:test';
import assert from 'node:assert/strict';
import { semSvg, css, atRuleBodies } from '../helpers/html.mjs';

const mobile = atRuleBodies('media', 'max-width:700px');

test('há regras específicas para celular (max-width:700px)', () => {
  assert.ok(mobile.length > 0);
});

// 1) Menu padrão (antes de rolar): sem "Teste grátis" no celular
test('botão "Teste grátis" do cabeçalho da primeira dobra existe no HTML (desktop)', () => {
  const hero = semSvg.match(/<div class="dobra"[\s\S]*?<\/header>/)[0];
  assert.match(hero, /<a [^>]*data-plano="Teste grátis"[^>]*>Teste grátis<\/a>/);
});

test('no celular o botão do cabeçalho da primeira dobra é escondido', () => {
  assert.match(mobile, /\.dobra>header a\[data-plano\]\{display:none!important\}/);
});

test('o CTA do corpo da primeira dobra ("Começar teste grátis") não é escondido', () => {
  assert.match(semSvg, /Começar teste grátis/);
  assert.doesNotMatch(mobile, /Começar/);
  assert.doesNotMatch(mobile, /\.dobra a\b|\.dobra [^{]*a\[data-plano\]\{display:none/);
});

// 2) Menu fixo ao rolar: logo e botão lado a lado
test('menu fixo (.topo) no celular não quebra linha e distribui logo e botão', () => {
  assert.match(mobile, /\.topo>div\{[^}]*flex-wrap:nowrap!important/);
  assert.match(mobile, /\.topo>div\{[^}]*justify-content:space-between/);
});

test('menu fixo no celular reduz logo e botão para caberem juntos', () => {
  const logo = mobile.match(/\.topo svg\{[^}]*height:(\d+)px!important/);
  assert.ok(logo, 'regra da altura do logo');
  assert.ok(Number(logo[1]) <= 36, `logo deve ter até 36px, tem ${logo[1]}px`);
  assert.match(mobile, /\.topo a\[data-plano\]\{[^}]*white-space:nowrap/);
});

test('o menu fixo continua com logo e botão "Teste grátis" no markup', () => {
  const topo = semSvg.match(/<header class="topo"[\s\S]*?<\/header>/)[0];
  assert.match(topo, /<svg\/>/);
  assert.match(topo, /data-plano="Teste grátis"/);
});

// 3) "Maturidade atual/Meta" dentro do quadro
test('rótulos de maturidade têm classes que permitem quebra e não estouram o quadro', () => {
  assert.match(semSvg, /class="num-rot"[^>]*>Maturidade atual</);
  assert.match(semSvg, /class="num-rot"[^>]*>Maturidade Meta</);
  assert.match(semSvg, /class="num-linha"/);
});

test('o quadro de nota usa grid e permite quebrar o texto em qualquer largura', () => {
  assert.match(css, /\.g-num\{[^}]*white-space:normal/);
  assert.match(css, /\.num-linha\{[^}]*display:grid!important/);
  assert.match(css, /grid-template-columns:minmax\(0,1fr\) auto minmax\(0,1fr\)/);
  assert.match(css, /\.num-rot\{[^}]*white-space:normal/);
});

// 4) Carrossel: sem título e subtítulo no celular (mas acessível a leitores de tela)
test('no celular o título/subtítulo do carrossel (#video) fica oculto visualmente', () => {
  assert.match(mobile, /#video \.sec-topo[^{]*\{[^}]*position:absolute/);
  assert.match(mobile, /#video \.sec-topo[^{]*\{[^}]*clip:rect\(0 0 0 0\)/);
});

test('o título do carrossel não usa display:none (mantém o h2 para acessibilidade)', () => {
  const regra = mobile.match(/#video \.sec-topo[^{]*\{[^}]*\}/)[0];
  assert.doesNotMatch(regra, /display:\s*none/);
  assert.match(semSvg, /id="video"[\s\S]*?<h2>Gestor experiente ou não:/);
});

test('o segundo carrossel (#avaliacao) também esconde título e subtítulo no celular', () => {
  assert.match(mobile, /#video \.sec-topo,#avaliacao \.sec-topo\{[^}]*position:absolute/);
  assert.match(mobile, /#avaliacao \.sec-topo[^{]*\{[^}]*clip:rect\(0 0 0 0\)/);
  assert.match(semSvg, /id="avaliacao"[\s\S]*?<h2>Avaliação que vira/);
});

test('só os dois carrosséis são afetados (nenhuma regra genérica em .sec-topo)', () => {
  assert.doesNotMatch(mobile, /(^|[,}\n])\.sec-topo\{/);
  assert.equal((semSvg.match(/class="sec-topo"/g) || []).length, 2);
});
