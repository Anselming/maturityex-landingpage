import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { sobeSite, abreNavegador, abrePagina, chromePath } from '../helpers/browser.mjs';

const opts = { skip: !chromePath() ? 'Chrome/Chromium não encontrado (defina CHROME_PATH)' : false };
let site, browser;
before(async () => { if (opts.skip) return; site = await sobeSite(); browser = await abreNavegador(); });
after(async () => { await browser?.close(); await site?.fecha(); });

const estado = (page) => page.evaluate(() => ({
  visivel: getComputedStyle(document.querySelector('.ck')).display !== 'none',
  consentimento: window.dataLayer.filter((a) => a[0] === 'consent').map((a) => a[2].analytics_storage),
  gtagBaixado: !!document.querySelector('script[src*="googletagmanager"]'),
}));

test('começa negado, "Aceitar" libera, a escolha persiste e o rodapé reabre o aviso', opts, async () => {
  const page = await abrePagina(browser, site.url, 390);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle0' });
  assert.deepEqual(await estado(page), { visivel: true, consentimento: ['denied'], gtagBaixado: false });
  await page.click('[data-ck="granted"]');
  assert.deepEqual((await estado(page)).consentimento, ['denied', 'granted']);
  assert.equal((await estado(page)).visivel, false);
  await page.reload({ waitUntil: 'networkidle0' });
  assert.deepEqual(await estado(page), { visivel: false, consentimento: ['granted'], gtagBaixado: false });
  await page.evaluate(() => document.querySelector('[data-cookies]').click());
  assert.equal((await estado(page)).visivel, true);
  await page.click('[data-ck="denied"]');
  assert.deepEqual((await estado(page)).consentimento, ['granted', 'denied']);
  await page.close();
});

// Simula o domínio de produção: a página vem do servidor local e os scripts externos são bloqueados e anotados.
test('em produção: GA carrega sempre; Hotjar só com "Aceitar" e sai ao recusar', opts, async () => {
  const contexto = await browser.createBrowserContext();
  const page = await contexto.newPage();
  let pedidos = [];
  await page.setRequestInterception(true);
  page.on('request', async (req) => {
    const u = new URL(req.url());
    if (u.hostname === 'www.maturityex.com.br') {
      const r = await fetch(new URL(u.pathname, site.url));
      return req.respond({ status: r.status, contentType: r.headers.get('content-type'), body: Buffer.from(await r.arrayBuffer()) });
    }
    if (u.protocol === 'data:') return req.continue();
    pedidos.push(u.hostname);
    return req.abort();
  });
  const espera = () => new Promise((r) => setTimeout(r, 2000));
  const tem = (host) => pedidos.includes(host);

  await page.goto('https://www.maturityex.com.br/', { waitUntil: 'load' });
  await espera();
  assert.ok(tem('www.googletagmanager.com'), 'gtag.js pedido');
  assert.ok(!tem('static.hotjar.com'), 'sem Hotjar antes do aceite');

  await page.click('[data-ck="granted"]');
  await espera();
  assert.ok(tem('static.hotjar.com'), 'Hotjar pedido após o aceite');

  pedidos = [];
  await page.evaluate(() => document.querySelector('[data-cookies]').click());
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.click('[data-ck="denied"]')]);
  await espera();
  assert.ok(!tem('static.hotjar.com'), 'sem Hotjar após recusar');
  await contexto.close();
});
