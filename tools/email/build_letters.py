import json,sys
BASE=sys.argv[1]
OUT=sys.argv[2]
G="background:#6E56CF;background-image:linear-gradient(135deg,#6E56CF,#9A6BF0 60%,#F2768A)"
N="background:#2A2340;background-image:linear-gradient(160deg,#2A2340,#4A3A8C 70%,#6E56CF)"
H=f"background-color:#2A2340;background-image:url({BASE}email-header-v1.jpg);background-position:center top;background-size:600px auto;background-repeat:no-repeat"
FT=f"background-color:#2A2340;background-image:url({BASE}email-footer-v1.jpg);background-position:center center;background-size:600px auto;background-repeat:no-repeat"
V="background:#6A35E8;background-image:linear-gradient(135deg,#5B2EE6 0%,#A03CF0 52%,#FF5E8A 100%)"
S="background:#F3ECFF;background-image:linear-gradient(135deg,#F3ECFF,#FDEEF1)"
F="font-family:Arial,Helvetica,sans-serif"
T='cellpadding="0" cellspacing="0" border="0"'
def btn(href,label,light=False):
    bg="background:#ffffff" if light else G; col="#5B44BD" if light else "#ffffff"
    return f'<table {T} align="center"><tr><td align="center" style="{bg};border-radius:999px"><a href="{href}" style="display:inline-block;padding:16px 36px;{F};font-size:16px;font-weight:bold;color:{col};text-decoration:none">{label}</a></td></tr></table>'
def tag(t,bg,col): return f'<table {T} align="center" style="margin:0 auto 16px"><tr><td style="background:{bg};border-radius:999px;padding:6px 16px;{F};font-size:12px;font-weight:bold;letter-spacing:1px;color:{col}">{t}</td></tr></table>'
def shell(tagtext,title,sub,body,foot):
    return (f'<table width="100%" {T} style="background:#FBF8F3"><tr><td align="center" style="padding:24px 12px">'
    f'<table width="600" {T} style="width:100%;max-width:600px;background:#ffffff;border-radius:24px;overflow:hidden">'
    f'<tr><td align="center" style="{H};padding:44px 26px 30px"><p style="margin:0 0 8px;{F};font-size:22px;line-height:1;color:#F2768A">&#9790;</p><p style="margin:0 0 46px;{F};font-size:15px;font-weight:bold;letter-spacing:6px;color:#ffffff">LUNARIUS</p><table width="100%" {T}><tr><td align="center" style="{V};border:1px solid #C3A8FF;border-radius:22px;padding:34px 24px 34px">'
    + tag(tagtext,'#ffffff','#5B44BD') +
    f'<p style="margin:0 0 18px;{F};font-size:33px;line-height:1.15;font-weight:bold;color:#ffffff">{title}</p>'
    f'<table {T} align="center"><tr><td style="background:#3A1CA6;border-radius:999px;padding:9px 20px;{F};font-size:15px;line-height:1.3;font-weight:bold;color:#ffffff">{sub}</td></tr></table></td></tr></table></td></tr>'
    f'<tr><td style="padding:30px 32px 8px;{F};font-size:16px;line-height:1.6;color:#2A2340">{body}</td></tr>'
    f'<tr><td align="center" style="{FT};padding:38px 32px 40px;{F};font-size:12px;line-height:1.6;color:#CFC6EE"><p style="margin:0 0 6px;font-size:13px;font-weight:bold;letter-spacing:4px;color:#ffffff">LUNARIUS</p><p style="margin:0">{foot}</p></td></tr>'
    f'</table></td></tr></table>')
P='<p style="margin:0 0 16px">'
def card(label,title,text): return (f'<table width="100%" {T} style="margin:0 0 22px"><tr><td width="6" style="{G};border-radius:16px 0 0 16px;font-size:0;line-height:0">&nbsp;</td>'
  f'<td style="{S};border-radius:0 16px 16px 0;padding:20px 22px;{F};font-size:15px;line-height:1.55;color:#2A2340"><p style="margin:0 0 6px;font-size:11px;font-weight:bold;letter-spacing:2px;color:#F2768A">{label}</p><p style="margin:0 0 8px;font-size:19px;line-height:1.3;font-weight:bold;color:#5B44BD">{title}</p><p style="margin:0">{text}</p></td></tr></table>')
