# Better Sports

Every game today, live ones on top. No ads, videos or news. A plain web page with no build step.

- `index.html`: the look
- `app.js`: loads the scores, shows the games, remembers followed teams on the phone
- `app.webmanifest`, `sw.js`, `icon-*.png`: installing it on a phone like an app

Scores come from ESPN's public scoreboard feed, which is unofficial and could change. This is a personal, non-commercial project and isn't affiliated with ESPN or any league.

When changing the app, raise the version number `V` at the top of `app.js` and in `app.js?v=` in `index.html`.
