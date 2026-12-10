/**
 * Sends the playtest invitation to everybody on the sheet "Zgłoszenia" whose
 * "Demo wysłane" still says "nie", in the language they signed up in (column "Język"),
 * then switches it to "tak" and notes the date.
 * Lives in the same Apps Script project as Code.gs. See ../README.md.
 *
 * In the spreadsheet: menu Kombinat → "Wyślij próbny mail do mnie" first, then
 * "Wyślij demo do nowych".
 */

// What the mail links to. Change these here, nowhere else. The two files belong to a
// release of one version whose files never change (v0.0.46), not to the rolling test
// releases: a mail sent today still gives this build after newer ones are made.
const BUILD = 'https://github.com/inksze/kombinat-playtest/releases/download/v0.0.46/';
const WINDOWS_URL = BUILD + 'Kombinat-0.0.46-windows.zip';
const MAC_URL = BUILD + 'Kombinat-0.0.46-macos.zip';
const SURVEY_URL = 'https://survey.survicate.com/778728a50876dca2/?p=anonymous';

const MAIL_FROM_NAME = 'Tomasz / Inksze';
const MAIL_REPLY_TO = 'tomasz@inksze.pl';
const MAIL_HEADER_IMAGE = 'https://inksze.github.io/kombinat-web/email-header.png';
// Gmail lets a personal account send about 100 mails a day; one run stays well under it.
const MAX_PER_RUN = 80;

// The mail's words, once per language. A row with no language gets the Polish one.
const MAIL_WORDS = {
  pl: {
    subject: 'Kombinat: Twoje zaproszenie do playtestów',
    hello: 'Cześć!',
    thanks: 'Dzięki, że chcesz zagrać w Kombinat. To wczesna wersja testowa i każda uwaga naprawdę się przyda.',
    get: 'Pobierz grę',
    windows: 'rozpakuj plik zip i uruchom Kombinat.exe.',
    mac: 'rozpakuj plik zip i uruchom Kombinat.app. System zatrzyma ją przy pierwszym uruchomieniu:'
      + ' wybierz „Gotowe”, a potem w Ustawieniach systemowych → Prywatność i ochrona kliknij „Otwórz mimo to”.',
    look: 'Na co zwrócić uwagę',
    play: 'Najbardziej zależy mi na tym, jak się w to gra: jak prowadzi się auta i jak wyglądają zderzenia,'
      + ' czy sterowanie jest wygodne pieszo i za kierownicą, jak działa strzelanie i czy po prostu dobrze się bawisz.',
    ignore: 'Nie oceniaj, proszę, grafiki, oświetlenia ani budowy miasta. To wszystko jest tymczasowe.',
    menu: 'Esc albo Start otwiera menu pauzy. W ustawieniach są wartości deweloperskie (gęstość ruchu, prędkości,'
      + ' modele aut): zmieniaj je śmiało.',
    after: 'Po grze',
    survey: 'Pół godziny grania wystarczy. Potem wypełnij krótką ankietę. Otworzysz ją też z menu pauzy, pozycja Feedback.',
    surveyButton: 'Wypełnij ankietę',
    bye: 'Dzięki!',
    why: 'Dostajesz tę wiadomość, bo zapisałeś(-aś) się na playtesty gry Kombinat.'
      + ' Jeśli chcesz, żebym usunął Twój adres, po prostu odpisz.'
  },
  en: {
    subject: 'Kombinat: your playtest invitation',
    hello: 'Hi!',
    thanks: 'Thank you for wanting to play Kombinat. This is an early test version and every remark really helps.',
    get: 'Get the game',
    windows: 'unpack the zip file and run Kombinat.exe.',
    mac: 'unpack the zip file and run Kombinat.app. The system will stop it the first time:'
      + ' choose “Done”, then in System Settings → Privacy & Security click “Open Anyway”.',
    look: 'What to look at',
    play: 'What matters most to me is how it plays: how the cars handle and how the crashes look,'
      + ' whether the controls are comfortable on foot and behind the wheel, how the shooting works and whether you simply have fun.',
    ignore: 'Please do not judge the graphics, the lighting or the layout of the city. All of that is temporary.',
    menu: 'Esc or Start opens the pause menu. Its settings hold developer values (traffic density, speeds,'
      + ' car models): change them freely.',
    after: 'After playing',
    survey: 'Half an hour of play is enough. Then please fill in a short survey. You can also open it from the pause menu, under Feedback.',
    surveyButton: 'Fill in the survey',
    bye: 'Thanks!',
    why: 'You are getting this message because you signed up for playtests of Kombinat.'
      + ' If you want me to remove your address, just reply.'
  }
};

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Kombinat')
    .addItem('Wyślij próbny mail do mnie (PL)', 'sendTestToMePl')
    .addItem('Wyślij próbny mail do mnie (EN)', 'sendTestToMeEn')
    .addItem('Wyślij demo do nowych', 'sendDemoToNew')
    .addToUi();
}

