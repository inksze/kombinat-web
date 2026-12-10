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

Each sign-up becomes a row on the sheet "Zgłoszenia": the date and time of signing up, the e-mail, and "Demo wysłane", which starts as "nie" and is
switched to "tak" by hand (a drop-down) once the build has been sent.
After changing `Code.gs` later, publish a new version of the deployment (Deploy → Manage
deployments → Edit → New version); the URL stays the same.

## Publishing

Any static host works (GitHub Pages, Netlify, Cloudflare Pages): upload this folder
without `apps-script/` and `README.md`.

## Notes

- The page cannot read the script's answer (another origin, no CORS), so it reports
  success whenever the request was sent. A sign-up refused by the script (bad address) is
  not reported to the visitor; the page checks the address before sending.
- A hidden field catches simple bots. There is no rate limit.
- The logos are copies of `docs/art/Logo.svg` and `docs/art/StudioLogo.svg`.
