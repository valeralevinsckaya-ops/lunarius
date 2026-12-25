/**
 * Lunarius: выгрузка Яндекс Директа в таблицу «Lunarius: расходы».
 * Лист «Директ: по дням» — день × кампания: показы, клики, расход без НДС и с НДС.
 * Лист «Директ: баланс» — остаток на общем счете при каждом обновлении.
 * Лист «Robokassa: оплаты» — каждая оплата с сайта (doPost, веб-приложение).
 * Обновление по кнопке: меню «Директ», пункт «Обновить сейчас» (решение владелицы 25.12).
 *
 * Токен хранится в свойствах скрипта (DIRECT_TOKEN), его вводит владелица
 * через меню «Директ», пункт «Ввести токен». В коде токена нет.
 */

var CLIENT_LOGIN = 'lera-levinsckaya';
var DAYS_BACK = 30;            // сколько последних дней перезаписывать при каждом обновлении
var VAT = 0.22;                // НДС в Директе
var SHEET_DAYS = 'Директ: по дням';
var SHEET_BALANCE = 'Директ: баланс';
var TZ = 'Europe/Moscow';

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Директ')
    .addItem('Обновить сейчас', 'updateAll')
    .addItem('Ввести токен', 'askToken')
    .addToUi();
}

function askToken() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Токен API Директа', 'Вставьте OAuth-токен (он хранится в свойствах скрипта, в таблице его не видно):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var t = r.getResponseText().trim();
  if (!t) return;
  PropertiesService.getScriptProperties().setProperty('DIRECT_TOKEN', t);
  ui.alert('Токен сохранен. Нажмите «Директ», пункт «Обновить сейчас».');
}

function token_() {
  var t = PropertiesService.getScriptProperties().getProperty('DIRECT_TOKEN');
  if (!t) throw new Error('Нет токена: меню «Директ», пункт «Ввести токен»');
  return t;
}

function setupHourly() {
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (tr.getHandlerFunction() === 'updateAll') ScriptApp.deleteTrigger(tr);
  });
  ScriptApp.newTrigger('updateAll').timeBased().everyHours(1).create();
  try { SpreadsheetApp.getUi().alert('Готово: данные Директа будут обновляться каждый час.'); } catch (e) {}
}

function updateAll() {
  updateDays();
  updateBalance();
}

/* ---------- статистика по дням ---------- */

function fetchReport_() {
  var to = new Date();
  var from = new Date(to.getTime() - (DAYS_BACK - 1) * 86400000);
  var fmt = function (d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); };
  var body = {
    params: {
      SelectionCriteria: { DateFrom: fmt(from), DateTo: fmt(to) },
      FieldNames: ['Date', 'CampaignId', 'CampaignName', 'Impressions', 'Clicks', 'Cost'],
      ReportName: 'Lunarius ' + fmt(from) + ' ' + fmt(to) + ' ' + new Date().getTime(),
      ReportType: 'CAMPAIGN_PERFORMANCE_REPORT',
      DateRangeType: 'CUSTOM_DATE',
      Format: 'TSV',
      IncludeVAT: 'NO',
      IncludeDiscount: 'NO'
    }
  };
  var opts = {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    headers: {
      'Authorization': 'Bearer ' + token_(),
      'Client-Login': CLIENT_LOGIN,
      'Accept-Language': 'ru',
      'processingMode': 'auto',
      'returnMoneyInMicros': 'false',
      'skipReportHeader': 'true',
      'skipReportSummary': 'true'
    },
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  };
  // отчет может готовиться в офлайне: ответ 201/202, повторяем запрос
  for (var i = 0; i < 12; i++) {
    var res = UrlFetchApp.fetch('https://api.direct.yandex.com/json/v5/reports', opts);
    var code = res.getResponseCode();
    if (code === 200) return res.getContentText();
    if (code === 201 || code === 202) {
      var wait = Number(res.getHeaders()['retryIn'] || res.getHeaders()['RetryIn'] || 5);
      Utilities.sleep(Math.min(Math.max(wait, 2), 20) * 1000);
      continue;
    }
    throw new Error('Директ ответил ' + code + ': ' + res.getContentText().slice(0, 300));
  }
  throw new Error('Отчет Директа не успел подготовиться');
}

