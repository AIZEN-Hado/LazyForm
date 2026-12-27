<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
  <img src="docs/assets/hero-light.svg" alt="LazyForm. Fill in your details once. Job applications fill themselves." width="100%">
</picture>

**[Website](https://lazyform.fizzmoth.dev)** &nbsp;•&nbsp; **[Download](dist/lazyform-extension.zip)** &nbsp;•&nbsp; **[Install](#install)** &nbsp;•&nbsp; **[Use it](#use-it)** &nbsp;•&nbsp; **[Privacy](#privacy)** &nbsp;•&nbsp; **[Guides](#guides)**

</div>

LazyForm is a Chrome extension that fills in job applications for you. Save your details once, and stop typing them into every job site.

## See it work

<a href="docs/assets/walkthrough.mp4"><img src="docs/assets/walkthrough.gif" alt="Walkthrough: save your details, start auto-apply, watch the form fill in step by step, then check the amber questions and submit yourself" width="100%"></a>

<p align="center"><sub>Real LazyForm screens, with a made-up person and company. <a href="docs/assets/walkthrough.mp4">Open the sharper video</a> (37 seconds, no sound)</sub></p>

## What you get

| Feature | What it does |
| --- | --- |
| **Auto-apply** | Fills each step and presses Next, until something needs you |
| **Careful matching** | Leaves a question to you when it isn't sure |
| **Written answers** | Drafts answers from your own resume and projects |
| **Company answers** | Helps with "Why do you want to work here?", using your own AI key |
| **A good memory** | Answer a new question once and it can fill it next time |

## Install

LazyForm isn't on the Chrome Web Store yet. Adding it yourself takes about two minutes.

1. **[Download LazyForm](dist/lazyform-extension.zip)** and unzip it into a folder you'll keep.
2. Open `chrome://extensions` and switch on **Developer mode**, top right.
3. Click **Load unpacked** and choose the unzipped folder.
4. Fill in your details on the page that opens, and add your resume.

<details>
<summary><b>Updating to a new version</b></summary>
<br>

Replace the files in that same folder, then press the reload button on the LazyForm card in `chrome://extensions`. Your details are kept. To be safe, use **Settings → Export backup** first.

</details>

## Use it

1. Open a job application.
2. Click the LazyForm icon, then **Start auto-apply**.
3. Check the answers and press Submit yourself.

| On the page | Meaning |
| --- | --- |
| 🟩 Green outline | Filled in |
| 🟧 Amber outline | Needs you |
| **?** on the icon | The application moved to a new site. Click the icon to allow it |

To fill only the page you're on, press <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>F</kbd>.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/flow-dark.svg">
  <img src="docs/assets/flow-light.svg" alt="LazyForm reads every question, matches your saved details, fills what it's sure of, and leaves the rest to you" width="100%">
</picture>

A small machine-learning model on your computer double-checks each match. In our own test on 1,664 real application questions, wrong answers fell from **8.7% to 1.7%** compared with the first version. It still makes mistakes, so check before you submit. [See how this was measured](docs/accuracy.md)

## Privacy

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/privacy-dark.svg">
  <img src="docs/assets/privacy-light.svg" alt="Your profile, resume, saved answers and AI key stay in your browser. Text goes to an AI service only if you switch that on with your own key." width="100%">
</picture>

- **No account and no tracking.** The people who make LazyForm never see your data.
- **AI is off** until you add your own key. Your name and contact details are taken out first, though the rules that do this can miss something.
- **It never** submits a form, ticks "I agree", or fills in ID, bank or card numbers.

[Privacy policy](PRIVACY.md) &nbsp;•&nbsp; [Security](SECURITY.md)

## Guides

| Guide | What's inside |
| --- | --- |
| [Using LazyForm](docs/using-lazyform.md) | Shortcuts, what it fills, permissions, known limits |
| [Written answers](docs/written-answers.md) | Drafts from your resume, AI services, what gets sent |
| [How it works](docs/how-it-works.md) | The parts, and how auto-apply decides |
| [Accuracy](docs/accuracy.md) | The numbers, the mistakes, how to repeat the test |
| [Development](docs/development.md) | Tests, project structure, making the video |

<br>

<div align="center">

<img src="extension/icons/icon128.png" width="48" alt="">

Made by [Yashsingh Chauhan](https://github.com/AIZEN-Hado) &nbsp;•&nbsp; [MIT License](LICENSE)

<sub>If LazyForm saved you an evening of typing, a ⭐ helps others find it.</sub>

</div>
