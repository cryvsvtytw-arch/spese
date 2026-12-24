# <span>$</span>pe<span>$</span>e

A small personal expense tracker for the phone, in Italian, English and Spanish. It is a web app you add to the Home Screen: no account, no server, and it works offline.

**Open the app:** https://cryvsvtytw-arch.github.io/spese/

## What it does

- Records expenses and income with an amount, a category, a date and an optional note.
- Shows each month's balance, spending by category, and how spending compares with the month before.
- Charts income and expenses over the last 6 or 12 months, with the average left over and the running total.
- Moves between sections with a sideways swipe or the bottom bar.
- Repeats monthly items such as rent or salary automatically.
- Handles shared expenses: enter the full amount, mark it "Shared", and only your half counts.
- Sends a shared expense to another phone as a chat message, which the other person pastes into their app.
- Gives each category a coloured icon you can change. You can also edit categories and set an optional monthly limit for each expense category.
- Starts in the phone's language when it is one of the three, and lets you change it in the settings.
- Backs up and restores all data as a file, and exports a CSV for Excel (Italian format).

## Privacy

Data is stored only on the device, and nothing leaves it unless you choose to send a shared expense or save a file. Each phone has its own separate data. Nothing can be recovered without a backup, so the app shows a reminder when the last one is more than 30 days old.

## Install on iPhone

1. Open the link above in Safari.
2. Tap Share, then "Add to Home Screen".
3. Open the app from the new icon while online. After that it works offline.

## How it is built

Plain HTML, CSS and JavaScript, with no dependencies and no build step.

| File | Purpose |
| --- | --- |
| `core.js` | Logic: amounts, recurring items, monthly summary, backup, CSV |
| `i18n.js` | Texts and formats for each language |
| `icons.js` | [Lucide](https://lucide.dev) icons, under the licence in `icons-LICENSE.txt` |
| `app.js` | User interface and storage |
| `sw.js` | Offline support; update `VERSION` when any app file changes |

Run the tests with Node.js. The browser tests also need Playwright.

```sh
node --test test/core.test.mjs
node --test test/app.test.mjs
```

`app.test.mjs` fails and shows the right value if `VERSION` in `sw.js` is out of date.
