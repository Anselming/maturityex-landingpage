// A página real (Chromium) envia pedidos e métricas; o doPost real (Code.gs, sandbox) tem de aceitá-los.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { sobeSite, abreNavegador, chromePath } from '../helpers/browser.mjs';
import { criaAppsScript } from '../helpers/appscript.mjs';

const semNavegador = !chromePath();
const opts = { skip: semNavegador ? 'Chrome/Chromium não encontrado (defina CHROME_PATH)' : false };
let site, browser;
before(async () => { if (semNavegador) return; site = await sobeSite(); browser = await abreNavegador(); });
after(async () => { await browser?.close(); await site?.fecha(); });

const CORS = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };

// Abre a página interceptando o Apps Script (e o ipify); devolve as requisições capturadas.
async function abre(largura, resposta = { success: true }) {
  const page = await browser.newPage();
  await page.setCacheEnabled(false);
  await page.setViewport({ width: largura, height: 900, isMobile: largura < 700, hasTouch: largura < 700 });
  const capturadas = [];
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const url = req.url();
    if (url.startsWith('https://script.google.com/')) {
      capturadas.push({ method: req.method(), headers: req.headers(), body: req.postData() });
      return req.respond({ status: 200, headers: CORS, body: JSON.stringify(resposta) });
    }
    if (url.startsWith('https://api.ipify.org')) return req.respond({ status: 200, headers: CORS, body: '{"ip":"203.0.113.9"}' });
    if (url.startsWith('http://127.0.0.1')) return req.continue();
    return req.abort(); // nada de rede externa (beacon da Cloudflare etc.)
  });
  await page.goto(site.url, { waitUntil: 'networkidle2' });
  await page.waitForSelector('.dobra');
  return { page, capturadas };
}

async function abreFormulario(page, plano) {
  await page.evaluate((p) => {
    const a = [...document.querySelectorAll('a[data-plano]')].find((x) => x.dataset.plano === p && x.getClientRects().length);
    a.click();
  }, plano);
  await page.waitForSelector('.lead[data-aberto]');
}

async function preenche(page, { nome, telefone, email }) {
  await page.type('.lead-form [name=nome]', nome);
  await page.type('.lead-form [name=telefone]', telefone);
  await page.type('.lead-form [name=email]', email);
}

for (const w of [360, 1280]) {
  test(`[${w}px] o envio do formulário é aceito pelo Apps Script e grava o lead`, opts, async () => {
    const as = criaAppsScript();
    const { page, capturadas } = await abre(w);
    await abreFormulario(page, 'Profissional');
    assert.equal(await page.$eval('.lead-form [name=plano]', (e) => e.value), 'Profissional', 'plano pré-selecionado pelo botão clicado');
    await preenche(page, { nome: 'Maria Souza', telefone: '(41) 91234-5678', email: 'maria@exemplo.com.br' });
    await page.click('.lead-enviar');
    await page.waitForSelector('.lead[data-estado=ok]');
    const lead = capturadas.find((c) => c.method === 'POST' && JSON.parse(c.body).nome);
    await page.close();
    assert.ok(lead, 'a página enviou o pedido');
    assert.match(lead.headers['content-type'], /^text\/plain/);
    const corpo = JSON.parse(lead.body);
    assert.deepEqual(Object.keys(corpo).sort(), ['_honey', 'email', 'nome', 'plano', 'telefone']);
    assert.equal(corpo._honey, '');
    assert.deepEqual(as.post(lead.body), { success: true });
    const linha = as.abas.get('Leads').linhas[1];
    assert.deepEqual([linha[2], linha[3], linha[4], linha[5], linha[6]], ['Profissional', 'Maria Souza', '(41) 91234-5678', 'maria@exemplo.com.br', 'Novo']);
    assert.equal(as.emails.length, 1);
  });
}

test('quando o Apps Script recusa (success:false), a página avisa e oferece o envio por e-mail', opts, async () => {
  const { page } = await abre(360, { success: false });
  await abreFormulario(page, 'Teste grátis');
  await preenche(page, { nome: 'Maria Souza', telefone: '(41) 91234-5678', email: 'maria@exemplo.com.br' });
  await page.click('.lead-enviar');
  await page.waitForSelector('.lead[data-estado=falha]');
  const r = await page.evaluate(() => ({ aviso: document.querySelector('.lead-aviso').textContent, mail: document.querySelector('.lead-mail').getAttribute('href') }));
  await page.close();
  assert.match(r.aviso, /Não conseguimos enviar/);
  assert.match(r.mail, /^mailto:/);
});

test('campos inválidos não chegam ao Apps Script', opts, async () => {
  const { page, capturadas } = await abre(360);
  await abreFormulario(page, 'Teste grátis');
  await page.click('.lead-enviar');
  const aviso = await page.$eval('.lead-aviso', (e) => e.textContent);
  const leads = capturadas.filter((c) => c.body && JSON.parse(c.body).nome !== undefined);
  await page.close();
  assert.match(aviso, /Informe o seu nome/);
  assert.equal(leads.length, 0);
});

test('as métricas da visita enviadas pela página são aceitas pelo Apps Script (uma linha por visita)', opts, async () => {
  const as = criaAppsScript();
  const { page, capturadas } = await abre(360);
  await new Promise((r) => setTimeout(r, 3600)); // a página manda a primeira métrica após 3 s
  await abreFormulario(page, 'Essencial');
  await preenche(page, { nome: 'Maria Souza', telefone: '(41) 91234-5678', email: 'maria@exemplo.com.br' });
  await page.click('.lead-enviar');
  await page.waitForSelector('.lead[data-estado=ok]');
  await new Promise((r) => setTimeout(r, 400));
  const metricas = capturadas.filter((c) => c.body && JSON.parse(c.body).tipo === 'metrica').map((c) => JSON.parse(c.body));
  await page.close();
  assert.ok(metricas.length >= 2, `esperava ao menos 2 métricas, vieram ${metricas.length}`);
  for (const m of metricas) assert.deepEqual(as.post(m), { success: true });
  const aba = as.abas.get('Métricas');
  assert.equal(aba.getLastRow(), 2, 'todas as métricas da visita caem na mesma linha');
  const col = (n) => as.colunas.indexOf(n);
  const linha = aba.linhas[1];
  assert.equal(linha[col('Enviou')], 'Sim');
  assert.equal(linha[col('Plano')], 'Essencial');
  assert.equal(linha[col('Tela')], 'celular');
  assert.equal(linha[col('Perguntas (s)')], 0, 'FAQ removido: sempre 0');
  assert.ok(Number(linha[col('Preencher formulário (s)')]) >= 0);
});
