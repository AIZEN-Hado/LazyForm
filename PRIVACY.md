# LazyForm privacy policy

Last changed: 27 December 2026

LazyForm is a Chrome extension that fills job application forms with details you save in it. The people who make LazyForm don't receive any of your data. There is no LazyForm server, no account, no analytics and no advertising.

## What is stored, and where

Everything you enter stays in your own Chrome profile (`chrome.storage.local`), unencrypted:

- your profile: name, contact details, address, work history, education, skills, pay and work-permission answers, and diversity answers if you choose to fill them in
- your resume file and its text, and the text of your LinkedIn profile if you add it
- your notes, projects, drafted answers, saved answers and the companies you looked up
- your settings, and the API key of an AI service if you add one

## What LazyForm does on web pages

LazyForm reads the form on a page and writes your answers into it. It does this when you press its button or shortcut, or in a tab where you switched on auto-apply. The website can read a value as soon as it is filled in, even before you submit. LazyForm never presses Submit.

Only the site you are on, known job platforms and sites you approve in the popup get your details. Adverts and other frames on the page don't. LazyForm warns you before filling a page without a secure connection.

## What leaves your computer

Nothing, unless you do one of these:

| You | What is sent, and to whom |
| --- | --- |
| Press **Find my projects** | Your GitHub username, to GitHub |
| Press **Read this page** or **Read it** | A normal page request to the site you named, without your cookies |
| Connect an AI service and switch on **AI answers** | See below |

### AI answers

This is off until you switch it on, choose a service and add your own key. LazyForm then sends these directly from your browser to that service:

- the question, and what the company and the job post say
- your background: the text of your resume and LinkedIn profile, GitHub projects, websites you added, notes, skills, goal and a few answers you edited

It first removes your name, email, phone number, street address, links, birth date, family details and references. This is done with rules and can miss something, so check **See everything it gets about you** on the setup page. Your employers, schools and projects stay in and may identify you.

Your pay, visa, health, religion and diversity answers are never sent. If you've allowed LazyForm on all sites, it may also open the company's own website to read about it.

The service you choose handles this text under its own terms and privacy policy. Some, especially on free plans, keep it or train on it. If you use a model on your own computer, nothing leaves it.

Your API key is sent only to the service it belongs to. It is left out of backups. The rest of a backup file can be read by anyone who has it, so keep it private.

## Selling and sharing

Your data is not sold, not used for advertising or credit decisions, and not shared with anyone except as listed above. LazyForm's use of data follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Deleting your data

**Settings → Delete all my data** erases everything LazyForm has stored, stops auto-apply in every tab and gives back its access to sites. So does removing the extension. Text you already sent to an AI service has to be deleted there.

## Questions

Open an issue at [github.com/AIZEN-Hado/LazyForm](https://github.com/AIZEN-Hado/LazyForm/issues). Don't put personal details in it, because issues are public.
