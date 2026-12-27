// Prueba de punta a punta en un móvil simulado:  node pruebas/prueba.js [carpeta de capturas]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const raiz = path.join(__dirname, '../web'), fotos = process.argv[2];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(raiz, q.url === '/' ? 'index.html' : q.url.split('?')[0]);
  if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const nav = await chromium.launch(), ctx = await nav.newContext({ viewport: { width: 393, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(), fallos = []; p.setDefaultTimeout(4000); p.on('pageerror', e => fallos.push(e.message)); p.on('console', m => m.type() === 'error' && fallos.push(m.text()));
  const foto = async n => { if (fotos) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(fotos, n + '.png') }); } };
  const donde = w => p.evaluate(w => { // «he| old» busca el texto entero pero apunta a lo que va antes de la barra
    const t = document.getElementById('host').shadowRoot.getElementById('texto'), i = document.createTreeWalker(t, 4);
    for (let n; n = i.nextNode();) { const k = n.data.indexOf(w.replace('|', '')); if (k < 0) continue; const r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + (w + '|').indexOf('|')); const c = r.getBoundingClientRect(); if (c.left >= 0 && c.right <= innerWidth) return [c.left + c.width / 2, c.top + c.height / 2]; } }, w);
  const pulsa = async (w, hasta) => { const c = await donde(w); assert(c, 'no se ve: ' + w); await p.mouse.move(...c); await p.mouse.down(); await p.waitForTimeout(480);
    if (hasta) await p.mouse.move(...await donde(hasta), { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(150); return p.innerText('#ficha'); };
  const toca = async (x, y = 400) => { await p.mouse.click(x, y); await p.waitForTimeout(300); };
  const pie = () => p.innerText('#pie');

  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(700); await foto('1-vacia');
  await p.click('#muestra'); await p.waitForTimeout(600); await foto('2-cubierta');
  await toca(370); assert.match(await pie(), /The lighthouse/);
  assert.match(await pulsa('gazed'), /gazed → gaze[\s\S]*mirar/); await foto('3-diccionario');
  await p.click('#estrella'); await toca(200, 60); assert(await p.isHidden('#ficha'));
  assert.match(await pulsa('he| old'), /^The\n/, 'capitular'); await p.keyboard.press('Escape');
  assert.match(await pulsa('climbed', 'stairs'), /climbed its stairs[\s\S]*selección/); await foto('4-frase'); await p.keyboard.press('Escape');
  // Tema y letra: la página cambia de tamaño y el texto sigue a la vista
  await toca(200); await foto('5-barras'); await p.click('#b-letra'); await foto('6-aspecto'); await p.click('[data-v=noche]');
  for (let i = 0; i < 5; i++) await p.click('[data-n=cuerpo][data-d="1"]'); await p.mouse.click(200, 20); await p.waitForTimeout(200); await toca(200);
  const n = +(await pie()).match(/de (\d+)/)[1]; assert(n >= 2, 'debe haber varias páginas');
  await toca(370); await foto('7-noche'); const antes = await pie(); assert.match(antes, /2 de/);
  const limite = await p.evaluate(() => [...document.getElementById('host').shadowRoot.querySelectorAll('p')].every(x => [...x.getClientRects()].every(c => (c.left % innerWidth + innerWidth) % innerWidth >= 23)));
  assert(limite, 'columnas desalineadas');
  // Marcador, índice, búsqueda y volver
  await toca(200); await p.click('#b-marca'); assert.equal(await p.getAttribute('#b-marca', 'aria-pressed'), 'true');
  await p.click('#b-indice'); await foto('8-indice'); await p.click('.fila:has-text("The keeper")'); await p.waitForTimeout(300); assert.match(await pie(), /The keeper/);
  await toca(200); await p.click('#regresa'); await p.waitForTimeout(300); assert.equal(await pie(), antes);
  await toca(200); await p.click('#b-buscar'); await p.fill('#q', "couldn't open"); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  assert.match(await p.innerText('#rq'), /1 resultado/); await p.click('#rq .fila'); await p.waitForTimeout(300); assert(await donde('couldn'));
  assert.match(await pulsa('came'), /venir[\s\S]*come across[\s\S]*toparse/); assert.doesNotMatch(await p.innerText('#ficha'), /cum/); await foto('9-expresion');
  // Se recuerda la posición tras cerrar
  await toca(200, 20); const pos = await pie(); await p.waitForTimeout(600); await p.reload(); await p.waitForTimeout(600); await foto('10-biblioteca');
  await p.click('#ahora'); await p.waitForTimeout(600); assert.equal(await pie(), pos);
  await toca(200); await p.click('#salir'); await p.click('#v-palabras'); await p.waitForTimeout(200); assert.match(await p.innerText('#lista'), /gaze[\s\S]*Every evening she gazed/); await foto('11-palabras');
  assert.equal(await p.evaluate(() => atras()), true); await p.waitForTimeout(150); assert.equal(await p.evaluate(() => atras()), false);
  // Archivos defectuosos
  await p.setInputFiles('#archivo', { name: 'x.epub', mimeType: 'application/epub+zip', buffer: Buffer.from('no soy un zip '.repeat(9)) }); await p.waitForTimeout(300);
  assert.match(await p.innerText('#aviso'), /no es un ePub válido/);
  assert.deepEqual(fallos.filter(f => !/no es un ePub/.test(f)), []);
  console.log('Todo correcto'); await nav.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
