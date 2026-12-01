# Power Flight Golf — App

powerflightgolf.com is a single-page app for current and prospective students:
programs and pricing, a program-match quiz, a sign-up flow, and the Student Flight Deck.

- `index.html` — the whole app
- `manifest.json`, `sw.js`, `icons/` — let students install it to their phone's home screen
- `apps-script/Code.gs` — connects the app to the private Google Sheet "Power Flight Golf – Students"

## Coaching workflow
Everything students see comes from the Google Sheet. Add a row to **Lessons** to post a recap,
edit **Drills** to change homework, and update **Students** for next lesson, focus, handicap and skill ratings.
Sign-ups land in **Join Requests**; practice check-offs land in **Practice Log**.

## Connecting the sheet
Paste `apps-script/Code.gs` into the sheet (Extensions > Apps Script), deploy it as a Web app
(Execute as: Me, Who has access: Anyone), and the Web app URL is set as `API_URL` near the top of the script in `index.html`. To update the script, edit it in Apps Script and use Deploy > Manage deployments > Edit > New version so the URL stays the same.

Contact: (501) 463-6673 · info@powerflightgolf.com · Riverview, FL 33579
