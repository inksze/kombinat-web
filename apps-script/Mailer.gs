/**
 * Sends the playtest invitation to everybody on the sheet "Zgłoszenia" whose
 * "Demo wysłane" still says "nie", then switches it to "tak" and notes the date.
 * Lives in the same Apps Script project as Code.gs. See ../README.md.
 *
 * In the spreadsheet: menu Kombinat → "Wyślij próbny mail do mnie" first, then
 * "Wyślij demo do nowych".
 */

// What the mail links to. Change these here, nowhere else.
const WINDOWS_URL = 'https://github.com/inksze/kombinat-playtest/releases/tag/windows-test';
const MAC_URL = 'https://github.com/inksze/kombinat-playtest/releases/tag/macos-test';
const SURVEY_URL = 'https://survey.survicate.com/778728a50876dca2/?p=anonymous';

const MAIL_SUBJECT = 'Kombinat: Twoje zaproszenie do playtestów';
const MAIL_FROM_NAME = 'Tomasz / Inksze';
const MAIL_REPLY_TO = 'tomasz@inksze.pl';
const MAIL_HEADER_IMAGE = 'https://inksze.github.io/kombinat-web/email-header.png';
// Gmail lets a personal account send about 100 mails a day; one run stays well under it.
const MAX_PER_RUN = 80;

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Kombinat')
    .addItem('Wyślij próbny mail do mnie', 'sendTestToMe')
    .addItem('Wyślij demo do nowych', 'sendDemoToNew')
    .addToUi();
}

/** One mail to the account that runs the script; the sheet is not touched. */
function sendTestToMe() {
  const me = Session.getActiveUser().getEmail();
  send(me);
  SpreadsheetApp.getUi().alert('Próbny mail wysłany na ' + me + '.');
}

/** Asks first, then mails every row still marked "nie" and marks it "tak". */
function sendDemoToNew() {
  const ui = SpreadsheetApp.getUi();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) {
    ui.alert('Nie ma jeszcze żadnych zgłoszeń.');
    return;
  }
  if (sheet.getRange(1, 4).getValue() === '') {
    sheet.getRange(1, 4).setValue('Data wysyłki');
    sheet.getRange('D2:D').setNumberFormat('yyyy-mm-dd hh:mm');
  }
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();
  const waiting = [];
  rows.forEach(function (row, index) {
    const email = String(row[1]).trim();
    if (email && String(row[2]).trim().toLowerCase() !== SENT_YES) {
      waiting.push({ line: index + 2, email: email });
    }
  });
  if (waiting.length === 0) {
    ui.alert('Wszyscy z listy dostali już demo.');
    return;
  }
  const batch = waiting.slice(0, Math.min(MAX_PER_RUN, MailApp.getRemainingDailyQuota()));
  if (batch.length === 0) {
    ui.alert('Dzienny limit wysyłki Gmaila jest wyczerpany. Spróbuj jutro.');
    return;
  }
  const answer = ui.alert('Wysyłka demo',
    'Wysłać zaproszenie do ' + batch.length + ' z ' + waiting.length + ' oczekujących?', ui.ButtonSet.YES_NO);
  if (answer !== ui.Button.YES) {
    return;
  }
  let sent = 0;
  const failed = [];
  batch.forEach(function (entry) {
    try {
      send(entry.email);
      // Marked at once, row by row: a run that stops half way never mails anyone twice.
      sheet.getRange(entry.line, 3).setValue(SENT_YES);
      sheet.getRange(entry.line, 4).setValue(new Date());
      SpreadsheetApp.flush();
      sent++;
    } catch (error) {
      failed.push(entry.email + ' (' + error + ')');
    }
  });
  ui.alert('Wysłano: ' + sent + '.' + (failed.length ? '\nNie udało się: ' + failed.join(', ') : '')
    + (waiting.length > batch.length ? '\nPozostało: ' + (waiting.length - batch.length) + '.' : ''));
}

function send(email) {
  MailApp.sendEmail({
    to: email,
    subject: MAIL_SUBJECT,
    body: mailText(),
    htmlBody: mailHtml(),
    name: MAIL_FROM_NAME,
    replyTo: MAIL_REPLY_TO
  });
}

