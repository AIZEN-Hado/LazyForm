# Security

## Reporting a problem

If the repository's **Security** tab shows **Report a vulnerability**, use that. Otherwise open an issue that says only that you found a security problem, without the details, and wait for a reply. Never put real personal details or API keys in a report. Fixes go into the latest version only.

## What LazyForm protects, and how

LazyForm holds a resume, contact details and maybe an API key, and it works on pages written by strangers. `npm run test:security` plays the stranger against the real extension.

| Risk | Protection |
| --- | --- |
| A web page reads LazyForm's storage or the AI key | Chrome locks the storage to LazyForm's own pages. Code in a web page asks the background worker, which never hands out the key |
| A page the user didn't choose gets their details | The worker answers only for a tab where the user just pressed Fill or auto-apply is on, and only for that site, a known job platform over https, or a site the user approved |
| An advert or other frame inside the page gets them too | Frames from other sites get nothing until the user approves the named site in the popup |
| A page tricks a click into approving itself | Approval is only in the toolbar popup, which pages can't touch |
| Hidden fields collect more than the user sees | Fields that are folded away, clipped, faded, off the page or behind it are skipped |
| ID, bank and card numbers | Never filled and never saved, judged on the whole question |
| Someone on the same network reads the form | Pages without https are filled only after a warning. Auto-apply doesn't run on them |
| A page runs up the user's AI bill | At most 40 AI-written answers per tab and 200 in total per hour |
| Hostile text, files and backups | Web pages are read as text, never run. Sizes are limited, backups are checked value by value, and a backup can't change the AI key or address |
| Changed code | No code is downloaded. A content security policy blocks outside scripts and unencrypted addresses. PDF.js is checked against the official release, build tools are pinned, and the download is compared with the source |

## What it can't protect against

- Someone who can use your computer account. Chrome stores extension data unencrypted.
- The site you fill. It can read a value as soon as it is in the form, before you submit.
- A site you allowed. It can word a question to draw out more of your background in an AI answer, so read answers before you send them.
- Text on a company's page can influence an AI draft. LazyForm checks drafts against your own background, but that check isn't perfect.
- Personal details in your resume that the removal rules don't recognise. Check **See everything it gets about you**.
