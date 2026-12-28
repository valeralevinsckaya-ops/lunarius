# -*- coding: utf-8 -*-
"""Переносит блоки V2 (декады, таблица восхода, свой текст об управителе, FAQ) в живые страницы Асцендента точечно.
build_ascendant.py собирает страницу иначе, чем она лежит в public (меню, карточки продуктов, meta ставят другие скрипты),
поэтому: 1) собрать сайт в копии: cp -r . /tmp/lcopy; cd /tmp/lcopy; python3 scripts/build_ascendant.py; python3 scripts/add_meta.py
2) из корня репозитория: python3 scripts/apply_ascendant_v2.py /tmp/lcopy rak deva vesy"""
import re, json, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BAD = ['очень', 'самый', 'особенно', 'именно', 'одна из', 'настоящий', 'идеальный', 'сейчас', 'обычно', 'ё', '—', '→']
def cut(t, a, b):
    i = t.index(a); return i, t.index(b, i)
src = sys.argv[1]
for s in sys.argv[2:]:
    f = os.path.join(ROOT, 'public', 'ascendant', s + '.html')
    out = open(f, encoding='utf-8').read(); new = open(os.path.join(src, 'public', 'ascendant', s + '.html'), encoding='utf-8').read()
    if '<h2 id="dekady">' in out:
        i, j = cut(out, '<h2 id="dekady">', '<h2 id="zhenshchina">'); out = out[:i] + out[j:]
    for a, b in [('<nav class="toc glass"', '</nav>'), ('<h2 id="solnce">', '<h2 id="rebenok">'), ('<h2 id="vozrast">', '<div class="cta">')]:
        i, j = cut(out, a, b); k, l = cut(new, a, b)
        assert '<!--' not in out[i:j], (s, a)
        out = out[:i] + new[k:l] + out[j:]
    k, l = cut(new, '<h2 id="dekady">', '<h2 id="zhenshchina">'); i = out.index('<h2 id="zhenshchina">')
    out = out[:i] + new[k:l] + out[i:]
    pat = r'<script type="application/ld\+json">(?:(?!</script>).)*?"FAQPage"(?:(?!</script>).)*?</script>'
    mo, mn = re.findall(pat, out, re.S), re.findall(pat, new, re.S); assert len(mo) == 1 and len(mn) == 1, s
    out = out.replace(mo[0], mn[0])
    for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', out, re.S): json.loads(x)
    assert out.count('<h1') == 1
    low = re.sub(r'<[^>]+>', ' ', re.sub(r'<(script|style)[^>]*>.*?</\1>', ' ', out, flags=re.S)).lower()
    bad = [w for w in BAD if w in low]; assert not bad, (s, bad)
    open(f, 'w', encoding='utf-8').write(out); print(s, 'ok', len(out))
