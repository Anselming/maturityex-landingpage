// Utilitários para ler public/index.html nos testes unitários.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const html = readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');

// Remove SVGs inline para facilitar buscas no markup.
export const semSvg = html.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>');

// Todo o CSS dos blocos <style>.
export const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');

// Devolve o corpo do bloco de uma at-rule (@media/@container) cuja condição contém `cond`.
export function atRuleBodies(prefix, cond) {
  const out = [];
  const re = new RegExp(`@${prefix}\\s*\\(${cond.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)\\s*\\{`, 'g');
  let m;
  while ((m = re.exec(css))) {
    let depth = 1, i = re.lastIndex;
    while (i < css.length && depth) { if (css[i] === '{') depth++; else if (css[i] === '}') depth--; i++; }
    out.push(css.slice(re.lastIndex, i - 1));
  }
  return out.join('\n');
}
