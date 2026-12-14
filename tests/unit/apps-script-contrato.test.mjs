// Contrato entre a página e o Apps Script que recebe a solicitação e as métricas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { criaAppsScript } from '../helpers/appscript.mjs';
import { html, semSvg, ROOT } from '../helpers/html.mjs';

const codigo = readFileSync(path.join(ROOT, 'apps-script', 'Code.gs'), 'utf8');
const leadValido = { plano: 'Essencial', nome: 'Maria Souza', telefone: '(41) 91234-5678', email: 'maria@exemplo.com.br', _honey: '' };

test('os planos do formulário são exatamente os aceitos pelo Apps Script', () => {
  const as = criaAppsScript();
  const select = semSvg.match(/<select name="plano">([\s\S]*?)<\/select>/)[1];
  const opcoes = [...select.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(opcoes, [...as.planos]);
});

test('os campos enviados pelo formulário são os lidos pelo script (plano, nome, telefone, email, _honey)', () => {
  const form = semSvg.match(/<form class="lead-form"[\s\S]*?<\/form>/)[0];
  const nomes = [...form.matchAll(/name="([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(nomes, ['_honey', 'email', 'nome', 'plano', 'telefone']);
  for (const campo of ['d.plano', 'd.nome', 'd.telefone', 'd.email', 'd._honey']) assert.ok(codigo.includes(campo), campo);
});

test('a página envia um POST text/plain com {plano, nome, telefone, email, _honey} para o Apps Script', () => {
  assert.match(html, /const ENDPOINT='https:\/\/script\.google\.com\/macros\/s\/[^']+\/exec'/);
  assert.match(html, /headers:\{'Content-Type':'text\/plain;charset=utf-8'\},body:JSON\.stringify\(\{\.\.\.d,_honey:v\('_honey'\)\}\)/);
});

test('lead válido: grava na aba Leads (ID, data, plano, nome, telefone, e-mail, "Novo"), avisa por e-mail e responde success', () => {
  const as = criaAppsScript();
  assert.deepEqual(as.post(leadValido), { success: true });
  const leads = as.abas.get('Leads');
  assert.equal(leads.getLastRow(), 2);
  const l = leads.linhas[1];
  assert.equal(l[0], 1);
  assert.equal(Object.prototype.toString.call(l[1]), '[object Date]');
  assert.deepEqual([l[2], l[3], l[4], l[5], l[6]], ['Essencial', 'Maria Souza', '(41) 91234-5678', 'maria@exemplo.com.br', 'Novo']);
  assert.equal(as.emails.length, 1);
  assert.match(as.emails[0].subject, /lead #1, plano Essencial/);
});

test('os IDs dos leads são sequenciais', () => {
  const as = criaAppsScript();
  as.post(leadValido); as.post({ ...leadValido, plano: 'Enterprise' });
  assert.deepEqual(as.abas.get('Leads').linhas.slice(1).map((l) => l[0]), [1, 2]);
});

test('todos os planos do site são aceitos', () => {
  const as = criaAppsScript();
  for (const plano of as.planos) assert.deepEqual(as.post({ ...leadValido, plano }), { success: true }, plano);
});

test('lead inválido é recusado e não grava (plano, e-mail, nome, telefone)', () => {
  const as = criaAppsScript();
  for (const ruim of [{ plano: 'Grátis demais' }, { email: 'sem-arroba' }, { nome: '' }, { telefone: '' }]) {
    assert.deepEqual(as.post({ ...leadValido, ...ruim }), { success: false }, JSON.stringify(ruim));
  }
  assert.equal(as.abas.get('Leads')?.getLastRow() ?? 0, 0);
  assert.equal(as.emails.length, 0);
});

test('honeypot preenchido responde success mas não grava nem envia e-mail (robô)', () => {
  const as = criaAppsScript();
  assert.deepEqual(as.post({ ...leadValido, _honey: 'http://spam' }), { success: true });
  assert.equal(as.abas.get('Leads')?.getLastRow() ?? 0, 0);
  assert.equal(as.emails.length, 0);
});

test('valores que começam com = + - @ não viram fórmula na planilha', () => {
  const as = criaAppsScript();
  as.post({ ...leadValido, nome: '=HYPERLINK("http://x")' });
  assert.equal(as.abas.get('Leads').linhas[1][3], `'=HYPERLINK("http://x")`);
});

test('corpo que não é JSON é recusado sem quebrar', () => {
  assert.deepEqual(criaAppsScript().post('isto não é json'), { success: false });
});

// ---- métricas ----
test('o código de visita gerado pela página passa na validação do script (/^[a-z0-9]{8,32}$/)', () => {
  const expr = html.match(/visita:(\(Math\.random\(\)\.toString\(36\)\.slice\(2\)\+Date\.now\(\)\.toString\(36\)\)\.slice\(0,24\))/)[1];
  for (let i = 0; i < 500; i++) assert.match(eval(expr), /^[a-z0-9]{8,32}$/);
});

test('todos os campos de métrica lidos pelo script são enviados pela página', () => {
  const lidos = new Set([...codigo.matchAll(/\bd\.([a-zA-Z_]+)/g)].map((m) => m[1]));
  ['plano', 'nome', 'telefone', 'email', '_honey', 'tipo'].forEach((k) => lidos.delete(k)); // são do lead
  const m = html.match(/m=\{(tipo:'metrica'[^}]*)\}/)[1];
  const tempo = html.match(/tempo=\{([^}]*)\}/)[1];
  const enviados = new Set([...m.matchAll(/(\w+):/g)].map((x) => x[1]).concat([...tempo.matchAll(/(\w+):/g)].map((x) => x[1]), ['dropdown', 'ultimo']));
  for (const k of lidos) assert.ok(enviados.has(k), `o script lê d.${k}, mas a página não envia`);
});

test('métrica da página: cria uma linha por visita e atualiza a mesma quando n aumenta; ignora envio atrasado', () => {
  const as = criaAppsScript();
  const base = { tipo: 'metrica', visita: 'abc123def456ghi7', n: 1, cliques: 2, rolagem: 150, formulario: null, abriu: false, enviou: false, plano: '', tela: 'celular', ip: '203.0.113.9', ua: 'UA', inicio: 5, diagnostico: 3, avaliacoes: 0, precos: 0, perguntas: 0, dropdown: 'Jurídico: 2s', ultimo: 'Jurídico' };
  assert.deepEqual(as.post(base), { success: true });
  const aba = as.abas.get('Métricas');
  assert.equal(aba.getLastRow(), 2);
  const col = (nome) => as.colunas.indexOf(nome);
  assert.equal(aba.linhas[1][col('Rolagem (%)')], 100, 'rolagem limitada a 100');
  assert.equal(aba.linhas[1][col('Tela')], 'celular');
  assert.equal(aba.linhas[1][col('Preencher formulário (s)')], '');
  as.post({ ...base, n: 2, enviou: true, abriu: true, plano: 'Essencial', formulario: 40 });
  assert.equal(aba.getLastRow(), 2, 'mesma linha');
  assert.equal(aba.linhas[1][col('Enviou')], 'Sim');
  assert.equal(aba.linhas[1][col('Plano')], 'Essencial');
  as.post({ ...base, n: 1, cliques: 99 });
  assert.equal(aba.linhas[1][col('Cliques')], 2, 'envio atrasado não sobrescreve');
});

test('FAQ removido: a coluna "Perguntas (s)" segue existindo e recebe 0, sem quebrar a planilha', () => {
  const as = criaAppsScript();
  as.post({ tipo: 'metrica', visita: 'zzzz1111aaaa2222', n: 1, perguntas: 0, formulario: null });
  const aba = as.abas.get('Métricas');
  assert.equal(aba.linhas[1][as.colunas.indexOf('Perguntas (s)')], 0);
});
