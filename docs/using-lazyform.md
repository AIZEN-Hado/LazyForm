# Using LazyForm

[← Back to the README](../README.md)

## Set up your profile

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/setup-dark.png">
  <img src="assets/setup-light.png" alt="The profile setup page" width="100%">
</picture>

Fill in what you want used and drop in your resume. It saves as you type.

## Fill a form

<img src="assets/popup-off.png" alt="Popup with auto-apply off" width="40%"> &nbsp; <img src="assets/popup-on.png" alt="Popup with auto-apply on" width="40%">

| You want to | Do this | Shortcut |
| --- | --- | --- |
| Fill every step and page | Click the icon, then **Start auto-apply** | <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Y</kbd> |
| Fill just this page | Click the icon, then **Fill this page once** | <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> |
| Keep a step open | Press **Stay here** in the bar | |
| Stop | Press **Stop** in the bar or popup, or close the tab | <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Y</kbd> |
| Remember a new answer | Type it, click the icon, then **Save my new answers** | |

If an application moves to a site LazyForm doesn't know, its icon shows **?**. Click it to see the site's name and allow it.

## What it fills

Name, email, phone, address, LinkedIn / GitHub / portfolio, current role, years of experience, notice period, start date, salary, work authorization, sponsorship, relocation, education, skills, summary, cover letter, diversity questions (only if you set them), your resume file, multiple jobs and degrees, and any answers you've saved.

## What it never does

- Submit forms
- Tick consent or "I certify" boxes
- Fill hidden trap fields
- Fill or remember ID, bank or card numbers
- Reuse an answer that names one company on another company's form.

## Permissions and what goes online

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
| Switch on **AI answers** (off by default) | The question and your background go to the service you chose, [as listed here](written-answers.md#answers-about-the-company). If you've allowed access to all sites for auto-apply, it may also open the company's own website |

**Backups:** *Settings → Export backup* saves a JSON copy of your profile. Keep it private: it contains your personal details. Your AI key is left out. *Import backup* restores it on a new computer.

**Security:** [SECURITY.md](../SECURITY.md) lists what LazyForm defends against, what it can't, and how to report a problem.

## Known limits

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