/** One mail to the account that runs the script; the sheet is not touched. */
function sendTestToMePl() {
  sendTest('pl');
}

function sendTestToMeEn() {
  sendTest('en');
}

function sendTest(lang) {
  const me = Session.getActiveUser().getEmail();
  send(me, lang);
  SpreadsheetApp.getUi().alert('Próbny mail (' + lang + ') wysłany na ' + me + '.');
}

/** Asks first, then mails every row still marked "nie" and marks it "tak". */
function sendDemoToNew() {
  const ui = SpreadsheetApp.getUi();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) {
    ui.alert('Nie ma jeszcze żadnych zgłoszeń.');
    return;
  }
  const emailAt = column(sheet, COL_EMAIL);
  const sentAt = column(sheet, COL_SENT);
  const langAt = column(sheet, COL_LANG);
  const mailedAt = column(sheet, COL_MAILED);
  const noteAt = column(sheet, COL_NOTE);
  sheet.getRange(2, mailedAt, sheet.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd hh:mm');
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  const waiting = [];
  rows.forEach(function (row, index) {
    const email = String(row[emailAt - 1]).trim();
    // A row still marked as doubtful waits until its note is cleared by hand.
    const doubtful = String(row[noteAt - 1] || '').trim().toLowerCase().indexOf(NOTE_DOUBT) === 0;
    if (email && !doubtful && String(row[sentAt - 1]).trim().toLowerCase() !== SENT_YES) {
      const lang = String(row[langAt - 1]).trim().toLowerCase() === 'en' ? 'en' : 'pl';
      waiting.push({ line: index + 2, email: email, lang: lang });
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
  const english = batch.filter(function (entry) { return entry.lang === 'en'; }).length;
  const answer = ui.alert('Wysyłka demo',
    'Wysłać zaproszenie do ' + batch.length + ' z ' + waiting.length + ' oczekujących? (po polsku: '
    + (batch.length - english) + ', po angielsku: ' + english + ')', ui.ButtonSet.YES_NO);
  if (answer !== ui.Button.YES) {
    return;
  }
  let sent = 0;
  const failed = [];
  batch.forEach(function (entry) {
    try {
      send(entry.email, entry.lang);
      // Marked at once, row by row: a run that stops half way never mails anyone twice.
      sheet.getRange(entry.line, sentAt).setValue(SENT_YES);
      sheet.getRange(entry.line, mailedAt).setValue(new Date());
      SpreadsheetApp.flush();
      sent++;
    } catch (error) {
      failed.push(entry.email + ' (' + error + ')');
    }
  });
  ui.alert('Wysłano: ' + sent + '.' + (failed.length ? '\nNie udało się: ' + failed.join(', ') : '')
    + (waiting.length > batch.length ? '\nPozostało: ' + (waiting.length - batch.length) + '.' : ''));
}

function send(email, lang) {
  const words = MAIL_WORDS[lang] || MAIL_WORDS.pl;
  MailApp.sendEmail({
    to: email,
    subject: words.subject,
    body: mailText(words),
    htmlBody: mailHtml(words, lang),
    name: MAIL_FROM_NAME,
    replyTo: MAIL_REPLY_TO
  });
}

/** The same words without any markup, for mail programs that show plain text. */
function mailText(w) {
  return [
    w.hello,
    '',
    w.thanks,
    '',
    w.get.toUpperCase(),
    'Windows: ' + WINDOWS_URL,
    'macOS: ' + MAC_URL,
    '',
    'Windows: ' + w.windows,
    'macOS: ' + w.mac,
    '',
    w.look.toUpperCase(),
    w.play,
    w.ignore,
    w.menu,
    '',
    w.after.toUpperCase(),
    w.survey,
    SURVEY_URL,
    '',
    w.bye,
    'Tomasz / Inksze',
    '',
    w.why
  ].join('\n');
}

function mailHtml(w, lang) {
  const font = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;";
  const text = font + 'font-size:16px;line-height:1.6;color:#DDD6CB;margin:0 0 16px;';
  const label = font + 'font-size:12px;font-weight:bold;letter-spacing:4px;text-transform:uppercase;color:#A8A29A;margin:28px 0 12px;';
  const button = font + 'display:inline-block;background:#BD1F24;color:#FFFFFF;font-size:15px;font-weight:bold;'
    + 'letter-spacing:2px;text-transform:uppercase;text-decoration:none;padding:13px 26px;';
  const small = font + 'font-size:13px;line-height:1.5;color:#A8A29A;margin:0 0 8px;';
  return '<!DOCTYPE html><html lang="' + (lang === 'en' ? 'en' : 'pl') + '"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1"></head>'
    + '<body style="margin:0;padding:0;background:#0E0E0E;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0E0E0E;"><tr><td align="center">'
    + '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;">'
    + '<tr><td style="background:#BD1F24;"><img src="' + MAIL_HEADER_IMAGE + '" width="600" alt="Kombinat"'
    + ' style="display:block;width:100%;height:auto;border:0;"></td></tr>'
    + '<tr><td style="padding:32px 32px 8px;">'
    + '<p style="' + text + 'color:#F2EDE4;font-size:18px;">' + w.hello + '</p>'
    + '<p style="' + text + '">' + w.thanks + '</p>'
    + '<p style="' + label + '">' + w.get + '</p>'
    + '<p style="margin:0 0 16px;"><a href="' + WINDOWS_URL + '" style="' + button + '">Windows</a>'
    + '&nbsp;&nbsp;<a href="' + MAC_URL + '" style="' + button + '">macOS</a></p>'
    + '<p style="' + small + '"><b>Windows:</b> ' + w.windows + '</p>'
    + '<p style="' + small + '"><b>macOS:</b> ' + w.mac.replace('&', '&amp;') + '</p>'
    + '<p style="' + label + '">' + w.look + '</p>'
    + '<p style="' + text + '">' + w.play + '</p>'
    + '<p style="' + text + '">' + w.ignore + '</p>'
    + '<p style="' + text + '">' + w.menu + '</p>'
    + '<p style="' + label + '">' + w.after + '</p>'
    + '<p style="' + text + '">' + w.survey + '</p>'
    + '<p style="margin:0 0 28px;"><a href="' + SURVEY_URL + '" style="' + button + '">' + w.surveyButton + '</a></p>'
    + '<p style="' + text + 'color:#F2EDE4;">' + w.bye + '<br>Tomasz / Inksze</p>'
    + '</td></tr>'
    + '<tr><td style="padding:20px 32px 36px;border-top:1px solid #2A2A2A;">'
    + '<p style="' + small + 'margin:0;">' + w.why + '</p>'
    + '</td></tr></table></td></tr></table></body></html>';
}
