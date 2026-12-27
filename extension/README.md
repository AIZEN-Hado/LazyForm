# LazyForm – Job Application Autofill

Save your details once, then fill job application forms in one click. Works on Greenhouse, Lever, Ashby, Workday-style pages, company career sites and most other web forms. It **never submits** anything — you always review and click Submit yourself.

## Install (2 minutes)

1. Unzip `lazyform-extension.zip` into a folder you'll keep (e.g. `Documents/LazyForm`).
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (top-right switch).
4. Click **Load unpacked** and pick the unzipped folder (the one containing `manifest.json`).
5. The setup page opens automatically. Pin the ⚡ LazyForm icon from the puzzle-piece menu so it's always visible.

## Set up your profile

Fill in the sections on the setup page — personal details, address, links, current role and salary, work experience, education, skills, cover letter, work-eligibility answers, optional diversity questions, and your resume file. Everything autosaves.

**Your story** drafts answers to questions like "What was your biggest challenge?". It reads your resume, your public GitHub projects and anything you type, and trains a small neural network on them in your browser. Edit the drafts so they sound like you.

**Company answers** reads a job post or company website you link to and shows where your story matches. If you switch on AI answers and add your own API key (OpenAI, Claude, Gemini, OpenRouter, Groq and others, or a model on your computer), it also writes answers to questions like "Why do you want to work here?". It's off by default.

**Saved answers** is for any other question ("Favourite project?"). LazyForm matches them to similar wording on new forms.

## Fill applications

**Auto-apply mode (recommended for career sites)**
Open the job's application page, click the ⚡ icon → **Start auto-apply** (or press Alt+Shift+Y if that shortcut is set). The first time, Chrome asks permission for LazyForm to work on the sites you open — that's what lets it keep going from page to page.

From then on, in that tab only, it fills by itself:
- every section and every step. When nothing on a step needs you, it counts down a few seconds and presses **Next** or **Save and continue**. Press **Stay here** to keep the step open, or go back to it any time,
- extra blocks that appear (e.g. after "Add another"),
- the next page of the application, and hand-offs to job platforms like Workday, Greenhouse, Lever, Ashby, SmartRecruiters, iCIMS, Taleo, SuccessFactors and others.

If the application moves to a site it doesn't recognise, it pauses and shows **?** on its icon. Click the icon to see the site's name and press **Fill on this site too**. It doesn't run on pages without https. A small bar in the bottom-left shows it's on and how much it filled. Press **Stop** there or in the popup; closing the tab or 3 hours without activity also stops it. It never touches other tabs, never changes something you've edited, and never submits.

**Just this page**
Click the ⚡ icon → **Fill this page once**, or press **Alt+Shift+F**.

**What you'll see**
- **Green outline** – filled by LazyForm.
- **Dashed amber outline** – needs you: consent boxes, unrecognised required questions, dropdowns it couldn't match.
- Answer the leftovers yourself, then click **Save my new answers** in the popup — next time those questions fill automatically.

Several jobs or degrees? Add them in order (most recent first). When a form has multiple job or education blocks, the 1st block gets your 1st entry, the 2nd your 2nd, and so on.

## What it fills

Names, email, phone, address, city/state/country, LinkedIn/GitHub/portfolio, current title & company, years of experience (including range dropdowns like “5–10 years”), notice period, start date, current/expected salary, work authorisation and sponsorship (worked out per country if you list where you can work), “have you worked here before?”, non-compete, relatives, citizenship, relocation, 18+, school/degree/major/GPA/graduation date, skills, summary, cover letter, “how did you hear about us”, EEO answers (only if you set them), your resume file, and any saved custom answers. It handles plain inputs, dropdowns, radio buttons, checkboxes, searchable comboboxes, Workday-style listboxes and forms embedded in iframes.

## What it deliberately doesn't do

- Submit forms. Auto-apply presses Next, never Submit or Apply. If a site uses “Continue” on its very last step without showing a Submit button, that press could send the form.
- Press Next while a required question, consent box or amber field is open.
- Press Next before you've clicked into each drafted answer.
- Draft an answer to a question that says not to use AI, or about something your story doesn't mention.
- Tick consent / terms / “I certify” boxes — you should read those.
- Overwrite fields that already have something in them (switchable in Settings).
- Fill hidden or invisible fields (a known trick to harvest autofill data).
- Fill a form that another site placed inside the page, unless it's a known job platform or you approve it in the popup.
- Fill a page without a secure connection, unless you press **Fill anyway**.
- Fill or remember sensitive numbers: government IDs (PAN, Aadhaar, SSN, passport), bank, card or tax details, passwords.
- Reuse a saved answer that names one company on another company's form.
- Solve CAPTCHAs or type passwords.

## Privacy

All data — profile, resume, saved answers — lives only in this browser's extension storage (`chrome.storage.local`). LazyForm has no server and no analytics, and never uploads your resume file. It goes online only when you press **Find my projects** (sends your GitHub username to GitHub), press **Read this page** or **Read it** (opens that site), or switch on **AI answers**. AI answers send the question, what the company says about itself, and your background (the text of your resume and LinkedIn profile, GitHub projects, websites, notes and skills) to the AI service you chose. Your name, email, phone, street address, links and birth date are taken out first. It may also open the company's website if you've allowed access to all sites. It only touches a page when you click Fill / press the shortcut, or in the one tab where you switched auto-apply mode on. **Settings → Export backup** saves a JSON copy without your AI key; **Delete all my data** wipes it.

### Permissions explained

| Permission | Why |
| --- | --- |
| `storage` | Keep your profile on this device |
| `activeTab` + `scripting` | Fill the current tab only when you click the icon or use the shortcut |
| Optional: access to sites you open | Only for auto-apply mode, so it can keep filling after the page changes. It still only runs in the tab where you switched it on. Settings → “Allow auto-apply mode” off removes the permission. |
| Optional: your AI service | Asked when you press **Connect** under AI answers. For that service only |
| Optional: one site | Asked when you press **Read this page** or **Read it** |

## Known limits

- Very custom widgets (drag-and-drop date pickers, rich-text editors, some Workday dropdowns) may need a manual pick — they're flagged in amber.
- Location boxes that require choosing a suggestion: LazyForm types your city; select the suggestion if one appears.
- Chrome blocks all extensions on `chrome://` pages and the Chrome Web Store.
- Your resume must be 5 MB or smaller.
- Dates split over month, day and year boxes are filled. If a box doesn't accept the value it turns amber. Tested on a copy of Workday's layout, not on a live Workday form.
- Your data is stored unencrypted in Chrome's profile folder; on a shared computer, use your own Chrome profile.

## Files

```
manifest.json        MV3 manifest
background.js        shortcuts + auto-apply sessions
popup.html / popup/  toolbar popup
options.html / options/  profile setup page
content/filler.js    detection, matching and filling engine
content/matcher.js   runs the on-device question model
content/model.js     trained weights (generated by ml/train.py)
content/facts.js     answers that depend on the company or country
content/session.js   auto-apply mode (on-page bar, follows steps, presses Next)
story/               reads your material, trains, drafts answers
story/company.js     reads job posts and company sites, matches them to your story
story/background.js  everything you've given it as one text, without contact details
story/ai.js          asks your AI service and checks what comes back
lib/providers.js     the AI services and how to reach them
lib/web.js           the only file that goes online
vendor/              PDF.js (see THIRD_PARTY.md)
lib/run.js           shared injection helpers
lib/gate.js          decides which page may receive your details
lib/backup.js        checks an imported backup value by value
```