/** The same words without any markup, for mail programs that show plain text. */
function mailText() {
  return [
    'Cześć!',
    '',
    'Dzięki, że chcesz zagrać w Kombinat. To wczesna wersja testowa i każda uwaga naprawdę się przyda.',
    '',
    'POBIERZ GRĘ',
    'Windows: ' + WINDOWS_URL,
    'macOS: ' + MAC_URL,
    '',
    'Windows: rozpakuj plik zip i uruchom Kombinat.exe.',
    'macOS: rozpakuj plik zip i uruchom Kombinat.app. System zatrzyma ją przy pierwszym uruchomieniu:'
      + ' wybierz „Gotowe”, a potem w Ustawieniach systemowych → Prywatność i ochrona kliknij „Otwórz mimo to”.',
    '',
    'NA CO ZWRÓCIĆ UWAGĘ',
    'Najbardziej zależy mi na tym, jak się w to gra: jak prowadzi się auta i jak wyglądają zderzenia,'
      + ' czy sterowanie jest wygodne pieszo i za kierownicą, jak działa strzelanie i czy po prostu dobrze się bawisz.',
    'Nie oceniaj, proszę, grafiki, oświetlenia ani budowy miasta. To wszystko jest tymczasowe.',
    'Esc albo Start otwiera menu pauzy. W ustawieniach są wartości deweloperskie (gęstość ruchu, prędkości,'
      + ' modele aut): zmieniaj je śmiało.',
    '',
    'PO GRZE',
    'Pół godziny grania wystarczy. Potem wypełnij krótką ankietę: ' + SURVEY_URL,
    'Otworzysz ją też z menu pauzy, pozycja Feedback.',
    '',
    'Dzięki!',
    'Tomasz / Inksze',
    '',
    'Dostajesz tę wiadomość, bo zapisałeś(-aś) się na playtesty gry Kombinat.'
      + ' Jeśli chcesz, żebym usunął Twój adres, po prostu odpisz.'
  ].join('\n');
}

function mailHtml() {
  const font = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;";
  const text = font + 'font-size:16px;line-height:1.6;color:#DDD6CB;margin:0 0 16px;';
  const label = font + 'font-size:12px;font-weight:bold;letter-spacing:4px;text-transform:uppercase;color:#A8A29A;margin:28px 0 12px;';
  const button = font + 'display:inline-block;background:#BD1F24;color:#FFFFFF;font-size:15px;font-weight:bold;'
    + 'letter-spacing:2px;text-transform:uppercase;text-decoration:none;padding:13px 26px;';
  const small = font + 'font-size:13px;line-height:1.5;color:#A8A29A;margin:0 0 8px;';
  return '<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1"></head>'
    + '<body style="margin:0;padding:0;background:#0E0E0E;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0E0E0E;"><tr><td align="center">'
    + '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;">'
    + '<tr><td style="background:#BD1F24;"><img src="' + MAIL_HEADER_IMAGE + '" width="600" alt="Kombinat"'
    + ' style="display:block;width:100%;height:auto;border:0;"></td></tr>'
    + '<tr><td style="padding:32px 32px 8px;">'
    + '<p style="' + text + 'color:#F2EDE4;font-size:18px;">Cześć!</p>'
    + '<p style="' + text + '">Dzięki, że chcesz zagrać w Kombinat. To wczesna wersja testowa i każda uwaga naprawdę się przyda.</p>'
    + '<p style="' + label + '">Pobierz grę</p>'
    + '<p style="margin:0 0 16px;"><a href="' + WINDOWS_URL + '" style="' + button + '">Windows</a>'
    + '&nbsp;&nbsp;<a href="' + MAC_URL + '" style="' + button + '">macOS</a></p>'
    + '<p style="' + small + '"><b>Windows:</b> rozpakuj plik zip i uruchom Kombinat.exe.</p>'
    + '<p style="' + small + '"><b>macOS:</b> rozpakuj plik zip i uruchom Kombinat.app. System zatrzyma ją przy pierwszym'
    + ' uruchomieniu: wybierz „Gotowe”, a potem w Ustawieniach systemowych → Prywatność i ochrona kliknij „Otwórz mimo to”.</p>'
    + '<p style="' + label + '">Na co zwrócić uwagę</p>'
    + '<p style="' + text + '">Najbardziej zależy mi na tym, jak się w to gra: jak prowadzi się auta i jak wyglądają zderzenia,'
    + ' czy sterowanie jest wygodne pieszo i za kierownicą, jak działa strzelanie i czy po prostu dobrze się bawisz.</p>'
    + '<p style="' + text + '">Nie oceniaj, proszę, grafiki, oświetlenia ani budowy miasta. To wszystko jest tymczasowe.</p>'
    + '<p style="' + text + '">Esc albo Start otwiera menu pauzy. W ustawieniach są wartości deweloperskie (gęstość ruchu,'
    + ' prędkości, modele aut): zmieniaj je śmiało.</p>'
    + '<p style="' + label + '">Po grze</p>'
    + '<p style="' + text + '">Pół godziny grania wystarczy. Potem wypełnij krótką ankietę. Otworzysz ją też z menu pauzy,'
    + ' pozycja Feedback.</p>'
    + '<p style="margin:0 0 28px;"><a href="' + SURVEY_URL + '" style="' + button + '">Wypełnij ankietę</a></p>'
    + '<p style="' + text + 'color:#F2EDE4;">Dzięki!<br>Tomasz / Inksze</p>'
    + '</td></tr>'
    + '<tr><td style="padding:20px 32px 36px;border-top:1px solid #2A2A2A;">'
    + '<p style="' + small + 'margin:0;">Dostajesz tę wiadomość, bo zapisałeś(-aś) się na playtesty gry Kombinat.'
    + ' Jeśli chcesz, żebym usunął Twój adres, po prostu odpisz.</p>'
    + '</td></tr></table></td></tr></table></body></html>';
}
