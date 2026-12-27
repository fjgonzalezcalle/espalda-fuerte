import { cargar, buscar, expresiones, normaliza, CATEGORIAS } from './diccionario.js';
import { Epub } from './epub.js';

const $ = id => document.getElementById(id);
const A = window.Android; // puente con la aplicación nativa; no existe en el navegador
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const aviso = t => { const a = $('aviso'); a.textContent = t; a.hidden = false; clearTimeout(aviso.t); aviso.t = setTimeout(() => a.hidden = true, 4500); };

/* ---------- Datos guardados en el móvil ---------- */
const base = new Promise((si, no) => {
  const r = indexedDB.open('lector', 1);
  r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('libros', { keyPath: 'id' }); d.createObjectStore('archivos'); d.createObjectStore('palabras', { keyPath: 'id' }); };
  r.onsuccess = () => si(r.result); r.onerror = () => no(r.error);
});
const op = async (almacen, modo, f) => { const t = (await base).transaction(almacen, modo), r = f(t.objectStore(almacen));
  return new Promise((si, no) => { t.oncomplete = () => si(r.result); t.onerror = t.onabort = () => no(t.error); }); };
const lee = (s, k) => op(s, 'readonly', o => o.get(k)), todo = s => op(s, 'readonly', o => o.getAll());
const pon = (s, v, k) => op(s, 'readwrite', o => k ? o.put(v, k) : o.put(v)), quita = (s, k) => op(s, 'readwrite', o => o.delete(k));

const pref = { tema: 'dia', tipo: 'Literata', cuerpo: 19, alto: 1.5, margen: 24, justo: false, volumen: false };
try { Object.assign(pref, JSON.parse(localStorage.pref || '{}')); } catch {}
const TIPOS = { Literata: 'Literata,serif', Sencilla: 'system-ui,Roboto,sans-serif' };
function aplicaTema() {
  document.documentElement.dataset.tema = pref.tema;
  const c = getComputedStyle(document.documentElement);
  A?.tema(c.getPropertyValue('--fondo').trim().replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3'), pref.tema === 'dia' || pref.tema === 'sepia');
}

/* ---------- Diálogo inferior ---------- */
const hoja = $('hoja');
function abreHoja(html) { hoja.innerHTML = `<div>${html}</div>`; if (!hoja.open) hoja.showModal(); hoja.scrollTop = 0; }
hoja.onclick = e => { if (e.target === hoja) hoja.close(); };

/* ---------- Biblioteca ---------- */
let vista = 'libros', portadas = [];
const COLORES = ['#7a1f35', '#1f4a6b', '#3d5a2c', '#6b3f1a', '#4b2f6b', '#1d5c58'];
function portada(l) {
  if (l.portada) { const u = URL.createObjectURL(l.portada); portadas.push(u); return `<img class="port" src="${u}" alt="">`; }
  return `<div class="port" style="background:${COLORES[l.titulo.length % COLORES.length]}">${esc(l.titulo)}</div>`;
}
async function pinta() {
  $('titulo-casa').textContent = vista === 'libros' ? 'Biblioteca' : 'Mis palabras';
  $('abrir').hidden = vista !== 'libros';
  $('v-libros').setAttribute('aria-pressed', vista === 'libros'); $('v-palabras').setAttribute('aria-pressed', vista !== 'libros');
  if (vista !== 'libros') return pintaPalabras();
  const libros = (await todo('libros')).sort((a, b) => (b.abierto || b.alta) - (a.abierto || a.alta));
  portadas.forEach(URL.revokeObjectURL); portadas = [];
  const L = $('lista');
  if (!libros.length) {
    L.innerHTML = `<div class="vacio"><img src="icono.svg" alt=""><h2>Tu primer libro</h2>
      <p>Añade un archivo ePub del móvil. Al leer, deja pulsada una palabra en inglés para ver qué significa.</p>
      <button id="muestra" class="fuerte">Probar con un cuento breve</button></div>`;
    $('muestra').onclick = async () => { const b = await (await fetch('muestra.epub')).arrayBuffer(); const id = await importa(b); if (id) abreLibro(id); };
    return;
  }
  const u = libros.find(l => l.abierto);
  L.scrollTop = 0; L.innerHTML = (u ? `<div id="ahora" role="button" tabindex="0" data-id="${esc(u.id)}">${portada(u)}<div><h2>${esc(u.titulo)}</h2><p>${esc(u.autor)}</p>
      <div class="tira"><i style="width:${u.avance * 100}%"></i></div><p style="margin:8px 0 0">Seguir leyendo · ${Math.round(u.avance * 100)} %</p></div></div>` : '') +
    `<div id="rejilla">${libros.map(l => `<div class="libro"><button data-id="${esc(l.id)}">${portada(l)}<b>${esc(l.titulo)}</b><span>${l.abierto ? Math.round(l.avance * 100) + ' %' : 'Sin empezar'}</span></button>
      <button class="mas" data-mas="${esc(l.id)}" aria-label="Opciones de ${esc(l.titulo)}"><svg viewBox="0 0 24 24"><path d="M12 6v.01M12 12v.01M12 18v.01"/></svg></button></div>`).join('')}</div>`;
}
$('lista').onclick = async e => {
  const m = e.target.closest('[data-mas]')?.dataset.mas, id = e.target.closest('[data-id]')?.dataset.id;
  if (m) {
    const l = await lee('libros', m);
    abreHoja(`<h2>${esc(l.titulo)}</h2><p>${esc(l.autor)}</p><button class="fila" id="borra">Quitar de la biblioteca</button><p><small>Se borran la copia guardada en la aplicación y tu avance; el archivo original y tus palabras se conservan.</small></p>`);
    $('borra').onclick = async () => { await quita('libros', m); await quita('archivos', m); hoja.close(); pinta(); };
  } else if (id) abreLibro(id);
};
$('lista').onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'ahora') abreLibro(e.target.dataset.id); };
$('abrir').onclick = () => $('archivo').click();
$('archivo').onchange = async e => {
  const fs = [...e.target.files]; e.target.value = ''; let id;
  for (const f of fs) id = await importa(await f.arrayBuffer()) || id;
  if (fs.length === 1 && id) abreLibro(id); else pinta();
};
async function importa(buf) {
  try {
    const e = await Epub.abrir(buf), id = `${e.titulo}|${buf.byteLength}`;
    if (!await lee('libros', id)) {
      await pon('archivos', buf, id);
      await pon('libros', { id, titulo: e.titulo, autor: e.autor, portada: await e.portada().catch(() => null), alta: Date.now(), abierto: 0, avance: 0, cap: 0, pos: 0, marcas: [] });
      navigator.storage?.persist?.();
    }
    return id;
  } catch (x) { console.error(x); aviso(x.name === 'QuotaExceededError' ? 'No queda espacio en el móvil para guardar el libro.' : x.message); }
}
for (const v of ['libros', 'palabras']) $('v-' + v).onclick = () => { vista = v; pinta(); };

