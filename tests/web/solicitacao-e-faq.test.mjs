import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { sobeSite, abreNavegador, abrePagina, chromePath } from '../helpers/browser.mjs';

const semNavegador = !chromePath();
const opts = { skip: semNavegador ? 'Chrome/Chromium não encontrado (defina CHROME_PATH)' : false };
let site, browser;
before(async () => { if (semNavegador) return; site = await sobeSite(); browser = await abreNavegador(); });
after(async () => { await browser?.close(); await site?.fecha(); });

for (const w of [360, 1280]) {
  test(`[${w}px] tela de solicitação: título "Solicitando o MaturityEx", sem subtítulo, só os campos`, opts, async () => {
    const page = await abrePagina(browser, site.url, w, w < 700 ? 844 : 900);
    await page.evaluate(() => {
      const a = [...document.querySelectorAll('.dobra a[data-plano]')].find((x) => x.getClientRects().length);
      a.click();
    });
    await page.waitForSelector('.lead[data-aberto]');
    const r = await page.evaluate(() => {
      const f = document.querySelector('.lead[data-aberto] .lead-form');
      const vis = (e) => { const cs = getComputedStyle(e), b = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && b.width > 0 && b.height > 0; };
      return {
        titulo: f.querySelector('h2').textContent.trim(),
        tituloVisivel: vis(f.querySelector('h2')),
        paragrafos: [...f.querySelectorAll('p')].filter(vis).length,
        campos: ['plano', 'nome', 'telefone', 'email'].map((n) => vis(f.elements[n])),
        textoPagina: document.querySelector('.lead').innerText,
      };
    });
    await page.close();
    assert.equal(r.titulo, 'Solicitando o MaturityEx');
    assert.ok(r.tituloVisivel);
    assert.equal(r.paragrafos, 0, 'sem subtítulo no formulário');
    assert.deepEqual(r.campos, [true, true, true, true], 'campos visíveis');
    assert.doesNotMatch(r.textoPagina, /Fale com a gente|Deixe seu contato/);
  });
}

test('FAQ removido: sem seção, sem "Perguntas frequentes" e sem link no menu (celular e desktop)', opts, async () => {
  for (const w of [360, 1280]) {
    const page = await abrePagina(browser, site.url, w);
    const r = await page.evaluate(() => ({
      secao: !!document.getElementById('faq'),
      detalhes: document.querySelectorAll('details').length,
      texto: document.body.innerText.includes('Perguntas frequentes'),
      links: document.querySelectorAll('a[href="#faq"]').length,
      secoes: ['video', 'avaliacao', 'planos', 'chamada'].map((id) => !!document.getElementById(id)),
      semRolagemH: document.documentElement.scrollWidth <= innerWidth,
    }));
    await page.close();
    assert.deepEqual(r, { secao: false, detalhes: 0, texto: false, links: 0, secoes: [true, true, true, true], semRolagemH: true }, `${w}px`);
  }
});

test('sem link para o Instagram em nenhuma largura', opts, async () => {
  for (const w of [360, 1280]) {
    const page = await abrePagina(browser, site.url, w);
    const r = await page.evaluate(() => ({
      links: [...document.querySelectorAll('a[href*="instagram"]')].length,
      texto: /instagram/i.test(document.body.innerText),
      rodape: !!document.querySelector('footer'),
    }));
    await page.close();
    assert.deepEqual(r, { links: 0, texto: false, rodape: true }, `${w}px`);
  }
});
