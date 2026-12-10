/**
 * Receives sign-ups from the Kombinat playtest page and appends them to the
 * spreadsheet this script is bound to. See ../README.md for how to deploy it.
 */
const SHEET_NAME = 'Zgłoszenia';
const SENT_NO = 'nie';
const SENT_YES = 'tak';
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
  if (!human(p.token)) {
    return reply('refused');
  }
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.appendRow(['Data zapisu', 'E-mail', 'Demo wysłane']);
    sheet.setFrozenRows(1);
    sheet.getRange('A2:A').setNumberFormat('yyyy-mm-dd hh:mm');
    // The third column is a choice of two words, so it can be filtered and never mistyped.
    const choice = SpreadsheetApp.newDataValidation().requireValueInList([SENT_NO, SENT_YES], true)
      .setAllowInvalid(false).build();
    sheet.getRange('C2:C').setDataValidation(choice);
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    // A leading apostrophe keeps text that starts with = + - @ from being run as a formula.
    sheet.appendRow([new Date(), plain(email), SENT_NO]);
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
