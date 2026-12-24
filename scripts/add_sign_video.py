"""Оживающие знаки: на страницы с картинкой знака, для которого есть ролик, подключается /js/znaki-video.js.
В покое видна исходная четкая картинка, ролик (выровненный по ней) включается при наведении. Повторный запуск безопасен."""
import glob, os, re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
SIGNS = ['aries', 'taurus', 'cancer', 'gemini', 'leo', 'libra', 'virgo', 'scorpio', 'sagittarius']  # знаки, для которых есть ролик в /video/znaki/
import hashlib
_JS = os.path.join(ROOT, 'js', 'znaki-video.js')
VER = hashlib.md5(open(_JS, 'rb').read()).hexdigest()[:8]  # метка версии: после правки скрипта браузеры берут новый
TAG = '<script src="/js/znaki-video.js?v=%s" defer></script>' % VER

n = 0
for f in glob.glob(os.path.join(ROOT, '**', '*.html'), recursive=True):
    if '/tpl/' in f:
        continue
    s = open(f, encoding='utf-8').read()
    o = s
    s = re.sub(r'/img/([a-z]+)-v\.webp', r'/img/\1.webp', s)  # прежняя схема с первым кадром
    s = re.sub(r'<script src="/js/znaki-video\.js(\?v=[0-9a-f]+)?" defer></script>', TAG, s)
    if any(re.search(r'<img\b[^>]*src="/img/%s\.webp"' % sg, s) for sg in SIGNS) and TAG not in s:
        s = s.replace('</body>', TAG + '\n</body>', 1)
    if s != o:
        open(f, 'w', encoding='utf-8').write(s)
        n += 1
print('sign video:', n)
