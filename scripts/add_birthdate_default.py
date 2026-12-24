# Поле «Дата рождения»: при первом нажатии на пустое поле подставляем дату 18 лет назад,
# чтобы календарь открывался не на текущем годе. Поле «С какой даты подбирать» (id="from")
# и поля без слова «рожд» в подписи не трогаем.
# Скрипт вставляется перед </body> во все страницы с type="date". Повторный запуск безопасен
# (маркеры <!--bd-->). Вызывается из add_meta.py.
import os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public')
# iPhone (Safari) рисует поля даты и времени со своей минимальной шириной, и они вылезают за карточку формы
CSS = ("<style>input[type=date],input[type=time]{-webkit-appearance:none;appearance:none;min-width:0;max-width:100%;"
       "box-sizing:border-box;display:block}input[type=date]::-webkit-date-and-time-value,input[type=time]::-webkit-date-and-time-value"
       "{text-align:left;min-height:1.2em}.two>div{min-width:0}</style>")
JS = ("<!--bd-->" + CSS + "<script>(function(){function v(){var t=new Date();t.setFullYear(t.getFullYear()-18);"
      "return t.getFullYear()+'-'+('0'+(t.getMonth()+1)).slice(-2)+'-'+('0'+t.getDate()).slice(-2)}"
      "function f(e){var el=e.target;if(!el||el.type!=='date'||el.value||el.id==='from'||el.getAttribute('data-bd')==='0')return;"
      "var l=el.labels&&el.labels[0];if(l&&!/рожд/i.test(l.textContent))return;el.value=v()}"
      "document.addEventListener('pointerdown',f,true);document.addEventListener('focusin',f,true)})()</script><!--/bd-->")

n = 0
for d, _, files in os.walk(PUB):
    for fn in files:
        if not fn.endswith('.html'):
            continue
        p = os.path.join(d, fn)
        s = open(p, encoding='utf-8').read()
        if 'type="date"' not in s:
            continue
        s2 = re.sub(r'<!--bd-->.*?<!--/bd-->', '', s, flags=re.S)
        s2 = s2.replace('</body>', JS + '</body>', 1) if '</body>' in s2 else s2 + JS
        if s2 != s:
            open(p, 'w', encoding='utf-8').write(s2)
            n += 1
print('birthdate default:', n, 'pages')
