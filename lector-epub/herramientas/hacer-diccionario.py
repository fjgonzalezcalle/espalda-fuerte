#!/usr/bin/env python3
"""Genera web/dict.json a partir del paquete npm @langle/en-es (CC BY-SA 4.0).

Uso:  npm pack @langle/en-es && tar xzf langle-en-es-*.tgz
      python3 hacer-diccionario.py package ../web/dict.json
Formato de salida: {"palabra": [[categoría, español, forma base?], ...]}
"""
import glob, json, re, sys

origen, destino = sys.argv[1:3]
POS = {"noun": "s", "verb": "v", "adjective": "adj", "adverb": "adv", "phrase": "loc",
       "proper noun": "np", "pronoun": "pron", "preposition": "prep", "conjunction": "conj",
       "interjection": "interj", "abbreviation": "abr", "article": "art", "contraction": "contr",
       "determiner": "det", "numeral": "num", "number": "num", "prefix": "pref", "suffix": "suf",
       "particle": "part", "symbol": "sím"}
sale = {}

def mete(palabra, sentidos):
    fila = []
    for s in sentidos:
        x = [POS.get(s[0], ""), re.sub(r"\bde el\b", "del", s[1])]
        if len(s) > 3 and s[3]:
            x.append(s[3])
        if x not in fila:
            fila.append(x)
    sale[palabra] = fila

for f in sorted(glob.glob(f"{origen}/dict-*.json")):
    for w, v in json.load(open(f, encoding="utf-8")).items():
        mete(w, v[0])
# De los nombres con mayúscula solo los corrientes (Monday, English...), no siglas ni marcas.
for f in sorted(glob.glob(f"{origen}/capital*.json")):
    for w, v in json.load(open(f, encoding="utf-8")).items():
        if v[1] < 2 and re.match(r"^([A-Z][a-z']+\.?( [A-Za-z]+)?|I('\w+)?)$", w):
            mete(w, v[0])
# Entradas del origen que hay que corregir.
sale["'re"] = [["v", "contracción de «are»", "be"]]

for forma, base in (("came", "cum"), ("does", "doe")):  # bases raras que despistan
    sale[forma] = [x for x in sale[forma] if len(x) < 3 or x[2] != base]

with open(destino, "w", encoding="utf-8") as g:
    g.write("{\n" + ",\n".join(json.dumps(w, ensure_ascii=False) + ":" +
            json.dumps(sale[w], ensure_ascii=False, separators=(",", ":")) for w in sorted(sale)) + "\n}\n")
print(len(sale), "entradas")
