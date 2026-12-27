#!/usr/bin/env python3
"""Crea web/muestra.epub, un cuento original para probar la aplicación."""
import os, zipfile
CAPS = [("The lighthouse", """<span class="cap">T</span>he old lighthouse stood at the edge of the cliff, and nobody in the village had climbed its stairs for thirty years.|
Nora had always been curious. Every evening she gazed at the dark tower and wondered who had lived there. “Stay away from it,” her grandmother warned. “The steps are worn, and the wind is stubborn up there.”|
One afternoon in October, however, she saw a light. It was only a glimpse, a pale flash behind the broken glass, but it was enough. She put on her coat, took a torch from the kitchen and ran out into the rain.|
The door was heavier than she had thought. She pushed it, and it gave way with a long, eerie groan."""),
("The keeper", """Inside, everything smelt of salt and dust. Nora went up slowly, counting the steps under her breath. At ninety-nine she stopped, because somebody was whistling.|
An old man sat by the window, mending a clock. He did not look frightened, or even surprised.|
“You’re late,” he said, and shrugged. “I was about to give up on you.”|
“On <i>me</i>?” Nora whispered. “But I don’t know you!”|
“No,” he said. “But I knew your grandmother. She used to bring me bread, and she never came across a door she couldn’t open.”"""),
("The light", """He told her about the winter of the great storm, when eleven boats were lost and one came back. He had kept the lamp burning for three nights, and he hadn’t slept at all.|
“People forget,” he said. “I don’t blame them. But a light should not go out only because nobody is looking at it.”|
Nora thought about that for a while. Then she rolled up her sleeves. “Show me how it works,” she said.|
That night her grandmother sat down by the window, reluctant to go to bed. Far away, above the black sea, the lamp turned once, and then again. She smiled, and her eyes filled with tears.""")]
PAG = '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en"><head><title>{0}</title><link rel="stylesheet" href="e.css"/></head><body>{1}</body></html>'
CUB = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600"><rect width="400" height="600" fill="#17324d"/><path fill="#f2c94c" opacity=".55" d="M212 190L400 110v150zM188 190L0 130v110z"/><path fill="#0d2136" d="M0 470c90-40 160-50 240-40s110 30 160 20v150H0z"/><path fill="#f4efe6" d="M172 215h56l16 225h-88z"/><path fill="#b8324a" d="M168 270h64l4 50h-72zM161 370h78l4 50h-86z"/><path fill="#f2c94c" d="M178 170h44v45h-44z"/><path fill="#b8324a" d="M170 170l30-34 30 34z"/><path fill="#0d2136" d="M164 211h72v8h-72z"/><g fill="#f4efe6" font-family="Georgia,serif" text-anchor="middle"><text x="200" y="70" font-size="35">The Lighthouse</text><text x="200" y="560" font-size="21">A short story</text></g></svg>'''
destino = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../web/muestra.epub")
with zipfile.ZipFile(destino, "w", zipfile.ZIP_DEFLATED) as z:
    def pon(n, t, m=zipfile.ZIP_DEFLATED):
        i = zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)); i.compress_type = m; z.writestr(i, t)
    pon("mimetype", "application/epub+zip", zipfile.ZIP_STORED)
    pon("META-INF/container.xml", '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="O/l.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    pon("O/e.css", "h1{text-align:center}.cap{font-size:2em;font-weight:bold}")
    pon("O/cubierta.svg", CUB)
    pon("O/c0.xhtml", PAG.format("Cover", '<p><img src="cubierta.svg" alt="The Lighthouse"/></p>'))
    for i, (t, x) in enumerate(CAPS, 1):
        pon(f"O/c{i}.xhtml", PAG.format(t, f'<h1 id="t">{t}</h1>' + "".join(f"<p>{p.strip()}</p>" for p in x.split("|"))))
    pon("O/nav.xhtml", PAG.format("Contents", '<nav epub:type="toc"><ol>' + "".join(f'<li><a href="c{i}.xhtml#t">{t}</a></li>' for i, (t, _) in enumerate(CAPS, 1)) + "</ol></nav>"))
    n = range(len(CAPS) + 1)
    pon("O/l.opf", '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">muestra-faro</dc:identifier><dc:title>The Lighthouse</dc:title><dc:creator>Cuento de muestra</dc:creator><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="cub" href="cubierta.svg" media-type="image/svg+xml" properties="cover-image"/><item id="css" href="e.css" media-type="text/css"/>' +
        "".join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in n) + "</manifest><spine>" + "".join(f'<itemref idref="c{i}"/>' for i in n) + "</spine></package>")
