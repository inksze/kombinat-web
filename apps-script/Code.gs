/**
 * Receives sign-ups from the Kombinat playtest page and appends them to the
 * spreadsheet this script is bound to. See ../README.md for how to deploy it.
 */
const SHEET_NAME = 'Zgłoszenia';
const SENT_NO = 'nie';
const SENT_YES = 'tak';
// Columns are found by their headers, so they may be moved about in the sheet.
const COL_DATE = 'Data zapisu';
const COL_EMAIL = 'E-mail';
const COL_SENT = 'Demo wysłane';
const COL_LANG = 'Język';
const COL_MAILED = 'Data wysyłki';
const COL_NOTE = 'Uwagi';
// A sign-up the reCAPTCHA check doubts is kept all the same, with this note and the reason;
// the mailer leaves such rows alone until the note is cleared by hand.
const NOTE_DOUBT = 'do sprawdzenia';
// reCAPTCHA v3 scores a sender from 0 (a bot) to 1 (a person).
const MIN_SCORE = 0.5;

function doPost(e) {
  const p = (e && e.parameter) || {};
  // The hidden field is filled only by bots.
  if (p.website) {
    return reply('ok');
  }
  if (p.probe) {
    // For finding out why sign-ups are refused: says what Google answered about the token
    // (no secrets in it) and writes nothing.
    return reply(JSON.stringify(verdict(p.token)));
  }
  const email = String(p.email || '').trim().slice(0, 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return reply('bad email');
  }
  // Nobody is turned away by the check: blockers and private browsing fail it too.
  const doubt = doubtOf(verdict(p.token));
  const sheet = signups();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const row = [];
    row[column(sheet, COL_DATE) - 1] = new Date();
    // A leading apostrophe keeps text that starts with = + - @ from being run as a formula.
    row[column(sheet, COL_EMAIL) - 1] = plain(email);
    row[column(sheet, COL_SENT) - 1] = SENT_NO;
    row[column(sheet, COL_LANG) - 1] = p.lang === 'en' ? 'en' : 'pl';
    if (doubt) {
      row[column(sheet, COL_NOTE) - 1] = NOTE_DOUBT + ': ' + doubt;
    }
    for (let i = 0; i < row.length; i++) {
      row[i] = row[i] === undefined ? '' : row[i];
    }
    sheet.appendRow(row);
  } finally {
    lock.releaseLock();
  }
  return reply('ok');
}

/**
 * Asks Google whether the reCAPTCHA v3 token sent with the form is genuine, was made for
 * this form and scores like a person. With no secret in the script's properties
 * (RECAPTCHA_SECRET) the check is off and everything passes.
 */
function human(token) {
  return verdict(token).pass;
}

/** Why the check doubts a sender, in the sheet's language; empty when it does not. */
function doubtOf(v) {
  if (v.pass) {
    return '';
  }
  if (v.check) {
    return v.check === 'no token' ? 'brak reCAPTCHA (bloker?)' : v.check;
  }
  if (v.success !== true) {
    return 'reCAPTCHA odrzucona' + (v.errors ? ' (' + v.errors.join(', ') + ')' : '');
  }
  return 'wynik reCAPTCHA ' + v.score;
}

/** The check's outcome with Google's own words about the token, for the probe. */
function verdict(token) {
  const secret = PropertiesService.getScriptProperties().getProperty('RECAPTCHA_SECRET');
  if (!secret) {
    return { pass: true, check: 'off' };
  }
  if (!token) {
    return { pass: false, check: 'no token' };
  }
  let result;
  try {
    const answer = UrlFetchApp.fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'post',
      payload: { secret: secret.trim(), response: String(token) },
      muteHttpExceptions: true
    });
    result = JSON.parse(answer.getContentText());
  } catch (error) {
    return { pass: false, check: 'request failed: ' + error };
  }
  return {
    pass: result.success === true && result.action === 'signup' && result.score >= MIN_SCORE,
    success: result.success, score: result.score, action: result.action, hostname: result.hostname,
    errors: result['error-codes']
  };
}

/** The sheet of sign-ups, made with its headers the first time. */
function signups() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.appendRow([COL_DATE, COL_EMAIL, COL_SENT, COL_LANG]);
    sheet.setFrozenRows(1);
    sheet.getRange('A2:A').setNumberFormat('yyyy-mm-dd hh:mm');
    // A choice of two words, so the column can be filtered and never mistyped.
    const choice = SpreadsheetApp.newDataValidation().requireValueInList([SENT_NO, SENT_YES], true)
      .setAllowInvalid(false).build();
    sheet.getRange('C2:C').setDataValidation(choice);
  }
  return sheet;
}

/** The number of the column with this header; a missing one is added at the end. */
function column(sheet, name) {
  const last = Math.max(1, sheet.getLastColumn());
  const headers = sheet.getRange(1, 1, 1, last).getValues()[0];
  for (let i = 0; i < headers.length; i++) {
    if (String(headers[i]).trim() === name) {
      return i + 1;
    }
  }
  const at = headers[last - 1] === '' ? last : last + 1;
  sheet.getRange(1, at).setValue(name);
  return at;
}

function plain(value) {
  const text = String(value || '').trim().slice(0, 200);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function reply(text) {
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.TEXT);
}

/**
 * Run this once by hand in the editor (pick "authorize", press Run). It really calls out,
 * which makes Apps Script ask for the permission to connect to an external service; the
 * check of reCAPTCHA tokens cannot work without it. It writes nothing.
 */
function authorize() {
  const answer = UrlFetchApp.fetch('https://www.google.com/recaptcha/api/siteverify', {
    method: 'post',
    payload: { secret: 'x', response: 'x' },
    muteHttpExceptions: true
  });
  Logger.log('Permission granted. Google answered: ' + answer.getContentText());
}
