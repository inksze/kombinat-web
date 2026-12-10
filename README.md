# Kombinat playtest page

A static page: `index.html`, the two logos beside it, nothing to build. Headings are set in
Bebas Neue, loaded from Google Fonts. The sign-up form
posts to a Google Apps Script web app, which appends a row to a Google Sheet.

## Connecting the form to Google Sheets

1. In Google Drive make a new spreadsheet, for example "Kombinat – zgłoszenia".
2. In it: Extensions → Apps Script. Replace the editor's contents with
   `apps-script/Code.gs` and save.
3. Deploy → New deployment → type "Web app". Execute as: **Me**. Who has access:
   **Anyone**. Deploy, and allow the script to edit the spreadsheet when asked.
4. Copy the web app URL (it ends with `/exec`) into `ENDPOINT` near the bottom of
   `index.html`.

Each sign-up becomes a row on the sheet "Zgłoszenia": the date and time of signing up, the e-mail, "Demo wysłane", which starts as "nie", and "Język",
the language the page was in (`pl` or `en`). Columns are found by their headers.
After changing `Code.gs` later, publish a new version of the deployment (Deploy → Manage
deployments → Edit → New version); the URL stays the same.

## reCAPTCHA

The form can be guarded by Google reCAPTCHA v3 (no puzzle; a score in the background).

1. At <https://www.google.com/recaptcha/admin/create> register a site: type **Score based
   (v3)**, domain `inksze.github.io`. You get a site key and a secret key.
2. Site key (public) → `RECAPTCHA_SITE_KEY` in `index.html`.
3. Secret key → in Apps Script: Project Settings → Script properties → add
   `RECAPTCHA_SECRET`. It must never be put in this repository.
4. Paste the current `apps-script/Code.gs`, then Deploy → Manage deployments → Edit → New
   version, and allow the new permission (the script now calls Google to verify tokens).

Until both keys are set the form works as before, unguarded. With the secret set, a
sign-up without a valid token is saved with a note (see Notes).

## Sending the invitation mail

`apps-script/Mailer.gs` holds the mail (HTML and plain text) and a small sender.

1. In the same Apps Script project add a second script file, `Mailer`, and paste
   `apps-script/Mailer.gs` into it. Save, then reload the spreadsheet.
2. The spreadsheet gets a menu **Kombinat**. "Wyślij próbny mail do mnie (PL)" and "(EN)"
   send one mail to your own address and touch nothing (the first run asks for permission
   to send mail).
3. "Wyślij demo do nowych" asks, then mails every row whose "Demo wysłane" is "nie", in the
   language of its "Język" column (the page writes `pl` or `en` there; empty means Polish),
   switches it to "tak" and writes the date into "Data wysyłki". Rows are marked one by
   one, so nobody is mailed twice. At most 80 a run (Gmail allows about 100 a day).

The links and the subject are constants at the top of `Mailer.gs`. The build links point
at the files of one fixed release in `inksze/kombinat-playtest` (public). To send a newer
build: make a new release there (`gh release create v<version> ... <the zips>`) and change
`BUILD` and the two file names. The mail goes out from
the Google account that runs the script, with replies directed to `MAIL_REPLY_TO`. Its
header picture is `email-header.png`, served by this site.

## Publishing

Any static host works (GitHub Pages, Netlify, Cloudflare Pages): upload this folder
without `apps-script/` and `README.md`.

## Languages

The page is in Polish and English: `?lang=en` in the address, else the choice made with
the PL / EN switch (remembered in the browser), else the browser's languages (Polish if it
is among them, English otherwise). All words are in `WORDS` in `index.html`. Link previews
(`og:` tags) stay Polish: they are read without running the script.

## Notes

- The page reads the script's answer: only "ok" counts as a sign-up. Anything else (the
  script failed, no connection) shows an error with an
  e-mail address to write to instead.
- The reCAPTCHA check turns nobody away (blockers and private browsing fail it too): a
  sign-up with no token or a low score is saved with "do sprawdzenia: <reason>" in the
  `Uwagi` column. The mailer skips such rows; clear the note to let the address through,
  or delete the row if it is spam.
- A hidden field catches simple bots. There is no rate limit.
- The logos are copies of `docs/art/Logo.svg` and `docs/art/StudioLogo.svg`.