/* ---------- Mis palabras ---------- */
let tapadas = false;
async function pintaPalabras() {
  const ps = (await todo('palabras')).sort((a, b) => b.fecha - a.fecha), L = $('lista');
  if (!ps.length) { L.innerHTML = `<div class="vacio"><h2>Aún no has guardado palabras</h2><p>Mientras lees, deja pulsada una palabra y toca la estrella. Aparecerá aquí con la frase del libro.</p></div>`; return; }
  L.innerHTML = `<div class="acciones"><button id="tapa" aria-pressed="${tapadas}">${tapadas ? 'Mostrar traducciones' : 'Practicar: tapar traducciones'}</button><button id="saca">Exportar a CSV</button></div>` +
    ps.map(p => `<article class="pal ${tapadas ? 'oculta' : ''}"><div><h3>${esc(p.palabra)}</h3><p><span class="es">${esc(p.es)}</span></p><q>${esc(p.frase)}</q><p><small>${esc(p.libro)}</small></p></div>
      <button data-oye="${esc(p.palabra)}" aria-label="Escuchar ${esc(p.palabra)}">${ALTAVOZ}</button><button data-quita="${esc(p.id)}" aria-label="Borrar ${esc(p.palabra)}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></article>`).join('');
  $('tapa').onclick = () => { tapadas = !tapadas; pintaPalabras(); };
  $('saca').onclick = () => {
    const c = s => `"${String(s).replace(/"/g, '""')}"`, t = '\ufeff' + [['Inglés', 'Español', 'Frase', 'Libro'], ...ps.map(p => [p.palabra, p.es, p.frase, p.libro])].map(f => f.map(c).join(',')).join('\r\n');
    if (A) return A.guardar('mis-palabras.csv', t);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv' })); a.download = 'mis-palabras.csv'; a.click();
  };
  L.querySelectorAll('.pal').forEach(x => x.onclick = async e => {
    const o = e.target.closest('[data-oye]'), q = e.target.closest('[data-quita]');
    if (o) di(o.dataset.oye); else if (q) { await quita('palabras', q.dataset.quita); pintaPalabras(); } else x.classList.remove('oculta');
  });
}
const ALTAVOZ = '<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11"/></svg>';
function di(t) {
  if (A) return A.decir(t);
  if (!window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(t); u.lang = 'en-GB'; speechSynthesis.cancel(); speechSynthesis.speak(u);
}

/* ---------- Lector ---------- */
const sombra = $('host').attachShadow({ mode: 'open' });
sombra.innerHTML = '<link rel="stylesheet" href="texto.css"><style id="medidas"></style><style id="suyo"></style><div id="caja"><div id="texto"></div></div>';
const texto = sombra.getElementById('texto'), caja = sombra.getElementById('caja');
let libro, epub, cap = -1, pag = 0, pags = 1, paso = 1, T = '', nodos = [], turno = 0, saltos = [], pos = 0, secciones = [];

async function abreLibro(id) {
  try {
    libro = await lee('libros', id);
    epub?.cerrar(); epub = await Epub.abrir(await lee('archivos', id));
  } catch (x) { console.error(x); return aviso(x.message); }
  libro.abierto = Date.now(); saltos = []; cap = -1;
  $('casa').hidden = true; $('lector').hidden = false; $('nombre').textContent = libro.titulo; tapas(false);
  // Sin las letras cargadas el recuento de páginas saldría mal.
  await Promise.all(['16px Literata', 'italic 16px Literata', 'bold 16px Literata'].map(f => document.fonts.load(f))).catch(() => {});
  await muestra(Math.min(libro.cap, epub.caps.length - 1), { o: libro.pos });
  A?.leyendo(true, pref.volumen);
}
async function salir() {
  await guarda(); tapas(false); cierraFicha(); epub?.cerrar(); epub = null; libro = null; cap = -1; texto.replaceChildren();
  $('lector').hidden = true; $('casa').hidden = false; A?.leyendo(false, false); pinta();
}

/** Enseña un capítulo. donde: {o: carácter} | {id: ancla} | {fin: true} */
async function muestra(n, donde = { o: 0 }) {
  const t = ++turno; cierraFicha();
  if (n !== cap) {
    let c; try { c = await epub.capitulo(n); } catch (x) { console.error(x); return aviso('No se ha podido leer este capítulo.'); }
    if (t !== turno) return;
    cap = n; sombra.getElementById('suyo').textContent = c.css; texto.lang = epub.idioma;
    texto.replaceChildren(...c.nodos, Object.assign(document.createElement('span'), { id: 'fin-cap' }));
    texto.dataset.clase = c.clase; indexa();
    await Promise.race([Promise.all([...texto.querySelectorAll('img')].map(i => i.decode?.().catch(() => {}))), new Promise(r => setTimeout(r, 1500))]);
    if (t !== turno) return;
  }
  mide();
  let p = 0;
  if (donde.fin) p = pags - 1;
  else if (donde.id) { p = pagAncla(donde.id); }
  else p = pagDe(donde.o || 0);
  ve(p, false, donde.o);
}
function mide() {
  const W = $('pagina').clientWidth, H = $('pagina').clientHeight, m = pref.margen, cols = W > 900 ? 2 : 1;
  const alto = H - 30 - 38, w = W - 2 * m;
  paso = W;
  sombra.getElementById('medidas').textContent = `:host{--alto:${alto}px}#caja{left:${m}px;top:30px;width:${w}px;height:${alto}px}
    #texto{columns:${cols};column-gap:${2 * m}px;font:${pref.cuerpo}px/${pref.alto} ${TIPOS[pref.tipo] || TIPOS.Literata}}`;
  texto.className = (texto.dataset.clase || '') + (pref.justo ? ' justo' : '');
  caja.style.transition = 'none'; caja.style.transform = 'none';
  pags = Math.max(1, columna(texto.lastElementChild.getBoundingClientRect().left) + 1);
  secciones = epub.indice.map(x => x.cap < cap ? -1 : x.cap > cap ? Infinity : x.id ? pagAncla(x.id) : 0);
}
function pagAncla(id) {
  const e = texto.querySelector(`[id="${CSS.escape(id)}"],[name="${CSS.escape(id)}"]`);
  return e ? columna((e.getClientRects()[0] || e.getBoundingClientRect()).left) : 0;
}
// Página a la que pertenece una coordenada horizontal, sea cual sea la página visible.
const columna = x => Math.max(0, Math.floor((x - texto.getBoundingClientRect().left + pref.margen + 1) / paso));

function ve(p, anima = true, o) {
  pag = Math.max(0, Math.min(pags - 1, p));
  caja.style.transition = anima && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'transform .18s ease-out' : 'none';
  caja.style.transform = `translateX(${-pag * paso}px)`;
  pos = o ?? primero(pag);
  pie(); clearTimeout(ve.t); ve.t = setTimeout(guarda, 400);
}
async function pasa(d) {
  cierraFicha();
  if (pag + d >= 0 && pag + d < pags) ve(pag + d);
  else if (d > 0 && cap < epub.caps.length - 1) await muestra(cap + 1);
  else if (d < 0 && cap > 0) await muestra(cap - 1, { fin: true });
  else if (d > 0) aviso('Has llegado al final del libro.');
}
const total = () => epub.caps.reduce((s, c) => s + c.tam, 0);
function avance() {
  const antes = epub.caps.slice(0, cap).reduce((s, c) => s + c.tam, 0);
  return cap === epub.caps.length - 1 && pag === pags - 1 ? 1 : (antes + epub.caps[cap].tam * pag / pags) / total();
}
const seccion = () => secciones.findLastIndex(p => p <= pag);
const titulo = () => epub.indice[seccion()]?.t || libro.titulo;
function pie() {
  const a = Math.round(avance() * 100) + ' %';
  $('pie-cap').textContent = titulo(); $('pie-pag').textContent = `${pag + 1} de ${pags} · ${a}`;
  $('desliza').value = avance() * 1000; $('porc').textContent = a;
  $('b-marca').setAttribute('aria-pressed', !!marcaAqui()); $('regresa').hidden = !saltos.length;
}
async function guarda() { if (libro && epub && cap >= 0) { Object.assign(libro, { cap, pos, avance: avance() }); await pon('libros', libro).catch(console.error); } }

/* Texto seguido del capítulo (T) y a qué nodo corresponde cada carácter */
const BLOQUE = /^(p|div|h\d|li|ul|ol|blockquote|section|article|td|th|tr|table|br|hr|dd|dt|pre|figure|figcaption|header|footer|aside|main)$/i;
function indexa() {
  T = ''; nodos = [];
  (function anda(n) {
    for (const h of n.childNodes) {
      if (h.nodeType === 3) { nodos.push({ n: h, o: T.length }); T += h.data; }
      else if (h.nodeType === 1) { const b = BLOQUE.test(h.localName); if (b) T += '\n'; anda(h); if (b) T += '\n'; }
    }
  })(texto);
}
function nodoDe(o) { let a = 0, b = nodos.length - 1; while (a < b) { const m = (a + b + 1) >> 1; nodos[m].o <= o ? a = m : b = m - 1; } return nodos[a]; }
function rango(a, b) {
  const r = document.createRange(), x = nodoDe(a), y = nodoDe(Math.max(a, b - 1));
  r.setStart(x.n, Math.min(a - x.o, x.n.length)); r.setEnd(y.n, Math.max(0, Math.min(b - y.o, y.n.length))); return r;
}
function pagDe(o) {
  if (!nodos.length || o <= 0) return 0;
  o = Math.min(o, T.length - 1);
  while (o < T.length - 1 && /\s/.test(T[o])) o++;
  const c = rango(o, o + 1).getClientRects()[0]; return c ? columna(c.left) : 0;
}
function primero(p) { // primer carácter de la página
  if (!p || !nodos.length) return 0;
  let a = 0, b = T.length - 1;
  while (a < b) { const m = (a + b) >> 1; pagDe(m) >= p ? b = m : a = m + 1; }
  return a;
}

/* ---------- Pulsación larga y diccionario ---------- */
const PALABRA = /[\p{L}\p{N}\u00ad]+(?:['’\-‑][\p{L}\p{N}\u00ad]+)*/gu;
const dentro = (r, x, y, h) => x >= r.left - h && x <= r.right + h && y >= r.top - h && y <= r.bottom + h;
function palabraEn(x, y) {
  let mejor = null, d = 14; // margen, en píxeles, para dedos imprecisos
  const el = sombra.elementFromPoint(x, y) || texto;
  for (const zona of el === texto ? [texto] : [el, texto]) {
    for (const { n, o } of nodos) {
      if (!zona.contains(n) || !n.data.trim()) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      if (![...r.getClientRects()].some(c => dentro(c, x, y, 14))) continue;
      for (const m of n.data.matchAll(PALABRA)) {
        r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        for (const c of r.getClientRects()) {
          const e = Math.hypot(Math.max(c.left - x, 0, x - c.right), Math.max(c.top - y, 0, y - c.bottom));
          if (e < d) { d = e; mejor = o + m.index; }
        }
      }
    }
    if (mejor !== null) break;
  }
  if (mejor === null) return null;
  // Se completa sobre el texto seguido: la capitular «O» + «nce» es una sola palabra.
  const ini = Math.max(0, mejor - 60);
  for (const m of T.slice(ini, mejor + 60).matchAll(PALABRA)) if (ini + m.index <= mejor && ini + m.index + m[0].length > mejor) return [ini + m.index, ini + m.index + m[0].length];
  return null;
}
function pintaMarcas(a, b) {
  $('marcas').innerHTML = [...rango(a, b).getClientRects()].filter(c => c.width > 1).map(c => `<i style="left:${c.left - 2}px;top:${c.top}px;width:${c.width + 4}px;height:${c.height}px"></i>`).join('');
}
function frase(a, b) {
  let i = a, f = b;
  while (i > 0 && a - i < 300 && !(/[.!?…\n]/.test(T[i - 1]) && !/\b(Mr|Mrs|Ms|Dr|St)\.$/.test(T.slice(Math.max(0, i - 4), i)))) i--;
  while (f < T.length && f - b < 300 && T[f] !== '\n' && !(/[.!?…]/.test(T[f]) && !/\b(Mr|Mrs|Ms|Dr|St)$/.test(T.slice(Math.max(0, f - 3), f)))) f++;
  return T.slice(i, f + 1).replace(/^[\s”’"')]+/, '').replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim();
}
function acepciones(s) {
  const g = new Map(); for (const [c, es] of s) g.set(c, [...(g.get(c) || []), es]);
  return [...g].map(([c, l]) => `<p>${c ? `<em>${CATEGORIAS[c] || ''}</em>` : ''}${l.slice(0, 5).map(esc).join('; ')}</p>`).join('');
}
async function consulta(a, b) {
  const elegido = normaliza(T.slice(a, b)), F = frase(a, b), ps = [...T.slice(a, b).matchAll(PALABRA)];
  const varias = ps.length > 1;
  let res, exp = [];
  if (varias) res = expresiones(ps.map(p => p[0]), 0).filter(x => x.lema.split(' ').length >= ps.length - 1);
  else {
    res = buscar(elegido);
    const ini = Math.max(0, a - 80), linea = T.slice(ini, b + 80);
    // Solo palabras seguidas: una coma o un punto corta la expresión.
    const v = [...linea.matchAll(PALABRA)].map(m => ({ t: m[0], i: ini + m.index, f: ini + m.index + m[0].length }));
    const k = v.findIndex(p => p.i === a); let i = k, j = k;
    while (i > 0 && /^\s+$/.test(T.slice(v[i - 1].f, v[i].i)) && !/\n\s*\n/.test(T.slice(v[i - 1].f, v[i].i))) i--;
    while (j < v.length - 1 && /^\s+$/.test(T.slice(v[j].f, v[j + 1].i)) && !/\n\s*\n/.test(T.slice(v[j].f, v[j + 1].i))) j++;
    if (k >= 0) exp = expresiones(v.slice(i, j + 1).map(p => p.t), k - i);
  }
  const principal = res[0] || exp[0], lema = principal?.lema || elegido.toLowerCase();
  const id = lema + '|' + libro.id;
  const cabeza = varias ? elegido : principal && principal.lema.toLowerCase() !== elegido.toLowerCase() && !exp.includes(principal) ? `${elegido} → ${principal.lema}` : elegido;
  const nota = res.find(r => r.nota)?.nota;
  const url = t => `https://translate.google.com/?sl=en&tl=es&op=translate&text=${encodeURIComponent(t)}`;
  const f = $('ficha');
  f.innerHTML = `<div class="cab"><h2>${esc(cabeza)}</h2><button id="oye" aria-label="Escuchar">${ALTAVOZ}</button>
      <button id="estrella" aria-label="Guardar en Mis palabras" aria-pressed="${!!await lee('palabras', id)}"><svg viewBox="0 0 24 24"><path d="M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/></svg></button></div>
    <div class="cuerpo">${res.slice(0, 1).map(r => (varias && r.lema !== elegido.toLowerCase() ? `<h3>${esc(r.lema)}</h3>` : '') + acepciones(r.sentidos)).join('')}
      ${[...exp, ...res.slice(1, 3)].map(r => `<h3>${esc(r.lema)}</h3>${acepciones(r.sentidos)}`).join('')}
      ${nota ? `<p class="nota">${esc(nota)}</p>` : ''}
      ${principal ? '' : `<p class="nota">${varias ? 'Esta expresión no está' : 'No está'} en el diccionario sin conexión.</p>`}</div>
    <a class="trad" href="${esc(url(varias || !principal ? elegido : F))}" target="_blank" rel="noreferrer">${varias || !principal ? 'Traducir la selección con Google' : 'Traducir la frase con Google'}</a>`;
  const r = rango(a, b).getBoundingClientRect();
  f.className = r.top + r.height / 2 > $('pagina').clientHeight / 2 ? 'arriba' : 'abajo'; f.hidden = false;
  $('oye').onclick = () => di(elegido);
  $('estrella').onclick = async e => {
    const x = e.currentTarget, ya = x.getAttribute('aria-pressed') === 'true';
    if (ya) await quita('palabras', id);
    else await pon('palabras', { id, palabra: lema, es: principal ? principal.sentidos.slice(0, 3).map(s => s[1]).join('; ') : '', frase: F, libro: libro.titulo, fecha: Date.now() });
    x.setAttribute('aria-pressed', !ya);
  };
}
function cierraFicha() { $('ficha').hidden = true; $('marcas').innerHTML = ''; }

let g = null; // gesto en curso
const P = $('pagina');
P.oncontextmenu = e => e.preventDefault();
P.onpointerdown = e => {
  if (!e.isPrimary || e.button) return;
  g = { x: e.clientX, y: e.clientY, t: Date.now() }; P.setPointerCapture(e.pointerId);
  g.reloj = setTimeout(() => {
    if (!g) return;
    const p = palabraEn(g.x, g.y); if (!p) return;
    tapas(false); g.sel = p; g.a = p[0]; g.b = p[1]; navigator.vibrate?.(12); pintaMarcas(...p); consulta(...p);
  }, 380);
};
P.onpointermove = e => {
  if (!g || !e.isPrimary) return;
  if (!g.sel) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 10) clearTimeout(g.reloj); return; }
  const p = palabraEn(e.clientX, e.clientY); if (!p) return;
  const a = Math.min(p[0], g.sel[0]), b = Math.max(p[1], g.sel[1]);
  if (a !== g.a || b !== g.b) { g.a = a; g.b = b; g.cambia = true; pintaMarcas(a, b); $('ficha').hidden = true; }
};
P.onpointercancel = () => { clearTimeout(g?.reloj); g = null; };
P.onpointerup = e => {
  if (!g || !e.isPrimary) return;
  const s = g; g = null; clearTimeout(s.reloj);
  if (s.sel) { if (s.cambia) consulta(s.a, s.b); return; }
  const dx = e.clientX - s.x, dy = e.clientY - s.y;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) return void pasa(dx < 0 ? 1 : -1);
  if (Math.hypot(dx, dy) > 10) return;
  if (!$('ficha').hidden) return cierraFicha();
  if (!$('barra').hidden) return tapas(false);
  const el = sombra.elementFromPoint(s.x, s.y), h = el?.closest?.('a[href],a')?.getAttribute('href');
  if (h) {
    const d = !/^[a-z]+:/i.test(h) && epub.destino(epub.caps[cap].ruta, h);
    if (d) { saltos.push({ cap, o: pos }); return void muestra(d.cap, d.id ? { id: d.id } : { o: 0 }).then(() => tapas(true)); }
    if (/^https?:/i.test(h)) return void window.open(h, '_blank', 'noreferrer');
  }
  const z = s.x / P.clientWidth;
  if (z < .28) pasa(-1); else if (z > .72) pasa(1); else tapas(true);
};
addEventListener('keydown', e => {
  if ($('lector').hidden || hoja.open || e.target.matches('input')) return;
  if (['ArrowRight', 'PageDown', ' '].includes(e.key)) pasa(1); else if (['ArrowLeft', 'PageUp'].includes(e.key)) pasa(-1); else if (e.key === 'Escape') atras();
});

/* ---------- Barras, índice, buscador y aspecto ---------- */
function tapas(v) { $('barra').hidden = $('avance').hidden = !v; if (v) { cierraFicha(); pie(); } }
$('salir').onclick = salir;
$('regresa').onclick = () => { const s = saltos.pop(); if (s) muestra(s.cap, { o: s.o }).then(() => tapas(saltos.length > 0)); };
$('desliza').oninput = e => $('porc').textContent = Math.round(e.target.value / 10) + ' %';
$('desliza').onchange = async e => {
  let r = e.target.value / 1000 * total(), i = 0;
  while (i < epub.caps.length - 1 && r >= epub.caps[i].tam) r -= epub.caps[i++].tam;
  saltos.push({ cap, o: pos });
  await muestra(i); ve(Math.floor(r / epub.caps[i].tam * pags), false); tapas(true);
};
const marcaAqui = () => libro.marcas.find(m => m.cap === cap && pagDe(m.o) === pag);
$('b-marca').onclick = async () => {
  const m = marcaAqui();
  if (m) libro.marcas.splice(libro.marcas.indexOf(m), 1);
  else { const o = pag ? primero(pag) : 0; libro.marcas.push({ cap, o, t: titulo(), x: T.slice(o, o + 140).replace(/\s+/g, ' ').trim(), p: Math.round(avance() * 100) }); }
  pie(); await guarda();
};
const salta = (c, donde) => { hoja.close(); saltos.push({ cap, o: pos }); tapas(false); return muestra(c, donde); };
$('b-indice').onclick = () => {
  const ms = [...libro.marcas].sort((a, b) => a.cap - b.cap || a.o - b.o), act = seccion();
  abreHoja((ms.length ? `<h2>Marcadores</h2>${ms.map((m, i) => `<button class="fila" data-m="${i}">${esc(m.x)}…<small>${esc(m.t)} · ${m.p} %</small></button>`).join('')}<h2 style="margin-top:22px">Índice</h2>` : '<h2>Índice</h2>') +
    epub.indice.map((x, i) => `<button class="fila ${i === act ? 'aqui' : ''}" style="padding-left:${8 + x.n * 18}px" data-i="${i}">${esc(x.t)}</button>`).join(''));
  hoja.firstChild.onclick = e => { const { m, i } = e.target.closest('.fila')?.dataset || {};
    if (m) salta(ms[m].cap, { o: ms[m].o }); else if (i) { const x = epub.indice[i]; salta(x.cap, x.id ? { id: x.id } : { o: 0 }); } };
};
$('b-buscar').onclick = () => {
  abreHoja('<h2>Buscar en el libro</h2><form id="fq"><input id="q" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" aria-label="Texto que buscar" placeholder="Palabra o frase"></form><div id="rq"></div>');
  $('q').focus();
  $('fq').onsubmit = async e => {
    e.preventDefault(); const q = $('q').value.trim().toLowerCase().replace(/’/g, "'"); if (!q) return;
    $('q').blur(); const R = $('rq'), fs = [], e0 = epub; R.innerHTML = '<p>Buscando…</p>';
    for (let c = 0; c < e0.caps.length && fs.length < 100; c++) {
      if (!hoja.open || epub !== e0) return;
      const t = await textoDe(e0, c).catch(() => ''), l = t.toLowerCase().replace(/’/g, "'");
      for (let i = l.indexOf(q); i >= 0 && fs.length < 100; i = l.indexOf(q, i + q.length)) fs.push({ c, i, a: t.slice(Math.max(0, i - 40), i), m: t.slice(i, i + q.length), d: t.slice(i + q.length, i + q.length + 60) });
    }
    R.innerHTML = `<p>${fs.length === 100 ? 'Primeros 100 resultados' : fs.length === 1 ? '1 resultado' : fs.length + ' resultados'}</p>` + fs.map((f, i) => `<button class="fila" data-f="${i}">…${esc(f.a)}<mark>${esc(f.m)}</mark>${esc(f.d)}…</button>`).join('');
    R.onclick = async e => { const f = fs[e.target.closest('.fila')?.dataset.f]; if (f) { await salta(f.c, { o: f.i }); pintaMarcas(f.i, f.i + q.length); } };
  };
};
async function textoDe(e, c) { // mismo recorrido que indexa(), para que coincidan las posiciones
  let t = ''; (function anda(l) { for (const h of l) if (h.nodeType === 3) t += h.data; else if (h.nodeType === 1) { const b = BLOQUE.test(h.localName); if (b) t += '\n'; anda(h.childNodes); if (b) t += '\n'; } })((await e.capitulo(c)).nodos); return t;
}
$('b-letra').onclick = aspecto;
function aspecto() {
  const o = (k, v, t) => `<button data-k="${k}" data-v="${v}" aria-pressed="${String(pref[k]) === String(v)}">${t}</button>`;
  const n = (k, d, min, max, t) => `<button data-n="${k}" data-d="${-d}" data-min="${min}" data-max="${max}" aria-label="Menos ${t}">−</button><output>${pref[k]}</output><button data-n="${k}" data-d="${d}" data-min="${min}" data-max="${max}" aria-label="Más ${t}">+</button>`;
  abreHoja(`<h2>Aspecto</h2>
    <div class="op"><span>Fondo</span>${o('tema', 'dia', 'Día')}${o('tema', 'sepia', 'Sepia')}${o('tema', 'noche', 'Noche')}${o('tema', 'negro', 'Negro')}</div>
    <div class="op"><span>Tamaño de letra</span>${n('cuerpo', 1, 12, 40, 'tamaño')}</div>
    <div class="op"><span>Tipo de letra</span>${o('tipo', 'Literata', 'De libro')}${o('tipo', 'Sencilla', 'Sencilla')}</div>
    <div class="op"><span>Espacio entre líneas</span>${n('alto', .1, 1.1, 2.2, 'espacio entre líneas')}</div>
    <div class="op"><span>Márgenes</span>${n('margen', 4, 8, 60, 'margen')}</div>
    <div class="op"><span>Alineación</span>${o('justo', false, 'Izquierda')}${o('justo', true, 'Justificada')}</div>
    ${A ? `<div class="op"><span>Pasar página con los botones de volumen</span>${o('volumen', false, 'No')}${o('volumen', true, 'Sí')}</div>` : ''}`);
  hoja.firstChild.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, y = hoja.scrollTop;
    if (d.k) pref[d.k] = d.v === 'true' ? true : d.v === 'false' ? false : d.v;
    else pref[d.n] = Math.round(Math.min(d.max, Math.max(d.min, pref[d.n] + +d.d)) * 10) / 10;
    localStorage.pref = JSON.stringify(pref); aplicaTema(); A?.leyendo(true, pref.volumen); recoloca(); aspecto(); hoja.scrollTop = y;
  };
}
function recoloca() { if (epub && cap >= 0) { const o = pos; cierraFicha(); mide(); ve(pagDe(o), false, o); } }
let anchoPrevio = innerWidth;
addEventListener('resize', () => { clearTimeout(recoloca.t); recoloca.t = setTimeout(() => {
  // El teclado del buscador también cambia el alto: con la hoja abierta se espera a que se cierre.
  if (hoja.open && innerWidth === anchoPrevio) return hoja.addEventListener('close', () => setTimeout(recoloca, 250), { once: true });
  anchoPrevio = innerWidth; recoloca(); }, 120); });
addEventListener('visibilitychange', () => { if (document.hidden) guarda(); });

/* ---------- Lo que llama la aplicación nativa ---------- */
function atras() {
  if (hoja.open) hoja.close(); else if (!$('ficha').hidden) cierraFicha(); else if (!$('barra').hidden) tapas(false);
  else if (!$('lector').hidden) salir(); else if (vista !== 'libros') { vista = 'libros'; pinta(); } else return false;
  return true;
}
window.atras = atras;
window.volumen = d => { if (!$('lector').hidden && !hoja.open) pasa(d); };
window.entrante = async () => { // ePub abierto desde el gestor de archivos
  if (!A?.hayLibro()) return;
  const r = await fetch('/_entrante?' + Date.now()); if (!r.ok) return aviso('No se ha podido abrir el archivo.');
  const id = await importa(await r.arrayBuffer()); if (id) { if (epub) await guarda(); abreLibro(id); }
};

aplicaTema(); pinta();
fetch('dict.json').then(r => r.json()).then(cargar).catch(e => { console.error(e); aviso('No se ha podido cargar el diccionario.'); });
window.entrante();
