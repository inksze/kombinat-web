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
  const secret = PropertiesService.getScriptProperties().getProperty('RECAPTCHA_SECRET');
  if (!secret) {
    return true;
  }
  if (!token) {
    return false;
  }
  const answer = UrlFetchApp.fetch('https://www.google.com/recaptcha/api/siteverify', {
    method: 'post',
    payload: { secret: secret, response: String(token) },
    muteHttpExceptions: true
  });
  let result;
  try {
    result = JSON.parse(answer.getContentText());
  } catch (error) {
    return false;
  }
  return result.success === true && result.action === 'signup' && result.score >= MIN_SCORE;
}

function plain(value) {
  const text = String(value || '').trim().slice(0, 200);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function reply(text) {
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.TEXT);
}