function updateDays() {
  var tsv = fetchReport_();
  var lines = tsv.split('\n').filter(function (l) { return l.trim(); });
  var head = lines.shift().split('\t');
  var idx = function (n) { return head.indexOf(n); };
  var fresh = {};
  var minDate = null;
  lines.forEach(function (l) {
    var c = l.split('\t');
    var date = c[idx('Date')];
    var cost = Number(c[idx('Cost')]) || 0;
    var key = date + '|' + c[idx('CampaignId')];
    fresh[key] = [date, Number(c[idx('CampaignId')]), c[idx('CampaignName')],
      Number(c[idx('Impressions')]) || 0, Number(c[idx('Clicks')]) || 0,
      round2_(cost), round2_(cost * (1 + VAT))];
    if (!minDate || date < minDate) minDate = date;
  });

  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(SHEET_DAYS) || ss.insertSheet(SHEET_DAYS);
  var HEAD = ['Дата', '№ кампании', 'Кампания', 'Показы', 'Клики', 'Расход без НДС, ₽', 'Расход с НДС, ₽'];
  // старые строки вне окна выгрузки сохраняем (история)
  var keep = [];
  if (sh.getLastRow() > 1) {
    var old = sh.getRange(2, 1, sh.getLastRow() - 1, HEAD.length).getValues();
    var from = new Date(Date.now() - (DAYS_BACK - 1) * 86400000);
    var fromStr = Utilities.formatDate(from, TZ, 'yyyy-MM-dd');
    old.forEach(function (r) {
      var d = r[0] instanceof Date ? Utilities.formatDate(r[0], TZ, 'yyyy-MM-dd') : String(r[0]);
      if (d && d < fromStr) keep.push([d].concat(r.slice(1)));
    });
  }
  var rows = keep.concat(Object.keys(fresh).map(function (k) { return fresh[k]; }));
  rows.sort(function (a, b) { return a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : String(a[2]).localeCompare(String(b[2])); });

  sh.clearContents();
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
  if (rows.length) {
    var vals = rows.map(function (r) {
      var p = String(r[0]).split('-');
      return [new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]))].concat(r.slice(1));
    });
    sh.getRange(2, 1, vals.length, HEAD.length).setValues(vals);
    sh.getRange(2, 1, vals.length, 1).setNumberFormat('dd.MM.yyyy');
    sh.getRange(2, 4, vals.length, 2).setNumberFormat('# ##0');
    sh.getRange(2, 6, vals.length, 2).setNumberFormat('# ##0.00 ₽');
  }
  sh.setFrozenRows(1);
  var stamp = 'Обновлено ' + Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy HH:mm') + ' по Москве. Данные из API Директа, расход с НДС = без НДС × 1,22.';
  sh.getRange(1, HEAD.length + 2).setValue(stamp).setFontStyle('italic');
}

/* ---------- баланс общего счета ---------- */

function updateBalance() {
  var body = {
    method: 'AccountManagement',
    token: token_(),
    locale: 'ru',
    param: { Action: 'Get', SelectionCriteria: { Logins: [CLIENT_LOGIN] } }
  };
  var res = UrlFetchApp.fetch('https://api.direct.yandex.ru/live/v4/json/', {
    method: 'post', contentType: 'application/json; charset=utf-8',
    payload: JSON.stringify(body), muteHttpExceptions: true
  });
  var j = JSON.parse(res.getContentText());
  if (j.error_code) throw new Error('Баланс: ' + j.error_str + ' ' + (j.error_detail || ''));
  var acc = (j.data && j.data.Accounts && j.data.Accounts[0]) || {};
  var amount = Number(acc.Amount) || 0;

  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(SHEET_BALANCE) || ss.insertSheet(SHEET_BALANCE);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, 3).setValues([['Время (Москва)', 'Остаток на счете, ₽', 'Валюта']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  sh.insertRowAfter(1);
  sh.getRange(2, 1, 1, 3).setValues([[new Date(), amount, acc.Currency || 'RUB']]);
  sh.getRange(2, 1).setNumberFormat('dd.MM.yyyy HH:mm');
  sh.getRange(2, 2).setNumberFormat('# ##0.00 ₽');
  // храним последние 30 дней почасовых записей
  if (sh.getLastRow() > 722) sh.deleteRows(723, sh.getLastRow() - 722);
}

function round2_(x) { return Math.round(x * 100) / 100; }

/* ---------- оплаты Robokassa (веб-приложение: сервер lunarius.ru шлет сюда каждую оплату) ---------- */

var HOOK_KEY = 'VfzmTBEXWrcNGctm3UPlLt9Zq7PAPXw0';
var SHEET_PAY = 'Robokassa: оплаты';
var PAY_HEAD = ['Дата и время (Москва)', 'Операция', '№ заказа', 'Продукт', 'Сумма оплаты, ₽', 'Комиссия Robokassa, ₽', 'Движение по балансу, ₽', 'Способ оплаты', 'Тест'];

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var b = JSON.parse(e.postData.contents || '{}');
    if (b.key !== HOOK_KEY) return ContentService.createTextOutput('forbidden');
    addPayment_(b);
    return ContentService.createTextOutput('ok');
  } finally { lock.releaseLock(); }
}

function paySheet_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(SHEET_PAY);
  if (!sh) {
    sh = ss.insertSheet(SHEET_PAY);
    sh.getRange(1, 1, 1, PAY_HEAD.length).setValues([PAY_HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function addPayment_(b) {
  var sh = paySheet_();
  var inv = String(b.inv || '');
  if (!inv) return;
  if (sh.getLastRow() > 1) {
    var ids = sh.getRange(2, 3, sh.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); });
    if (ids.indexOf(inv) >= 0) return; // повтор уведомления
  }
  var sum = Number(b.sum) || 0;
  var fee = (b.fee === null || b.fee === undefined || b.fee === '') ? '' : Number(b.fee);
  var net = fee === '' ? '' : Math.round((sum - fee) * 100) / 100;
  sh.getRange(2, 1, 1, PAY_HEAD.length).insertCells(SpreadsheetApp.Dimension.ROWS); // сдвигаем только таблицу, блок «Итого» справа не двигается
  sh.getRange(2, 1, 1, PAY_HEAD.length).setValues([[b.at ? new Date(b.at) : new Date(), 'Оплата', "'" + inv, b.product || '', sum, fee, net, b.method || '', b.test ? 'да' : '']]);
  sh.getRange(2, 1).setNumberFormat('dd.MM.yyyy HH:mm');
  sh.getRange(2, 5, 1, 3).setNumberFormat('# ##0.00 ₽');
}
