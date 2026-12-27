// Búsqueda en el diccionario inglés-español: formas irregulares, terminaciones y expresiones.
let D = {};
export const cargar = datos => { D = datos; };
const tiene = w => Object.hasOwn(D, w);

export const CATEGORIAS = { s: 'sustantivo', v: 'verbo', adj: 'adjetivo', adv: 'adverbio', loc: 'expresión',
  np: 'nombre propio', pron: 'pronombre', prep: 'preposición', conj: 'conjunción', interj: 'interjección',
  abr: 'abreviatura', art: 'artículo', contr: 'contracción', det: 'determinante', num: 'número',
  pref: 'prefijo', suf: 'sufijo', part: 'partícula', 'sím': 'símbolo', '': '' };

// base: formas irregulares
const IRREGULARES = {};
`be:am is are was were been being|have:has had having|do:does did done|go:went gone goes|arise:arose arisen|awake:awoke awoken|bear:bore borne|beat:beaten
become:became|begin:began begun|bend:bent|bet:bet|bind:bound|bite:bit bitten|bleed:bled|blow:blew blown|break:broke broken|breed:bred|bring:brought|build:built
burn:burnt|buy:bought|catch:caught|choose:chose chosen|cling:clung|come:came|creep:crept|deal:dealt|dig:dug|draw:drew drawn|dream:dreamt|drink:drank drunk
drive:drove driven|dwell:dwelt|eat:ate eaten|fall:fell fallen|feed:fed|feel:felt|fight:fought|find:found|flee:fled|fling:flung|fly:flew flown flies|forbid:forbade forbidden
forget:forgot forgotten|forgive:forgave forgiven|freeze:froze frozen|get:got gotten|give:gave given|grind:ground|grow:grew grown|hang:hung|hear:heard|hide:hid hidden
hold:held|keep:kept|kneel:knelt|know:knew known|lay:laid|lead:led|lean:leant|leap:leapt|learn:learnt|leave:left|lend:lent|lie:lay lain lying|light:lit|lose:lost
make:made|mean:meant|meet:met|pay:paid|ride:rode ridden|ring:rang rung|rise:rose risen|run:ran|say:said|see:saw seen|seek:sought|sell:sold|send:sent|sew:sewn
shake:shook shaken|shear:shorn|shine:shone|shoot:shot|show:shown|shrink:shrank shrunk|sing:sang sung|sink:sank sunk|sit:sat|slay:slew slain|sleep:slept|slide:slid
sling:slung|slink:slunk|smell:smelt|speak:spoke spoken|speed:sped|spend:spent|spill:spilt|spin:spun|spit:spat|spoil:spoilt|spring:sprang sprung|stand:stood
steal:stole stolen|stick:stuck|sting:stung|stink:stank stunk|stride:strode stridden|strike:struck stricken|string:strung|strive:strove striven|swear:swore sworn
sweep:swept|swell:swollen|swim:swam swum|swing:swung|take:took taken|teach:taught|tear:tore torn|tell:told|think:thought|throw:threw thrown|tread:trod trodden
understand:understood|wake:woke woken|wear:wore worn|weave:wove woven|weep:wept|win:won|wind:wound|withdraw:withdrew withdrawn|wring:wrung|write:wrote written
can:could|will:would|shall:should|may:might|man:men|woman:women|child:children|person:people|foot:feet|tooth:teeth|goose:geese|mouse:mice|louse:lice|ox:oxen|die:dying dies|tie:tying ties
life:lives|wife:wives|knife:knives|wolf:wolves|half:halves|leaf:leaves|loaf:loaves|thief:thieves|shelf:shelves|self:selves|calf:calves|elf:elves
good:better best|bad:worse worst|far:farther farthest further furthest|little:less least|many:more most`
  .split(/[|\n]/).forEach(l => { const [b, f] = l.split(':'); f.split(' ').forEach(x => (IRREGULARES[x] ??= []).push(b)); });

const NO_DERIVAR = new Set('evening nothing something anything everything during ceiling morning wicked sacred naked hundred this his its bus gas yes thus us was has does as is'.split(' '));

export const normaliza = w => w.replace(/\u00ad/g, '').replace(/[’‘ʼ]/g, "'").replace(/\s+/g, ' ').trim();