def chips(a,b):
    c=lambda big,small: f'<td width="48%" align="center" style="background:#FBF8F3;border:1px solid #EEE8F7;border-radius:14px;padding:14px 10px;{F}"><p style="margin:0;font-size:17px;font-weight:bold;color:#5B44BD">{big}</p><p style="margin:2px 0 0;font-size:12px;color:#6B6380">{small}</p></td>'
    return f'<table width="100%" {T} style="margin:22px 0 24px"><tr>{c(*a)}<td width="4%" style="font-size:0;line-height:0">&nbsp;</td>{c(*b)}</tr></table>'
site='<a href="https://lunarius.ru" style="color:#ffffff">lunarius.ru</a>'
m1=shell('ЗАКАЗ НЕ ОПЛАЧЕН','Ваш заказ ждет оплаты','{{lun_product}}',
 P+'Привет! Это Lunarius.</p>'+P+'Час назад вы заполнили форму на сайте, но оплата не прошла. Напоминаем, что входит в заказ.</p>'
 +card('В ВАШЕМ ЗАКАЗЕ','{{lun_product}}','{{lun_points}}')
 +btn('{{lun_url}}','Вернуться к заказу')
 +chips(('2 минуты','и PDF на вашей почте'),('Robokassa','принимает платеж'))
 +P+'Если оплата сорвалась из-за ошибки или остались вопросы, ответьте на это письмо. Мы прочитаем и поможем.</p>',
 'Это разовое напоминание о заказе. Других писем о нем не будет.<br>'+site)
ask=(P+'Привет! Это Lunarius.</p>'+P+'Вчера вы получили {{lun_acc}}. Успели прочитать?</p>'
 +card('ДВА ВОПРОСА','Расскажите в двух строчках','Что совпало, а чего не хватило? Мы читаем каждый ответ и по ним дорабатываем отчеты.')
 +btn('mailto:info@lunarius.ru?subject=%D0%9E%D1%82%D0%B7%D1%8B%D0%B2','Написать отзыв')
 +'<p style="margin:14px 0 26px;text-align:center;font-size:13px;color:#6B6380">Или ответьте на это письмо.</p>')
up=(f'<table width="100%" {T} style="margin:4px 0 24px"><tr><td align="center" style="{N};border-radius:20px;padding:28px 24px 30px;{F};font-size:15px;line-height:1.6;color:#ffffff">'
 +tag('ЧТО ДАЛЬШЕ','#F2768A','#ffffff')+'<p style="margin:0 0 20px;color:#ffffff">{{lun_up_text}}</p>'+btn('{{lun_up_url}}','{{lun_up_btn}}',True)+'</td></tr></table>')
h2=shell('ВАШ ОТЗЫВ','Как вам {{lun_nom}}?','Нам важно ваше мнение',ask+'@@UP@@','Вы получили это письмо, потому что заказали отчет на '+site)
m2=h2.replace('@@UP@@',''); m3=h2.replace('@@UP@@',up)
open(OUT+'1.txt','w').write(json.dumps(m1,ensure_ascii=False)); open(OUT+'2.txt','w').write(json.dumps(h2,ensure_ascii=False)); open(OUT+'up.txt','w').write(json.dumps(up,ensure_ascii=False))
print(len(m1),len(m2),len(m3))
ex={'lun_product':'Прогноз на 2027 год, 490 ₽','lun_points':'Календарь года на одном листе с удачными и напряженными днями, лучшие месяцы для любви, работы, денег и отпуска, гороскоп на январь в подарок.','lun_url':'#','lun_nom':'прогноз на 2027 год','lun_acc':'прогноз на 2027 год','lun_up_text':'Прогноз показывает, что ждет в 2027 году. Расшифровка натальной карты объясняет, почему: характер, сильные стороны, стиль в любви и в деньгах. Около 12 страниц, данные рождения те же.','lun_up_btn':'Получить расшифровку за 790 ₽','lun_up_url':'#'}
for n,m in (('m1',m1),('m3',m3)):
    for k,v in ex.items(): m=m.replace('{{'+k+'}}',v)
    open(OUT+'pv_'+n+'.html','w').write('<meta charset=utf-8><body style="margin:0">'+m)
