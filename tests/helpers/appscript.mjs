// Executa apps-script/Code.gs (o doPost real) num sandbox com simulações mínimas dos serviços do Google.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './html.mjs';

class Aba {
  constructor(nome) { this.nome = nome; this.linhas = []; }          // linhas[0] = linha 1 da planilha
  get(r, c) { return (this.linhas[r - 1] || [])[c - 1] ?? ''; }
  set(r, c, v) { while (this.linhas.length < r) this.linhas.push([]); this.linhas[r - 1][c - 1] = v; }
  getLastRow() { return this.linhas.length; }
  getLastColumn() { return Math.max(0, ...this.linhas.map((l) => l.length)); }
  appendRow(vals) { this.linhas.push([...vals]); }
  setFrozenRows() {} setColumnWidth() {} insertColumnBefore() {}
  getRange(r, c, nr = 1, nc = 1) {
    const aba = this;
    if (typeof r === 'string') return { setNumberFormat() {} };
    return {
      getValue: () => aba.get(r, c),
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => aba.get(r + i, c + j))),
      setValue: (v) => aba.set(r, c, v),
      setValues: (m) => m.forEach((lin, i) => lin.forEach((v, j) => aba.set(r + i, c + j, v))),
      setNumberFormats() {}, setNumberFormat() {},
      clearContent: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) aba.set(r + i, c + j, ''); },
      createTextFinder: (txt) => ({
        matchEntireCell() { return this; },
        findNext: () => { for (let i = 0; i < nr; i++) if (String(aba.get(r + i, c)) === txt) return { getRow: () => r + i }; return null; },
      }),
    };
  }
}

export function criaAppsScript() {
  const abas = new Map();
  const emails = [];
  const props = new Map();
  const planilha = {
    getSheetByName: (n) => abas.get(n) || null,
    insertSheet: (n) => { const a = new Aba(n); abas.set(n, a); return a; },
  };
  const sandbox = {
    console: { error() {}, log() {} },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => planilha, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), deleteProperty: (k) => props.delete(k) }) },
    MailApp: { sendEmail: (m) => emails.push(m) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (s) => ({ conteudo: s, setMimeType() { return this; } }),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(path.join(ROOT, 'apps-script', 'Code.gs'), 'utf8') +
    '\nthis.__doPost = doPost; this.__PLANOS = PLANOS; this.__COLUNAS = COLUNAS;', sandbox, { filename: 'Code.gs' });
  return {
    planos: sandbox.__PLANOS,
    colunas: sandbox.__COLUNAS,
    abas, emails,
    // Envia o corpo (string ou objeto) como o navegador enviaria e devolve { success }.
    post(corpo) {
      const contents = typeof corpo === 'string' ? corpo : JSON.stringify(corpo);
      return JSON.parse(sandbox.__doPost({ postData: { contents } }).conteudo);
    },
  };
}