// Bases posibles de una palabra por sus terminaciones regulares.
function regulares(w) {
  if (NO_DERIVAR.has(w)) return [];
  const r = [];
  const raiz = x => { if (x.length < 2) return;
    if (/([^aeiou])\1$/.test(x) && !/(ll|ss|zz|ff)$/.test(x)) r.push(x.slice(0, -1));
    r.push(x, x + 'e');
    if (/(ll|ss|zz|ff)$/.test(x)) r.push(x.slice(0, -1)); };
  if (/ies$/.test(w)) r.push(w.slice(0, -3) + 'y');
  if (/(s|x|z|ch|sh|o)es$/.test(w)) r.push(w.slice(0, -2));
  if (/[^su]s$/.test(w)) r.push(w.slice(0, -1));
  if (/ied$/.test(w)) r.push(w.slice(0, -3) + 'y');
  if (/ed$/.test(w)) raiz(w.slice(0, -2));
  if (/ing$/.test(w)) raiz(w.slice(0, -3));
  if (/in'$/.test(w)) raiz(w.slice(0, -3));
  if (/i(er|est)$/.test(w)) r.push(w.replace(/i(er|est)$/, 'y'));
  if (/er$/.test(w)) raiz(w.slice(0, -2));
  if (/est$/.test(w)) raiz(w.slice(0, -3));
  if (/ily$/.test(w)) r.push(w.slice(0, -3) + 'y');
  if (/ly$/.test(w)) r.push(w.slice(0, -2), w.slice(0, -1) + 'e');
  if (/ness$/.test(w)) r.push(w.slice(0, -4), w.slice(0, -5) + 'y');
  return r;
}
const limpia = x => x.replace(/[₀-₉]/g, '');

export function bases(w) {
  const l = w.toLowerCase(), dadas = (D[l] || []).filter(s => s[2]).map(s => limpia(s[2]));
  const irr = IRREGULARES[l] || [];
  let reg = [];
  if (!irr.length && !dadas.length) {
    const yaEs = tiene(l), verbo = yaEs && D[l].some(s => s[0] === 'v');
    // Si la palabra ya figura («running»), la base solo se añade cuando es un verbo (-ed, -ing).
    if (!yaEs || (!verbo && /(ed|ing)$/.test(l)))
      reg = regulares(l).filter(b => tiene(b) && (!yaEs || D[b].some(s => s[0] === 'v'))).slice(0, 1);
  }
  return [...new Set([...dadas, ...irr, ...reg])].filter(b => b !== l && tiene(b));
}

/** Devuelve [{lema, sentidos:[[cat, es]], nota}] con lo más útil primero. */
export function buscar(cruda) {
  const w = normaliza(cruda);
  const l = w.toLowerCase();
  const res = [], vistos = new Set();
  // «whispered» es verbo aunque «whisper» también sea sustantivo: esos sentidos van primero.
  const cat = D[l]?.find(s => s[2])?.[0] || (/(ed|ing|in')$/.test(l) || IRREGULARES[l]?.some(b => D[b]?.some(s => s[0] === 'v')) && !IRREGULARES[l].some(b => /^(man|foot|tooth|knife|half|leaf|person|shelf|calf|wolf|mouse|goose|good|bad|child|woman|little|many|far)$/.test(b)) ? 'v' : '');
  const mete = (clave, nota) => {
    if (vistos.has(clave) || !tiene(clave)) return;
    vistos.add(clave);
    const propios = D[clave].filter(s => !s[2] && !/pasado simple del verbo/.test(s[1]));
    if (cat && clave !== l) propios.sort((a, b) => (b[0] === cat) - (a[0] === cat));
    if (propios.length) res.push({ lema: clave, sentidos: propios, nota });
  };
  const probar = x => {
    const b = bases(x), deforma = (D[x] || []).filter(s => s[2]);
    const nota = deforma.map(s => s[1]).filter((s, i, a) => a.indexOf(s) === i).join('; ');
    // «gave» lleva directo a «give»; «left» enseña los dos.
    const sustantivoIng = /ing$/.test(x) && D[x]?.some(s => s[0] === 's' && !s[2]);
    const primeroBase = deforma.length && !sustantivoIng || (IRREGULARES[x] && D[x]?.[0]?.[0] !== 'v');
    if (primeroBase && !['better', 'best', 'worse', 'worst', 'more', 'most', 'less', 'least', 'people', 'further'].includes(x)) {
      b.forEach(y => mete(y, nota)); mete(x);
    } else { mete(x); b.forEach(y => mete(y, nota)); }
  };
  if (w !== l && tiene(w) && !tiene(l)) mete(w);
  probar(l);
  if (w !== l) mete(w);
  if (!res.length) mete(l[0]?.toUpperCase() + l.slice(1));
  if (!res.length && /'s?$/.test(l)) return buscar(w.replace(/'s?$/i, ''));
  if (!res.length && l.includes('-')) {
    if (tiene(l.replace(/-/g, ''))) mete(l.replace(/-/g, ''));
    else if (tiene(l.replace(/-/g, ' '))) mete(l.replace(/-/g, ' '));
    else for (const t of l.split('-')) for (const r of buscar(t)) if (!vistos.has(r.lema + '*')) { vistos.add(r.lema + '*'); res.push(r); }
  }
  return res;
}

const PARTICULAS = new Set('up down in out on off away back over through along around about by apart together after into aside forward'.split(' '));
const INTERCALADAS = new Set('it him her them me us you this that'.split(' '));

/** Expresiones del diccionario que incluyen la palabra i de la lista (p. ej. «gave it up» → give up). */
export function expresiones(pal, i) {
  const t = pal.map(p => normaliza(p).toLowerCase()), sale = [];
  const prueba = trozo => {
    const [a, ...resto] = trozo;
    for (const b of [a, ...bases(a)]) {
      const k = [b, ...resto].join(' ');
      if (tiene(k) && !sale.some(s => s.lema === k)) { const s = D[k].filter(x => !x[2]); if (s.length) sale.push({ lema: k, sentidos: s }); }
    }
  };
  for (let n = 5; n >= 2; n--)
    for (let d = Math.max(0, i - n + 1); d <= i; d++)
      if (d + n <= t.length) prueba(t.slice(d, d + n));
  for (const d of [i, i - 1, i - 2])
    if (d >= 0 && INTERCALADAS.has(t[d + 1]) && PARTICULAS.has(t[d + 2])) prueba([t[d], t[d + 2]]);
  return sale.slice(0, 3);
}
