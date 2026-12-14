import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { sobeSite, abreNavegador, abrePagina, rola, rolaAte, chromePath } from '../helpers/browser.mjs';

const CELULARES = [320, 340, 360, 390];
const DESKTOP = 1280;
const semNavegador = !chromePath();
const opts = { skip: semNavegador ? 'Chrome/Chromium não encontrado (defina CHROME_PATH)' : false };

let site, browser;
before(async () => { if (semNavegador) return; site = await sobeSite(); browser = await abreNavegador(); });
after(async () => { await browser?.close(); await site?.fecha(); });

// Retângulo de um elemento visível (ou null se não renderizado).
const caixa = (page, sel, nth = 0) => page.evaluate((s, n) => {
  const e = document.querySelectorAll(s)[n];
  if (!e) return null;
  const cs = getComputedStyle(e);
  if (cs.display === 'none' || cs.visibility === 'hidden') return null;
  const r = e.getBoundingClientRect();
  return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height };
}, sel, nth);

for (const w of CELULARES) {
  test(`[${w}px] sem rolagem horizontal na página`, opts, async () => {
    const page = await abrePagina(browser, site.url, w);
    const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
    await page.close();
    assert.ok(sw <= iw, `scrollWidth ${sw} > largura ${iw}`);
  });

  // 1) Menu padrão (antes de rolar): sem "Teste grátis", que já faz parte da primeira dobra
  test(`[${w}px] antes de rolar, o cabeçalho não mostra "Teste grátis"; o CTA da dobra continua`, opts, async () => {
    const page = await abrePagina(browser, site.url, w);
    const botaoCabecalho = await caixa(page, '.dobra > header a[data-plano]');
    const menuFixo = await caixa(page, '.topo');
    const cta = await page.evaluate(() => {
      const a = [...document.querySelectorAll('.dobra a[data-plano]')].find((x) => /Começar teste grátis/.test(x.textContent));
      if (!a) return null; const r = a.getBoundingClientRect(); return { t: r.top, b: r.bottom, w: r.width };
    });
    // Texto "Teste grátis" visível no topo da página (fora o CTA grande)?
    const visiveis = await page.evaluate(() => [...document.querySelectorAll('a[data-plano]')]
      .filter((a) => a.textContent.trim() === 'Teste grátis')
      .filter((a) => { const cs = getComputedStyle(a), r = a.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.bottom > 0 && r.top < innerHeight; }).length);
    await page.close();
    assert.equal(botaoCabecalho, null, 'botão do cabeçalho deve estar oculto');
    assert.equal(menuFixo, null, 'menu fixo não aparece antes de rolar');
    assert.equal(visiveis, 0, 'nenhum "Teste grátis" visível na primeira tela');
    assert.ok(cta && cta.w > 0 && cta.b <= 844, 'CTA "Começar teste grátis" visível na primeira tela');
  });

  // 2) Ao rolar: logo e botão lado a lado
  test(`[${w}px] ao rolar, logo e "Teste grátis" ficam lado a lado no menu fixo`, opts, async () => {
    const page = await abrePagina(browser, site.url, w);
    await rola(page, 1500);
    const topo = await caixa(page, '.topo');
    const logo = await caixa(page, '.topo svg');
    const botao = await caixa(page, '.topo a[data-plano]');
    await page.close();
    assert.ok(topo && logo && botao, 'menu fixo, logo e botão visíveis');
    const cLogo = (logo.t + logo.b) / 2, cBotao = (botao.t + botao.b) / 2;
    assert.ok(Math.abs(cLogo - cBotao) <= 6, `mesma linha: centros ${cLogo.toFixed(0)} e ${cBotao.toFixed(0)}`);
    assert.ok(botao.l >= logo.r, 'botão à direita da logo, sem sobrepor');
    assert.ok(botao.r <= w, 'botão dentro da tela');
    assert.ok(topo.h <= 64, `menu fixo numa única linha (altura ${topo.h.toFixed(0)}px)`);
  });

  // 3) "Maturidade atual/Meta" dentro do quadro
  test(`[${w}px] "Maturidade atual" e "Maturidade Meta" ficam dentro do quadro`, opts, async () => {
    const page = await abrePagina(browser, site.url, w);
    await rolaAte(page, '.g-num');
    const r = await page.evaluate(() => {
      const box = document.querySelector('.g-num').getBoundingClientRect();
      const labs = [...document.querySelectorAll('.g-num .num-rot')].map((e) => {
        const x = e.getBoundingClientRect(); return { txt: e.textContent.trim(), l: x.left, r: x.right, b: x.bottom, t: x.top };
      });
      const nums = [...document.querySelectorAll('.g-num .num-linha > span')].map((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
      const g = document.querySelector('.g-num');
      return { box: { l: box.left, r: box.right, t: box.top, b: box.bottom }, labs, nums, ov: g.scrollWidth > g.clientWidth + 1 };
    });
    await page.close();
    assert.equal(r.labs.length, 2);
    for (const x of r.labs) {
      assert.ok(x.l >= r.box.l - 0.5, `"${x.txt}" passa da borda esquerda (${x.l.toFixed(1)} < ${r.box.l.toFixed(1)})`);
      assert.ok(x.r <= r.box.r + 0.5, `"${x.txt}" passa da borda direita (${x.r.toFixed(1)} > ${r.box.r.toFixed(1)})`);
      assert.ok(x.b <= r.box.b + 0.5, `"${x.txt}" passa da borda inferior (${x.b.toFixed(1)} > ${r.box.b.toFixed(1)})`);
    }
    assert.equal(r.ov, false, 'quadro sem conteúdo transbordando');
  });

  // 4) Carrosséis sem título/subtítulo no celular
  for (const [sec, h2re] of [['#video', /Gestor experiente/], ['#avaliacao', /Avaliação que vira/]]) {
    test(`[${w}px] ${sec}: título e subtítulo do carrossel não aparecem`, opts, async () => {
      const page = await abrePagina(browser, site.url, w);
      await rolaAte(page, `${sec} .car`);
      const r = await page.evaluate((s) => {
        const t = document.querySelector(`${s} .sec-topo`), b = t.getBoundingClientRect();
        const txt = document.querySelector(`${s} .car-txt`).getBoundingClientRect();
        return { w: b.width, h: b.height, h2: t.querySelector('h2').textContent, p: t.querySelector('p').textContent, txtW: txt.width };
      }, sec);
      await page.close();
      assert.ok(r.w <= 1 && r.h <= 1, `título deve estar recolhido (${r.w}x${r.h})`);
      assert.match(r.h2, h2re, 'h2 continua no DOM (acessibilidade)');
      assert.ok(r.p.length > 0, 'subtítulo continua no DOM');
      assert.ok(r.txtW > 0, 'texto do slide do carrossel continua visível');
    });
  }
}

// Regressão no desktop: nada disso pode mudar em telas grandes
test(`[${DESKTOP}px] desktop mantém "Teste grátis" no cabeçalho, título do carrossel e quadro de nota`, opts, async () => {
  const page = await abrePagina(browser, site.url, DESKTOP, 900);
  const botao = await caixa(page, '.dobra > header a[data-plano]');
  const titulo = await caixa(page, '#video .sec-topo');
  const titulo2 = await caixa(page, '#avaliacao .sec-topo');
  await rolaAte(page, '.g-num');
  const dentro = await page.evaluate(() => {
    const box = document.querySelector('.g-num').getBoundingClientRect();
    return [...document.querySelectorAll('.g-num .num-rot')].every((e) => { const x = e.getBoundingClientRect(); return x.left >= box.left - .5 && x.right <= box.right + .5 && x.bottom <= box.bottom + .5; });
  });
  await page.close();
  assert.ok(botao && botao.w > 0, 'botão do cabeçalho visível no desktop');
  assert.ok(titulo && titulo.w > 200, 'título do carrossel visível no desktop');
  assert.ok(titulo2 && titulo2.w > 200, 'título do segundo carrossel visível no desktop');
  assert.ok(dentro, 'rótulos dentro do quadro no desktop');
});
