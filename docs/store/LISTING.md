# Chrome Web Store listing

Everything to paste into the [developer dashboard](https://chrome.google.com/webstore/devconsole). A developer account costs $5 once. Nothing here has been submitted.

## Before you submit

1. Load the extension yourself and fill one real application with it.
2. Connect an AI service with your own key and read a few answers. This hasn't been tried with a real key yet.
3. Upload `dist/lazyform-extension.zip`.
4. Paste the texts below and add the pictures from this folder.
5. The first review can take longer than usual, because LazyForm can ask for access to all sites.

## Store listing

**Name:** LazyForm – Job Application Autofill

**Summary** (comes from the manifest):

> Fill job applications in one click, or step by step. Your details stay on your device unless you connect an AI.

**Category:** Workflow & Planning **Language:** English

**Description:**

```text
Typing the same name, email, work history and "Are you authorized to work?" answer into every job site gets old. Save your details once, and LazyForm fills them in.

FILL A FORM
Press the LazyForm button or Alt+Shift+F. It reads each question, works out what it asks, and fills in your answer. Green means filled. Amber means it needs you.

AUTO-APPLY
Switch it on in one tab and LazyForm fills each step and presses Next for you. It stops when a question needs you. It never presses Submit.

WRITTEN ANSWERS
"What was your biggest challenge?" gets a draft made from your own resume and projects, on your computer. You read every draft before it goes.

QUESTIONS ABOUT THE COMPANY
Paste a job link to see which parts of your experience match. If you want, connect an AI service with your own API key to write answers to "Why do you want to work here?". LazyForm doesn't include a key, and the service may charge you.

WHAT IT WON'T DO
- Submit a form
- Tick "I agree" or "I certify" boxes
- Fill in ID, bank or card numbers
- Overwrite what you typed

PRIVACY
There is no LazyForm server, no account and no tracking. Your details stay in your browser. If you connect an AI service, the text of your resume and projects goes to that service, with your contact details taken out first. This is off until you switch it on.

LazyForm makes mistakes. Check your answers before you submit.

Free and open source: https://github.com/AIZEN-Hado/LazyForm
```

**Pictures** (1280 × 800): `1-fill.png`, `2-setup.png`, `3-story.png`, `4-company.png`, `5-ai.png`. **Icon:** `extension/icons/icon128.png`

**Privacy policy link:** `https://github.com/AIZEN-Hado/LazyForm/blob/main/PRIVACY.md`

## Privacy tab

**Single purpose:**

> Fill in job application forms with details and answers the user has saved.

**Why each permission is needed:**

| Permission | Text to paste |
| --- | --- |
| `storage` | Keeps the user's profile, resume, saved answers and settings on their device. |
| `activeTab` | Reads and fills the form in the current tab when the user clicks the button or uses the shortcut. |
| `scripting` | Adds the form-filling script to the tab the user asked to fill. |
| Host access (optional) | Asked for only when needed, never at install, and only for https sites (plus this computer, for people who run their own AI model). Access to all https sites lets auto-apply keep filling when an application moves to another page or job platform, and runs only in the tab where the user switched it on. Access to a single site is used to read a job post or portfolio the user links to, or to reach the AI service the user chose. |

**Remote code:** No. All code, including the machine-learning model and PDF.js, is in the package.

**Data use.** Google counts data as collected when it leaves the device, even if it goes to a service the user picked. The careful choice is to tick:

- Personally identifiable information (the resume text can identify the user even without contact details)
- Website content (the job post is sent with the question)
- Authentication information (the user's own API key is sent to its service)

Then tick all three statements: not sold, not used for anything unrelated, not used for credit decisions. Read each one and tick it only if you agree that it's true.
