import { test } from 'node:test';
import assert from 'node:assert/strict';
import { semSvg } from '../helpers/html.mjs';

// ---- Tela de solicitação (formulário) ----
const form = semSvg.match(/<form class="lead-form"[\s\S]*?<\/form>/)[0];

test('o título do formulário é "Solicitando o MaturityEx"', () => {
  assert.match(form, /<h2>Solicitando o MaturityEx<\/h2>/);
});

test('o formulário não usa mais "Fale com a gente"', () => {
  assert.doesNotMatch(semSvg, /Fale com a gente/);
});

test('o formulário não tem subtítulo: o h2 é seguido direto pelos campos', () => {
  assert.doesNotMatch(form, /<p>/);
  assert.doesNotMatch(semSvg, /Deixe seu contato e o plano/);
  assert.match(form, /<h2>Solicitando o MaturityEx<\/h2><label>/);
});

test('o formulário mantém todos os campos', () => {
  for (const campo of ['plano', 'nome', 'telefone', 'email']) {
    assert.match(form, new RegExp(`name="${campo}"`), campo);
  }
  assert.match(form, /type="submit"/);
});

// ---- FAQ removido ----
test('não existe a seção #faq nem o texto "Perguntas frequentes"', () => {
  assert.doesNotMatch(semSvg, /id="faq"/);
  assert.doesNotMatch(semSvg, /Perguntas frequentes/);
  assert.doesNotMatch(semSvg, /<details/);
});

test('nenhum link do menu aponta para #faq ou "Perguntas"', () => {
  assert.doesNotMatch(semSvg, /href="#faq"/);
  assert.doesNotMatch(semSvg, />Perguntas<\/a>/);
});

test('as demais seções continuam existindo', () => {
  for (const id of ['video', 'avaliacao', 'planos', 'chamada']) {
    assert.match(semSvg, new RegExp(`id="${id}"`), id);
  }
});

test('as métricas não procuram mais #faq, mas mantêm a coluna "perguntas" (planilha)', () => {
  assert.doesNotMatch(semSvg, /#faq/);
  assert.match(semSvg, /tempo=\{[^}]*perguntas:0/);
});

// ---- Instagram: sem link ----
import { html } from '../helpers/html.mjs';
test('não há link nem menção ao Instagram em lugar nenhum da página', () => {
  assert.doesNotMatch(html, /instagram/i);
});
test('o rodapé não tem links externos', () => {
  const rodape = semSvg.match(/<footer[\s\S]*?<\/footer>/)[0];
  assert.doesNotMatch(rodape, /href="https?:/);
});
