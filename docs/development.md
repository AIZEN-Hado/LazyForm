# Development

[← Back to the README](../README.md)

## Tests

Every check loads the real extension into Chromium with Playwright and drives it like a user would.

| Suite | Checks | Covers |
| --- | :---: | --- |
| `npm run test:fill` | **79** | Dates split over separate boxes, past employers, job country and sponsorship, ethnicity groups, Greenhouse-, Lever- and React-style forms, misleading questions, ranges, EEO, resume upload, iframes, trap fields, learning answers |
| `npm run test:auto` | **43** | Pressing Next and knowing when not to, Multi-step career page, multiple jobs, next page, new-site prompt, Stop, hostile page trying to press the buttons |
| `npm run test:story` | **36** | Reading a PDF resume, LinkedIn's PDF, GitHub and a website, training in the browser, drafts, refusing to invent, questions that forbid AI, waiting for you to read drafts |
| `npm run test:company` | **43** | Reading a job link, matching, keys for four kinds of service, what is sent, throwing out invented claims, form answers, running out of free requests |
| `npm run test:security` | **33** | Attacks by a hostile page, advert, file or backup: reading storage, trap fields, tricked clicks, unsafe connections, using up AI credit, slow or oversized input |
| `npm run test:release` | **41** | Packaged zip, permissions, content security policy, unchanged PDF.js, removing site access, shortcuts, accessibility, light/dark contrast, backups, performance, worker restarts |

```bash
npm install          # installs Playwright
npx playwright install chromium
npm test             # fill, auto-apply, story, company and security suites
npm run test:release # packages the zip and runs the release checklist
```

## Project structure

```text
LazyForm/
├── extension/                 ← the Chrome extension (load this folder)
│   ├── manifest.json
│   ├── background.js          auto-apply sessions, shortcuts
│   ├── popup.html · popup/    toolbar popup
│   ├── options.html · options/  profile setup page
│   ├── content/
│   │   ├── filler.js          detect → understand → match → fill
│   │   ├── matcher.js         runs the model, plain JavaScript
│   │   ├── facts.js           answers that depend on the company or country
│   │   ├── model.js           the trained weights (generated)
│   │   └── session.js         auto-apply bar, watches for new steps
│   ├── story/                 reads your material, trains, drafts answers, reads companies
│   ├── vendor/                PDF.js, for reading resumes
│   ├── lib/                   who may receive your details, the only file that goes online
│   └── shared/tokens.css      design tokens (light + dark)
├── ml/                        data collection, training, evaluation, model card
├── tests/                     Playwright end-to-end suites + fixtures
├── docs/
│   ├── walkthrough/           makes the README video from the real extension
│   ├── diagrams/              source of the drawings and moving pictures
│   └── assets/                the finished pictures and video
└── dist/lazyform-extension.zip
```

## Pictures and video

| Command | Makes |
| --- | --- |
| `npm run walkthrough` | The README video, from the real extension filling a made-up application (needs `ffmpeg`). Add `-- --dark` for the website's version |
| `npm run diagrams` | The drawings in these guides |
| `python3 docs/diagrams/animate.py` | The moving pictures in the README (needs `fonttools` and the Inter font) |
| `npm run screenshots` | The screenshots and the Chrome Web Store pictures |

## Website

[lazyform.fizzmoth.dev](https://lazyform.fizzmoth.dev) is made from the `site/` folder, these guides and the extension's own fill engine.

| Command | Does |
| --- | --- |
| `npm run site` | Builds it into `site/dist` and stops if a link leads nowhere |
| `npm run test:site` | Builds it, then uses the live demo in a real browser |
| `npx wrangler deploy --config site/wrangler.jsonc` | Publishes it on Cloudflare. Do this after every release, because the site has its own copy of the download |
