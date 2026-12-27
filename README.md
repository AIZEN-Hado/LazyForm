<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.png">
  <img src="docs/assets/hero-light.png" alt="LazyForm: fill in your details once, every job application fills itself" width="100%">
</picture>

<br>

[![Chrome](https://img.shields.io/badge/Chrome-Manifest_V3-0a0a0a?style=for-the-badge&logo=googlechrome&logoColor=white)](#-install)
[![AI answers off by default](https://img.shields.io/badge/AI_answers-off_by_default-0a0a0a?style=for-the-badge&logo=shieldsdotio&logoColor=white)](#-privacy)
[![Tests](https://img.shields.io/badge/tests-275_passing-16a34a?style=for-the-badge&logo=playwright&logoColor=white)](#-tested-in-a-real-browser)
[![Wrong fills](https://img.shields.io/badge/wrong_fills-8.7%25_→_1.7%25-0a0a0a?style=for-the-badge)](#-how-accurate-is-it)
[![License](https://img.shields.io/badge/license-MIT-0a0a0a?style=for-the-badge)](LICENSE)

**[⬇ Download](dist/lazyform-extension.zip)** &nbsp;·&nbsp; **[⚙ Install](#-install)** &nbsp;·&nbsp; **[◐ How it works](#-how-it-works)** &nbsp;·&nbsp; **[⛨ Privacy](#-privacy)**

</div>

<br>

> **LazyForm** is a Chrome extension for people who are tired of typing the same name, email, work history and "Are you authorized to work?" answer into every job portal.
> You save your profile once. On any application, LazyForm reads each question, works out what it's asking, and fills it in. Turn on **auto-apply mode** and it keeps going through every step and page until you press Stop.

<br>

## ✦ Highlights

<table>
<tr>
<td width="33%" valign="top">

### ◉ &nbsp;Auto-apply mode
Switch it on once per tab. It fills each step, waits a few seconds, and presses **Next** or **Save and continue** for you. It stops when a question needs you, and never presses Submit.

</td>
<td width="33%" valign="top">

### ◎ &nbsp;Understands questions
Keyword rules plus a 296 KB machine-learning model that runs on your device. It knows "authorized **without** sponsorship?" from "need sponsorship?", and leaves a question to you when it isn't sure.

</td>
<td width="33%" valign="top">

### ⛨ &nbsp;Private by design
No server and no analytics. Your profile and resume live in `chrome.storage.local`. The resume file is never uploaded. Your background goes to an AI service only if you connect one with your own key.

</td>
</tr>
<tr>
<td valign="top">

### ✓ &nbsp;You stay in control
It **never submits**, never ticks consent boxes and never overwrites something you typed. Green outline = filled, amber = needs you.

</td>
<td valign="top">

### ↻ &nbsp;Learns as you go
Answer a new question yourself, click **Save my new answers**, and it fills that question on the next application.

</td>
<td valign="top">

### ✎ &nbsp;Drafts from your story
"What was your biggest challenge?" gets a draft built from your own resume and projects, by a small neural network trained in your browser. You read every draft before it goes.

### ⌕ &nbsp;Knows the company
"Why do you want to work here?" Paste a job link: LazyForm reads the post and the company's site, shows where your story matches, and can write answers with the AI service you choose.

### ⌘ &nbsp;Keyboard first
<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> fills the page. <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Y</kbd> toggles auto-apply.

</td>
</tr>
</table>

<br>

## ◐ Look and feel

<div align="center">
<img src="docs/assets/popup-off.png" alt="Popup with auto-apply off" width="32%">
&nbsp;
<img src="docs/assets/popup-on.png" alt="Popup with auto-apply on" width="32%">
</div>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/setup-dark.png">
  <img src="docs/assets/setup-light.png" alt="Profile setup page" width="100%">
</picture>

<p align="center"><sub>The setup page follows your system theme: light or dark. Everything autosaves as you type.</sub></p>

<br>

<img src="docs/assets/autofill-page.png" alt="A multi-step career page filled by auto-apply mode, with the LazyForm bar in the corner" width="100%">

<p align="center"><sub>Auto-apply mode filling step 2 of a career page: two jobs and an education block, each in the right slot.</sub></p>

<br>

## ⚙ Install

LazyForm isn't on the Chrome Web Store yet, so you load it yourself. It takes about two minutes.

| Step | What to do |
| :---: | --- |
| **①** | Download **[`lazyform-extension.zip`](dist/lazyform-extension.zip)** and unzip it into a folder you'll keep. |
| **②** | Open `chrome://extensions` and switch on **Developer mode** (top right). |
| **③** | Click **Load unpacked** and pick the unzipped folder (the one with `manifest.json`). |
| **④** | The setup page opens. Fill in your details and drop in your resume. |
| **⑤** | Pin the LazyForm icon from the puzzle-piece menu. |

> **Updating:** replace the folder with the new version and press **↻ Reload** on the LazyForm card in `chrome://extensions`. Your profile is kept.

<br>

## ▶ Use

```text
Open a job application
        │
        ├──▶  Click the LazyForm icon ─▶ Start auto-apply     (fills every step & page until Stop)
        │
        └──▶  …or press Alt+Shift+F                            (fills just this page, once)
```

| You'll see | Meaning |
| --- | --- |
| 🟩 **Green outline** | Filled by LazyForm |
| 🟧 **Dashed amber outline** | Needs you: consent boxes, unknown required questions, dropdowns it couldn't match |
| ⬤ **Bar in the corner** | Auto-apply is on, with a live count and a **Stop** button |

**What it fills:** name, email, phone, address, LinkedIn / GitHub / portfolio, current role, years of experience, notice period, start date, salary, work authorization, sponsorship, relocation, education, skills, summary, cover letter, diversity questions (only if you set them), your resume file, multiple jobs and degrees, and any answers you've saved.

**What it never does:** submit forms · tick consent or "I certify" boxes · fill hidden trap fields · fill or remember ID, bank or card numbers · reuse an answer that names one company on another company's form.

<br>

## ◈ How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/architecture-dark.png">
  <img src="docs/assets/architecture-light.png" alt="Architecture: popup, setup page and shortcuts talk to the background worker, which injects filler.js and session.js into the application tab and reads the profile from chrome.storage.local" width="100%">
</picture>

<br><br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/pipeline-dark.png">
  <img src="docs/assets/pipeline-light.png" alt="Fill pipeline: detect, understand, match, fill, review" width="100%">
</picture>

<p align="center"><sub>“Match” is where rules and model work together: they agree → fill, they disagree → amber. Work authorization, sponsorship, age, salary and diversity questions are never filled on the model's word alone.</sub></p>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/autoflow-dark.png">
  <img src="docs/assets/autoflow-light.png" alt="Auto-apply flow: start, fill, next step, loop; new page on same site or job platform keeps filling, otherwise asks first; stops on Stop, tab close or 3 hours idle" width="100%">
</picture>

<details>
<summary><b>The same flow as a Mermaid diagram</b></summary>

```mermaid
flowchart LR
    A([Start auto-apply]) --> B[Fill new fields]
    B --> C{New step or block?}
    C -- yes --> B
    C -- page changes --> D{Same site or<br/>known job platform?}
    D -- yes --> B
    D -- no --> E[Pause until you approve<br/>the site in the popup]
    E -- you approve --> B
    B -. Stop / close tab / 3h idle .-> F([Session ends])
```

</details>

<sub>All diagrams are drawn with the Canvas 2D API in [`docs/diagrams/diagrams.html`](docs/diagrams/diagrams.html). Run `npm run diagrams` to re-render them.</sub>

<br>

## ◎ How accurate is it?

LazyForm checks every keyword match with a small model trained on real application questions. To measure it, the extension filled **1,664 real questions from 60 companies** that were never used to build it:

| Engine | Wrong fills | Wrong-fill rate (95% CI) | Coverage (95% CI) | Macro-F1 |
| --- | --- | --- | --- | --- |
| 1.1.0: regex rules only | 88 of 1010 | 8.7% (6.6 to 10.9) | 88.6% (86.1 to 90.9) | 0.735 |
| **1.3.0: rules + model (shipped)** | 16 of 958 | 1.7% (0.8 to 2.7) | 90.5% (88.0 to 92.8) | 0.795 |
| For reference: MiniLM, a 90 MB transformer | 10 of 952 | 1.1% (0.4 to 1.7) | 90.5% (87.7 to 93.2) | 0.847 |

- **Wrong-fill rate** is the number that matters most: a wrong answer on a job application is worse than a blank one.
- **Coverage** rose by about 2 points, but that gain comes from fixes made after looking at test questions, so treat it as optimistic.
- Common fields such as name and email were already right. The gain is on unusual wording, where wrong fills fell from 29.0% to 6.7%.

| Question | 1.1 | Now |
| --- | --- | --- |
| Are you authorized to work in the US **without sponsorship**? | No ✗ | Yes ✓ |
| What is your experience with email marketing? | your email address ✗ | left for you |
| Which state-of-the-art tools have you used? | your state ✗ | left for you |
| How many years of **Kubernetes** experience do you have? | your total years ✗ | left for you |
| Do you **require** a work permit or visa? | Yes ✗ | left for you |

**Read these numbers with care.** The new answers about past employers, non-competes, relatives and job country are not part of this score. The labels are AI-assisted and re-checked by AI, but no person has verified them yet. All questions come from Greenhouse forms, so other job sites are unmeasured. It still makes mistakes: for example, "Will you require relocation?" is answered as if it asked whether you are willing to relocate. Check your answers before you submit. The [model card](ml/MODEL_CARD.md) has the method, the failures and an earlier version that didn't pass; the [dataset card](ml/data/DATASET_CARD.md) covers the data.

```bash
npm run test:model   # recomputes these numbers and checks browser and Python agree (needs Python + numpy)
```

<br>

## ✎ Drafted answers

Open **Your story** on the setup page. LazyForm reads your resume (PDF, Word or text), your public GitHub projects and any website your resume links to. It then drafts answers to questions like "Tell us about a time you took ownership".

**How it works**
1. A small neural network, trained on 222 real questions and hand-written examples, works out what kind of question it is.
2. A second network trains **in your browser, on your material**, in about a second. It learns which of your jobs or projects a question is about.
3. The answer is put together from your own resume lines. LazyForm doesn't make up facts. If your story has nothing on the subject, it says so.

Edit the drafts on the setup page and your version is used on forms. If your Chrome has built-in AI, **Smooth with Chrome's AI** can reword a draft on your computer. A rewrite that adds a new number or name is thrown away.

**What to expect**
- Every draft on a form is outlined in amber, and auto-apply won't press Next until you've clicked into it.
- Questions that say "do not use AI" are left for you to write.
- On 83 real questions kept aside for testing, 37 were given a type, and 6 of those (16%) got the wrong one.
- On four made-up people, the two methods used together picked the right job or project for 32 of 33 questions, and 10 of 16 when the question used different words. Your network alone got 31 and 9; choosing the closest meaning without any training got 32 and 9. So the training on your material adds a little, not a lot.
- Of 16 questions about things those people had never done, 1 still got a draft.

More detail is in the [model card](ml/MODEL_CARD.md#drafted-answers).

<br>

## ⌕ Company answers

For questions the drafts above can't answer well: "Why do you want to work here?", "How are you a good fit?", "How would you contribute?", "Why should we hire you?".

1. **Paste a link** to a job post or a company website under **Company answers** on the setup page. LazyForm pulls out what the company says about itself and what the job asks for. If a site can't be read, paste the text instead.
2. **See the match.** Each thing the job asks for is shown next to the line of your story that covers it, or listed as missing. This part runs in your browser and needs no key.
3. **Write the answers.** Switch on AI answers, paste an API key and press **Connect**. There are 24 common questions ready to go, and a box for any other. On a job form, the answers replace the offline drafts when they arrive, unless you've started typing.

**Bring your own key.** LazyForm doesn't come with one, and your key's account pays for what you use. It recognises most keys when you paste them, asks the service which models the key can use, and picks one you can change.

| Service | Good to know |
| --- | --- |
| [OpenRouter](https://openrouter.ai) | One key for hundreds of models. Two are free here and don't train on your text: GLM 5.3 stores nothing, Gemma 4 is kept up to 55 days by Google. That was checked on 27 December 2026 and can change. LazyForm asks OpenRouter to use only companies that don't train on your text |
| OpenAI, Anthropic (Claude), xAI, Mistral, DeepSeek | What happens to your text depends on your account with them |
| Google Gemini | On the free plan, people at Google may read what you send, and the terms ask you not to send personal information. Use a project with billing switched on |
| Groq | The free plan allows little text a minute, so your background may be shortened |
| Anything else | Any `https` address that accepts OpenAI's format. Or a model on your own computer, such as Ollama at `http://localhost:11434/v1`, started with `OLLAMA_ORIGINS=chrome-extension://*`. Then nothing leaves your computer |

**What the AI gets.** With AI answers on, it gets your whole background, so it can pick the right experience for each question:

- the full text of your resume, and your LinkedIn profile if you add it (**Your story → Add my LinkedIn PDF**, or paste it)
- your GitHub projects with their README text, and a list of your public repositories
- websites you added, your notes, skills, goal, and up to three answers you edited, so it can match how you write
- the question, what the company says about itself, and what the job asks for

LazyForm first takes out your name, email, phone, street address, links, birth date, family details and the References section. It finds these with rules, so it can miss one. Employers, schools and projects stay in, so you can still be recognised. **See everything it gets about you** shows the text before you send anything, and **See exactly what was sent last time** shows it afterwards.

**How a request is built**

```text
instructions   what counts as a fact, how to pick an example, how to sound, when to skip
background     your notes → resume → LinkedIn → GitHub → websites (same every time, so repeats can cost less)
company        what it says about itself, what the job asks for       (only for questions about them)
closest lines  what LazyForm's own network thinks fits best
questions      up to five, each with its length limit
```

If the text is too long for a model, LazyForm sends half as much and tries again, keeping your own notes and resume longest.

**What gets thrown away:** an answer with a number or name that isn't in your background, one that claims a skill only the job post mentions, or one full of stock AI phrases. It gets one more try, then you keep the offline draft. The check was tuned on 33 hand-written answers and on what two small models wrote from real job posts, so it will miss things. It can't tell when a true fact has been bent, such as "under 1 second" becoming "just over 1 second". Read every answer, and write your own if you don't like it.

**Not sent at all:** questions about pay, visas, health, religion or criminal records, and any question that says not to use AI.

**How well does the matching work?** On four made-up people, it found the right line for 19 of 27 job requirements they could meet, missed 8, and never picked a wrong one. It claimed none of the 20 they couldn't meet. So it's careful, and some things under "aren't in your story" may be there in other words.

**Not tried yet:** writing with a real key. The tests use stand-ins for OpenRouter, OpenAI, Claude and a local model, built from their documentation. Only OpenRouter's model list and wrong-key error were checked against the real service. How good the answers are hasn't been measured.

<br>

## ⛨ Privacy

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/privacy-dark.png">
  <img src="docs/assets/privacy-light.png" alt="Profile, resume and saved answers stay in the browser; no cloud" width="100%">
</picture>

| Permission | Why it's needed |
| --- | --- |
| `storage` | Keep your profile on this device |
| `activeTab` + `scripting` | Fill the current tab, only when you click the icon or use a shortcut |
| *Optional:* site access | Asked only when you first start auto-apply, so it can keep filling as pages change. Secure (https) sites only. Turn it off in **Settings → Allow auto-apply mode**. |

**What goes online:** nothing, unless you do one of these. The resume file itself is never sent, but its text is if you connect an AI.

| You | What happens |
| --- | --- |
| Press **Find my projects** | Your GitHub username goes to GitHub |
| Press **Read this page** or **Read it** | LazyForm opens that site, after Chrome asks you, without your cookies |
| Switch on **AI answers** (off by default) | The question and your background go to the service you chose, [as listed above](#-company-answers). If you've allowed access to all sites for auto-apply, it may also open the company's own website |

**Backups:** *Settings → Export backup* saves a JSON copy of your profile. Keep it private: it contains your personal details. Your AI key is left out. *Import backup* restores it on a new computer.

**Security:** [SECURITY.md](SECURITY.md) lists what LazyForm defends against, what it can't, and how to report a problem.

<br>

## ✓ Tested in a real browser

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

<br>

## ▤ Project structure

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
│   ├── diagrams/              Canvas 2D source for every README graphic
│   └── assets/                rendered diagrams and screenshots
└── dist/lazyform-extension.zip
```

<br>

## ◇ Known limits

- Auto-apply recognises Next, Continue, Save and continue, and Review buttons in English. If a site uses “Continue” on its very last step without showing a Submit button, that press could send the form. Use **Stay here**, or turn off **Press Next for me** in Settings.
- Drafted answers are only as good as the lines in your story, and work in English only. Resumes with unusual layouts or scanned pages may need fixing by hand under **Check what it found**.
- Company answers need a page with readable text. Sites that build everything with JavaScript, or block visitors that aren't signed in, have to be pasted.
- Your AI key is stored unencrypted in Chrome, like the rest of your data. Make one just for LazyForm, with a spending limit if the service has one, so you can delete it.
- LinkedIn doesn't let other apps read profiles, so add the PDF it makes of yours, or paste the text. LeetCode has to be typed in.
- Optional questions it can't answer stay blank when it moves on.
- Very custom widgets (drag-to-pick dates, rich-text editors, some Workday dropdowns) may need a manual pick. They're outlined in amber.
- Dates split over month, day and year boxes are filled, but this was tested on a copy of Workday's layout, not on a live Workday form. Boxes that don't accept the value turn amber.
- Chrome blocks every extension on `chrome://` pages and the Web Store.
- Data is stored unencrypted in your Chrome profile. On a shared computer, use your own Chrome profile.

<br>

## ✎ Roadmap

- [ ] Chrome Web Store listing
- [x] Workday split-date support
- [x] Any AI service, with your own key

<br>

<div align="center">

<img src="extension/icons/icon128.png" width="56" alt="">

**LazyForm** · made by [Yashsingh Chauhan](https://github.com/AIZEN-Hado) · [MIT License](LICENSE)

<sub>If it saved you an evening of copy-pasting, a ⭐ helps others find it.</sub>

</div>
