"""Оживающие знаки: на страницы с картинкой знака, для которого есть ролик, подключается /js/znaki-video.js.
В покое видна исходная четкая картинка, ролик (выровненный по ней) включается при наведении. Повторный запуск безопасен."""
import glob, os, re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
SIGNS = ['aries', 'taurus']  # знаки, для которых есть ролик в /video/znaki/
TAG = '<script src="/js/znaki-video.js" defer></script>'

n = 0
for f in glob.glob(os.path.join(ROOT, '**', '*.html'), recursive=True):
    if '/tpl/' in f:
        continue
    s = open(f, encoding='utf-8').read()
    o = s
    s = re.sub(r'/img/([a-z]+)-v\.webp', r'/img/\1.webp', s)  # прежняя схема с первым кадром
    if any(re.search(r'<img\b[^>]*src="/img/%s\.webp"' % sg, s) for sg in SIGNS) and TAG not in s:
        s = s.replace('</body>', TAG + '\n</body>', 1)
    if s != o:
        open(f, 'w', encoding='utf-8').write(s)
        n += 1
print('sign video:', n)
