// Servidor estático + navegador (puppeteer-core) para os testes web.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { ROOT } from './html.mjs';

const MIME = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.png': 'image/png', '.ico': 'image/x-icon' };

export function chromePath() {
  const candidatos = [process.env.CHROME_PATH, '/snap/bin/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'];
  return candidatos.find((p) => p && existsSync(p));
}

// SITE_DIR permite testar outra pasta; por padrão roda ./build e serve dist/.
export async function sobeSite() {
  let dir = process.env.SITE_DIR;
  if (!dir) { execFileSync(path.join(ROOT, 'build'), { stdio: 'pipe' }); dir = path.join(ROOT, 'dist'); }
  const server = http.createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(dir, p);
      if (!file.startsWith(dir)) throw new Error('fora do dir');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(404); res.end('404'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  return { url, fecha: () => new Promise((r) => server.close(r)) };
}

export async function abreNavegador() {
  const executablePath = chromePath();
  if (!executablePath) return null;
  return puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
}

// Abre a página numa largura de tela; celular (<700) emula toque.
export async function abrePagina(browser, url, largura, altura = 844) {
  const page = await browser.newPage();
  await page.setCacheEnabled(false);
  await page.setViewport({ width: largura, height: altura, isMobile: largura < 700, hasTouch: largura < 700 });
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.dobra');
  await new Promise((r) => setTimeout(r, 500));
  return page;
}

export const rola = async (page, y) => {
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await new Promise((r) => setTimeout(r, 600));
};

export const rolaAte = async (page, sel) => {
  await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel);
  await new Promise((r) => setTimeout(r, 600));
};
