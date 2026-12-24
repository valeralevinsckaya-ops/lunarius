"""Оживающие знаки: в карточках картинка знака заменяется первым кадром ролика (/img/<знак>-v.webp),
на страницу подключается /js/znaki-video.js. Маленькие аватарки 48px не трогаем. Повторный запуск безопасен."""
import glob, os, re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
SIGNS = ['aries']  # знаки, для которых есть ролик в /video/znaki/
TAG = '<script src="/js/znaki-video.js" defer></script>'

n = 0
for f in glob.glob(os.path.join(ROOT, '**', '*.html'), recursive=True):
    if '/tpl/' in f:
        continue
    s = open(f, encoding='utf-8').read()
    o = s
    for sg in SIGNS:
        def rep(m):
            tag = m.group(0)
            if 'width: 48px' in tag or 'width:48px' in tag:
                return tag
            return tag.replace(f'/img/{sg}.webp', f'/img/{sg}-v.webp')
        s = re.sub(r'<img\b[^>]*src="/img/%s\.webp"[^>]*>' % sg, rep, s)
    if '-v.webp"' in s and TAG not in s:
        s = s.replace('</body>', TAG + '\n</body>', 1)
    if s != o:
        open(f, 'w', encoding='utf-8').write(s)
        n += 1
print('sign video:', n)
