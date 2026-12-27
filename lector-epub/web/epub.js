// Lectura de archivos ePub (un ZIP con páginas XHTML) sin bibliotecas externas.
const dec = new TextDecoder();

export class Zip {
  constructor(buf) {
    this.b = new Uint8Array(buf); this.v = new DataView(buf); this.m = new Map();
    let p = buf.byteLength - 22; const tope = Math.max(0, p - 65536);
    while (p >= tope && this.v.getUint32(p, true) !== 0x06054b50) p--;
    if (p < tope || p < 0) throw Error('El archivo no es un ePub válido o está incompleto.');
    let n = this.v.getUint16(p + 10, true), o = this.v.getUint32(p + 16, true);
    while (n-- && this.v.getUint32(o, true) === 0x02014b50) {
      const g = k => this.v.getUint16(o + k, true), G = k => this.v.getUint32(o + k, true);
      const nombre = dec.decode(this.b.subarray(o + 46, o + 46 + g(28)));
      this.m.set(nombre, { met: g(10), cifrado: g(8) & 1, tam: G(20), real: G(24), ini: G(42) });
      o += 46 + g(28) + g(30) + g(32);
    }
  }
  entrada(r) {
    if (this.m.has(r)) return this.m.get(r);
    const l = r.toLowerCase();
    for (const [k, e] of this.m) if (k.toLowerCase() === l) return e;
  }
  async bytes(r) {
    const e = this.entrada(r); if (!e) return null;
    if (e.cifrado) throw Error('El libro está protegido con contraseña.');
    const i = e.ini + 30 + this.v.getUint16(e.ini + 26, true) + this.v.getUint16(e.ini + 28, true);
    const d = this.b.subarray(i, i + e.tam);
    if (!e.met) return d;
    if (e.met !== 8) throw Error('El libro usa un formato de compresión no admitido.');
    return new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  }
  async texto(r) {
    const b = await this.bytes(r); if (!b) return null;
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
    const cod = /encoding=["']([\w-]+)["']/.exec(dec.decode(b.subarray(0, 200)))?.[1] || 'utf-8';
    try { return new TextDecoder(cod).decode(b); } catch { return dec.decode(b); }
  }
}

const todos = (d, n) => [...d.getElementsByTagNameNS('*', n)];
const xml = t => new DOMParser().parseFromString(t, 'application/xml');
export function ruta(base, rel) {
  let r = rel.split('#')[0]; try { r = decodeURIComponent(r); } catch {}
  const p = r.startsWith('/') ? [] : base.split('/').slice(0, -1);
  for (const x of r.split('/')) x === '..' ? p.pop() : x && x !== '.' && p.push(x);
  return p.join('/');
}
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp' };

export class Epub {
  static async abrir(buf) {
    const e = new Epub(); e.zip = new Zip(buf); e.urls = new Map();
    const cif = await e.zip.texto('META-INF/encryption.xml');
    // Cifrar solo las tipografías es normal y no impide leer; lo demás es DRM.
    if (cif && todos(xml(cif), 'EncryptionMethod').some(m => !/idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/.test(m.getAttribute('Algorithm'))))
      throw Error('Este libro tiene protección anticopia (DRM) y no se puede abrir fuera de la aplicación de su tienda.');
    const cont = await e.zip.texto('META-INF/container.xml');
    const opfR = cont && todos(xml(cont), 'rootfile')[0]?.getAttribute('full-path');
    const opfT = opfR && await e.zip.texto(opfR);
    if (!opfT) throw Error('El archivo no es un ePub válido.');
    const opf = xml(opfT), man = {};
    for (const i of todos(opf, 'item')) man[i.getAttribute('id')] = { r: ruta(opfR, i.getAttribute('href') || ''), t: i.getAttribute('media-type') || '', p: i.getAttribute('properties') || '' };
    const dato = n => todos(opf, n).map(x => x.textContent.trim()).filter(Boolean);
    e.titulo = dato('title')[0] || 'Sin título'; e.autor = dato('creator').join(', '); e.idioma = dato('language')[0] || 'en';
    e.caps = todos(opf, 'itemref').map(i => man[i.getAttribute('idref')]).filter(i => i && e.zip.entrada(i.r))
      .map(i => ({ ruta: i.r, tam: e.zip.entrada(i.r).real || 1 }));
    if (!e.caps.length) throw Error('El ePub no contiene capítulos legibles.');
    const idPort = todos(opf, 'meta').find(m => m.getAttribute('name') === 'cover')?.getAttribute('content');
    const items = Object.values(man);
    e.portadaR = (items.find(i => i.p.split(' ').includes('cover-image')) || man[idPort] ||
      items.find(i => i.t.startsWith('image/') && /cover|portada/i.test(i.r)))?.r;
    e.indice = [];
    try {
      const nav = items.find(i => i.p.split(' ').includes('nav'));
      if (nav) {
        const d = e.dom(await e.zip.texto(nav.r)), ns = todos(d, 'nav');
        const n = ns.find(x => /toc/.test(x.getAttribute('epub:type') || x.getAttributeNS('http://www.idpf.org/2007/ops', 'type') || x.getAttribute('role') || '')) || ns[0];
        for (const a of n ? todos(n, 'a') : []) { let k = 0; for (let p = a.parentElement; p && p !== n; p = p.parentElement) if (p.localName === 'ol') k++;
          e.anota(a.textContent, nav.r, a.getAttribute('href'), k - 1); }
      }
      if (!e.indice.length) {
        const ncx = man[todos(opf, 'spine')[0]?.getAttribute('toc')] || items.find(i => /ncx/.test(i.t));
        if (ncx) for (const p of todos(xml(await e.zip.texto(ncx.r)), 'navPoint')) {
          let k = 0; for (let q = p.parentElement; q; q = q.parentElement) if (q.localName === 'navPoint') k++;
          e.anota(todos(p, 'text')[0]?.textContent || '', ncx.r, todos(p, 'content')[0]?.getAttribute('src'), k);
        }
      }
    } catch (x) { console.warn('Índice ilegible', x); }
    if (!e.indice.length) e.indice = e.caps.map((c, i) => ({ t: 'Sección ' + (i + 1), cap: i, id: '', n: 0 }));
    return e;
  }
  anota(t, base, href, n) {
    const d = href && this.destino(base, href);
    if (d) this.indice.push({ t: t.replace(/\s+/g, ' ').trim() || '—', n: Math.max(0, n), ...d });
  }
  destino(base, href) {
    const r = href.startsWith('#') ? base : ruta(base, href), cap = this.caps.findIndex(c => c.ruta === r);
    let id = href.split('#')[1] || ''; try { id = decodeURIComponent(id); } catch {}
    return cap < 0 ? null : { cap, id };
  }
  dom(t) {
    let d = new DOMParser().parseFromString(t, 'application/xhtml+xml');
    // Muchos ePub llevan XHTML con errores: se repasan como HTML corriente.
    if (d.getElementsByTagName('parsererror').length)
      d = new DOMParser().parseFromString(t.replace(/<\?xml[^>]*\?>/, '').replace(/<(?!(?:br|hr|img|image|meta|link|input|col|area|source|wbr|path|use)\b)([a-z][\w:]*)((?:\s[^<>]*?)?)\/>/gi, '<$1$2></$1>'), 'text/html');
    return d;
  }
  async url(r) {
    if (!this.urls.has(r)) {
      const b = await this.zip.bytes(r);
      this.urls.set(r, b ? URL.createObjectURL(new Blob([b], { type: MIME[r.split('.').pop().toLowerCase()] || '' })) : '');
    }
    return this.urls.get(r);
  }
  async portada() {
    const b = this.portadaR && MIME[this.portadaR.split('.').pop().toLowerCase()] && await this.zip.bytes(this.portadaR);
    return b ? new Blob([b], { type: MIME[this.portadaR.split('.').pop().toLowerCase()] }) : null;
  }
  /** Contenido limpio de un capítulo: {nodos, css, clase, ruta} */
  async capitulo(i) {
    const r = this.caps[i].ruta, d = this.dom(await this.zip.texto(r)); let css = '';
    for (const l of [...todos(d, 'link'), ...todos(d, 'style')]) {
      if (l.localName === 'style') css += l.textContent + '\n';
      else if (/stylesheet/i.test(l.getAttribute('rel') || '')) css += (await this.zip.texto(ruta(r, l.getAttribute('href') || '')) || '') + '\n';
    }
    const body = todos(d, 'body')[0] || d.documentElement;
    for (const n of ['script', 'style', 'link', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'audio', 'video', 'meta', 'base', 'foreignObject', 'animate', 'set'])
      todos(body, n).forEach(x => x.remove());
    for (const x of todos(body, '*')) {
      for (const a of [...x.attributes]) if (/^on|^style$|^srcset$|^(width|height)$/i.test(a.name) && !(x.closest('svg') && /^(width|height)$/i.test(a.name))) x.removeAttribute(a.name);
      const at = x.localName === 'img' ? 'src' : x.localName === 'image' ? (x.hasAttribute('href') ? 'href' : 'xlink:href') : null;
      if (at) { const s = x.getAttribute(at) || x.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '';
        if (!s.startsWith('data:')) x.setAttribute(x.localName === 'img' ? 'src' : 'href', await this.url(ruta(r, s))); }
    }
    return { nodos: [...body.childNodes].map(n => document.importNode(n, true)), css: filtraCss(css), clase: body.getAttribute('class') || '', ruta: r };
  }
  cerrar() { for (const u of this.urls.values()) u && URL.revokeObjectURL(u); this.urls.clear(); }
}

// Del estilo del libro solo se conserva lo que da sentido al texto (cursivas, centrados, versos);
// letra, color y márgenes los decide quien lee.
const VALE = ['font-style', 'font-weight', 'font-variant', 'text-align', 'text-transform', 'text-indent', 'vertical-align', 'margin-top', 'margin-bottom', 'font-size', 'display', 'list-style-type', 'white-space'];
function filtraCss(t) {
  let h; try { h = new CSSStyleSheet(); h.replaceSync(t.replace(/@(import|charset)[^;]*;/g, '')); } catch { return ''; }
  let s = '';
  for (const r of h.cssRules) {
    if (!r.selectorText) continue;
    const cuerpo = /(^|[\s,>])(html|body)\b/.test(r.selectorText), d = [];
    for (const p of VALE) {
      const v = r.style.getPropertyValue(p);
      if (!v || cuerpo && /size|margin|display/.test(p)) continue;
      if (p === 'font-size' && !/^[\d.]+(em|%)$|^(smaller|larger)$/.test(v)) continue;
      if (p === 'text-align' && !/center|right|end/.test(v)) continue;
      if (/margin|indent/.test(p) && !/^[\d.]+(em|%)?$/.test(v)) continue;
      if (p === 'display' && !/^(none|block|inline|inline-block)$/.test(v)) continue;
      d.push(p + ':' + v);
    }
    if (d.length) s += r.selectorText.replace(/(^|[\s,>])body(?![\w-])/g, '$1#texto').replace(/(^|[\s,>])html\s+/g, '$1') + '{' + d.join(';') + '}\n';
  }
  return s;
}
