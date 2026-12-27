// End-to-end test: loads the real extension in Chromium and fills synthetic forms.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'tests', 'out');
const EXT_SRC = path.join(ROOT, 'extension');
const EXT = path.join(OUT, 'ext-under-test');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(EXT_SRC, EXT, { recursive: true });
// Test-only: grant site access up front, since a headless run can't click the toolbar icon (activeTab).
const mf = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json')));
mf.host_permissions = ['<all_urls>'];
mf.version_name = 'test';
fs.writeFileSync(path.join(EXT, 'manifest.json'), JSON.stringify(mf, null, 2));

const servers = [8901, 8902].map((p) =>
  spawn('python3', ['-m', 'http.server', String(p), '--bind', '127.0.0.1', '-d', path.join(ROOT, 'tests', 'fixtures')], { stdio: 'ignore' }));
await new Promise((r) => setTimeout(r, 800));

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const PROFILE = {
  firstName: 'Priya', lastName: 'Sharma', email: 'priya.sharma@example.com', phone: '+91 98765 43210', phoneCountryCode: '+91',
  city: 'Bengaluru', state: 'Karnataka', country: 'India', postalCode: '560001', street: '12 MG Road',
  linkedin: 'https://linkedin.com/in/priya-example', github: 'https://github.com/priya-example', portfolio: 'https://priya.example.com',
  yearsExperience: '6', noticePeriod: '30 days', availableStartDate: '2026-12-01', expectedSalary: '35,00,000 INR',
  authorizedToWork: 'Yes', requireSponsorship: 'No', willingToRelocate: 'Yes', over18: 'Yes',
  gender: 'Female', hispanic: 'No', veteran: 'I am not a protected veteran', disability: 'No, I do not have a disability',
  summary: 'Backend engineer with 6 years building payments systems.', coverLetter: 'Dear hiring team, I am excited to apply…',
  skills: 'Go, Python, PostgreSQL, Kafka',
  experience: [{ title: 'Senior Software Engineer', company: 'Example Payments', startDate: '2022-03' }],
  education: [{ school: 'Example Institute of Technology', degree: "Bachelor's Degree", fieldOfStudy: 'Computer Science', endDate: '2019-06' }],
  customQA: [{ question: 'Why do you want to work at Acme?', answer: 'Acme builds the tools I use daily and I want to help scale them.' }],
};

const userData = path.join(OUT, 'profile-dir');
const ctx = await chromium.launchPersistentContext(userData, {
  channel: 'chromium', headless: true,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  viewport: { width: 1200, height: 900 },
});

try {
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = new URL(sw.url()).host;
  check('Extension loads and service worker starts', !!extId, extId);

  // ------------------------------------------------------------ options page
  await new Promise((r) => setTimeout(r, 800));
  let options = ctx.pages().find((p) => p.url().includes('options.html'));
  check('Setup page opens automatically on first install', !!options);
  if (!options) { options = await ctx.newPage(); await options.goto(`chrome-extension://${extId}/options.html`); }
  await options.waitForSelector('#f-firstName');
  await options.fill('#f-firstName', 'Priya');
  await options.fill('#f-email', 'priya.sharma@example.com');
  await options.waitForFunction(() => document.querySelector('#save-state').textContent.includes('saved'));
  let stored = await sw.evaluate(() => chrome.storage.local.get('profile'));
  check('Typing on setup page autosaves', stored.profile?.firstName === 'Priya' && stored.profile?.email === 'priya.sharma@example.com');

  const resumePath = path.join(OUT, 'Priya_Sharma_Resume.pdf');
  fs.writeFileSync(resumePath, '%PDF-1.4\n% synthetic test resume\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  await options.setInputFiles('#resume-file', resumePath);
  await options.waitForFunction(() => document.querySelector('.drop .name')?.textContent.includes('Priya_Sharma'));
  stored = await sw.evaluate(() => chrome.storage.local.get('resume'));
  check('Resume upload is stored', stored.resume?.name === 'Priya_Sharma_Resume.pdf' && stored.resume.dataUrl.startsWith('data:'));

  // load the rest of the synthetic profile, then reload the page to prove it renders saved data
  await sw.evaluate((p) => chrome.storage.local.set({ profile: p }), PROFILE);
  await options.reload();
  await options.waitForSelector('#f-firstName');
  check('Setup page shows saved profile after reload', (await options.inputValue('#f-lastName')) === 'Sharma' && (await options.inputValue('#f-experience0-company')) === 'Example Payments');
  check('Completeness meter updates', (await options.textContent('#meter-pct')) === '100%', await options.textContent('#meter-pct'));
  await options.screenshot({ path: path.join(OUT, 'options.png'), fullPage: false });
  await options.setViewportSize({ width: 390, height: 844 });
  await options.waitForTimeout(300);
  const overflow = await options.evaluate(() => {
    const W = window.innerWidth;
    if (document.documentElement.scrollWidth <= W) return '';
    return [...document.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > W + 1).slice(0, 6).map((e) => e.tagName + '.' + e.className).join(' ');
  });
  check('Setup page fits a phone-width window (no sideways scroll)', !overflow, overflow);
  await options.setViewportSize({ width: 1200, height: 900 });

  // ------------------------------------------------------------ helpers
  async function openForm(url) {
    const page = await ctx.newPage();
    await page.goto(url);
    await page.waitForLoadState('networkidle');
    const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, url);
    return { page, tabId };
  }
  async function fillViaPopup(tabId, shot) {
    const popup = await ctx.newPage();
    await popup.setViewportSize({ width: 360, height: 600 });
    await popup.goto(`chrome-extension://${extId}/popup.html?tabId=${tabId}`);
    await popup.waitForSelector('#fill');
    await popup.waitForFunction(() => !document.querySelector('.status')?.textContent.includes('Checking'));
    const status = await popup.textContent('.status');
    await popup.click('#fill');
    await popup.waitForSelector('.summary', { timeout: 20000 });
    if (shot) await popup.screenshot({ path: path.join(OUT, shot) });
    const filled = Number(await popup.textContent('.stat.ok b'));
    const needs = Number(await popup.textContent('.stat.warn b'));
    return { popup, filled, needs, status };
  }

  // ------------------------------------------------------------ Greenhouse-style
  {
    const { page, tabId } = await openForm('http://127.0.0.1:8901/greenhouse.html');
    const r = await fillViaPopup(tabId, 'popup-greenhouse.png');
    check('Popup detects fields before filling', /field.*match your profile/.test(r.status), r.status.trim());
    const v = async (s) => page.inputValue(s);
    check('GH: first/last/email/phone', (await v('#first_name')) === 'Priya' && (await v('#last_name')) === 'Sharma' && (await v('#email')) === PROFILE.email && (await v('#phone')) === PROFILE.phone);
    check('GH: location', (await v('#job_application_location')).startsWith('Bengaluru'), await v('#job_application_location'));
    check('GH: LinkedIn + website', (await v('#q1')) === PROFILE.linkedin && (await v('#q2')) === PROFILE.portfolio, `${await v('#q1')} | ${await v('#q2')}`);
    check('GH: work authorisation Yes / sponsorship No', (await v('#q3')) === '1' && (await v('#q4')) === '0');
    check('GH: saved custom answer used for "Why Acme?"', (await v('#q5')) === PROFILE.customQA[0].answer);
    check('GH: current company from experience', (await v('#q7')) === 'Example Payments');
    check('GH: expected salary', (await v('#q8')) === PROFILE.expectedSalary);
    check('GH: EEO selects', (await v('#gender')) === '2' && (await v('#hispanic')) === 'No' && (await v('#veteran')) === '1' && (await v('#disability')) === '2',
      [await v('#gender'), await v('#hispanic'), await v('#veteran'), await v('#disability')].join(','));
    const fileName = await page.evaluate(() => document.querySelector('#resume').files[0]?.name);
    check('GH: resume attached to file input', fileName === 'Priya_Sharma_Resume.pdf', String(fileName));
    check('GH: consent checkbox left for the user', !(await page.isChecked('#consent')));
    check('GH: hidden trap fields are NOT filled', (await v('#trap1')) === '' && (await v('#trap2')) === '');
    check('GH: unknown question left blank', (await v('#q6')) === '');
    check('GH: form NOT submitted', !(await page.evaluate(() => window.__submitted)));
    check('GH: on-page summary panel shown', await page.evaluate(() => !!document.getElementById('lazyform-panel-host')));
    await page.screenshot({ path: path.join(OUT, 'page-greenhouse.png'), fullPage: true });

    // learn a new answer from the page
    await page.fill('#q6', 'Go');
    await r.popup.click('text=Save my new answers');
    await r.popup.waitForSelector('.cap li');
    const capText = await r.popup.textContent('.cap');
    check('Capture finds the answer the user typed', /favourite programming language/i.test(capText) && capText.includes('Go'), capText.slice(0, 80));
    await r.popup.click('text=Save selected');
    await r.popup.waitForSelector('text=Saved');
    const qa = (await sw.evaluate(() => chrome.storage.local.get('profile'))).profile.customQA;
    check('Captured answer saved to profile', qa.some((q) => /favourite programming/i.test(q.question) && q.answer === 'Go'));
    await r.popup.close();

    // fresh page: the new saved answer is reused
    const again = await openForm('http://127.0.0.1:8901/greenhouse.html?second');
    const r2 = await fillViaPopup(again.tabId);
    check('Saved answer reused on next application', (await again.page.inputValue('#q6')) === 'Go');
    // already-filled fields are not overwritten
    await again.page.fill('#first_name', 'Manual');
    const r3 = await fillViaPopup(again.tabId);
    check('Does not overwrite what the user typed', (await again.page.inputValue('#first_name')) === 'Manual');
    await r2.popup.close(); await r3.popup.close(); await again.page.close();
    await page.close();
  }

  // ------------------------------------------------------------ Lever-style (no <label for>)
  {
    const { page, tabId } = await openForm('http://127.0.0.1:8901/lever.html');
    const r = await fillViaPopup(tabId, 'popup-lever.png');
    const v = (n) => page.inputValue(`[name="${n}"]`);
    check('Lever: full name from unlinked label', (await v('name')) === 'Priya Sharma', await v('name'));
    check('Lever: email/phone/org', (await v('email')) === PROFILE.email && (await v('phone')) === PROFILE.phone && (await v('org')) === 'Example Payments');
    check('Lever: LinkedIn / GitHub / Portfolio', (await v('urls[LinkedIn]')) === PROFILE.linkedin && (await v('urls[GitHub]')) === PROFILE.github && (await v('urls[Portfolio]')) === PROFILE.portfolio);
    check('Lever: years-of-experience range select (6 → 5-10)', (await v('cards[exp]')) === '5-10 years', await v('cards[exp]'));
    check('Lever: relocation radio Yes', await page.isChecked('input[name="cards[reloc]"][value="yes"]'));
    check('Lever: notice period', (await v('cards[notice]')) === '30 days');
    check('Lever: country select (India)', (await v('cards[country]')) === 'IN');
    check('Lever: gender radio Female (not "Male")', await page.isChecked('input[name="eeo[gender]"][value="Female"]'));
    await page.screenshot({ path: path.join(OUT, 'page-lever.png'), fullPage: true });
    await r.popup.close(); await page.close();
  }

  // ------------------------------------------------------------ React app with custom dropdowns
  {
    const { page, tabId } = await openForm('http://127.0.0.1:8901/react.html');
    const r = await fillViaPopup(tabId, 'popup-react.png');
    const state = JSON.parse(await page.textContent('#state'));
    check('React: controlled inputs update app state', state.firstName === 'Priya' && state.lastName === 'Sharma' && state.email === PROFILE.email && state.phone === PROFILE.phone, JSON.stringify(state));
    check('React: date input', state.start === '2026-12-01', state.start);
    check('React: "years" range select (6 → 5 or more)', state.exp === 'c', state.exp);
    check('React: authorised radio', state.auth === 'Yes');
    check('React: searchable combobox picks India', state.country === 'India', state.country);
    check('React: Workday-style listbox button picks Bachelor\'s', state.degree === "Bachelor's Degree", state.degree);
    check('React: form NOT submitted', !(await page.evaluate(() => window.__submitted)));
    await page.screenshot({ path: path.join(OUT, 'page-react.png'), fullPage: true });
    await r.popup.close(); await page.close();
  }

  // ------------------------------------------------------------ dates split over separate boxes
  {
    const saved = (await sw.evaluate(() => chrome.storage.local.get('profile'))).profile;
    await sw.evaluate((p) => chrome.storage.local.set({ profile: p }), { ...saved, dateOfBirth: '1998-07-09', availableStartDate: '2026-12-15',
      experience: [{ title: 'Senior Software Engineer', company: 'Example Payments', startDate: '2022-03' }, { title: 'Software Engineer', company: 'Old Shop', startDate: '2019-11', endDate: '2022-02' }],
      education: [{ ...saved.education[0], startDate: '2015-08' }] });
    const { page, tabId } = await openForm('http://127.0.0.1:8901/dates.html');
    const r = await fillViaPopup(tabId, 'popup-dates.png');
    const v = async (...ids) => (await Promise.all(ids.map((i) => page.inputValue('#' + i)))).map((x) => (/^\d+$/.test(x) ? Number(x) : x)).join('/');
    const amber = (id) => page.evaluate((i) => document.getElementById(i).dataset.lazyform === 'review', id);
    const is = async (name, want, ...ids) => { const got = await v(...ids); check(name, got === want, got); };
    await is('Dates: month and year boxes of the current job', '3/2022', 's1m', 's1y');
    await is('Dates: the current job gets no end date', '/', 'e1m', 'e1y');
    await is('Dates: the second job gets its own start and end', '11/2019/2/2022', 's2m', 's2y', 'e2m', 'e2y');
    await is('Dates: education that asks only for years', '2015/2019', 'fy', 'ly');
    await is('Dates: month, day and year boxes that keep their own copy of the value', '12/15/2026', 'am', 'ad', 'ay');
    check('Dates: three dropdowns, picked by month name and not by position', (await page.evaluate(() => ['bd', 'bm', 'by'].map((i) => document.getElementById(i).selectedOptions[0].text).join(' '))) === '9 July 1998', await v('bd', 'bm', 'by'));
    await is('Dates: a month dropdown next to a year box', 'JUN/2019', 'gm', 'gy');
    await is('Dates: “total experience: years, months” is not a date', '/', 'xy', 'xm');
    check('Dates: boxes that refuse the value are marked, not called filled', (await v('nm', 'ny')) === '/' && (await amber('nm')), await v('nm', 'ny'));
    check('Dates: a signature date is left for the user', (await v('sm', 'sd', 'sy')) === '//' && (await amber('sm')), await v('sm', 'sd', 'sy'));
    await page.screenshot({ path: path.join(OUT, 'page-dates.png'), fullPage: true });
    await r.popup.close(); await page.close();

    // Only the month is known, and the form wants a day too. A date the user has begun is left alone
    await sw.evaluate((p) => chrome.storage.local.set({ profile: p }), { ...saved, availableStartDate: '2026-12', dateOfBirth: '1998-07-09' });
    const two = await openForm('http://127.0.0.1:8901/dates.html?again');
    await two.page.selectOption('#by', '2001');
    const r2 = await fillViaPopup(two.tabId);
    const got = await two.page.evaluate(() => ['am', 'ad', 'ay', 'bd', 'bm', 'by'].map((i) => document.getElementById(i).value).join('/'));
    check('Dates: a missing day becomes the 1st and is marked, and a date the user began is left alone', got === '12/01/2026///2001' && await two.page.evaluate(() => document.getElementById('am').dataset.lazyform === 'review'), got);
    await sw.evaluate((p) => chrome.storage.local.set({ profile: p }), saved);
    await r2.popup.close(); await two.page.close();
  }

  // ------------------------------------------------------------ questions whose keywords mislead
  {
    const { page, tabId } = await openForm('http://127.0.0.1:8901/tricky.html');
    const r = await fillViaPopup(tabId, 'popup-tricky.png');
    const v = (s) => page.inputValue(s);
    const amber = (s) => page.evaluate((q) => document.querySelector(q).dataset.lazyform === 'review', s);
    check('Tricky: "authorized without sponsorship?" is Yes, "need sponsorship?" is No', (await v('#t1')) === '1' && (await v('#t2')) === '0', `${await v('#t1')} | ${await v('#t2')}`);
    check('Tricky: email-marketing question does not get the email address', (await v('#t3')) === '' && (await amber('#t3')), await v('#t3'));
    check('Tricky: "state-of-the-art" does not get the state', (await v('#t4')) === '', await v('#t4'));
    check('Tricky: years of one skill does not get total years', (await v('#t5')) === '' && (await v('#t9')) === '6', `${await v('#t5')} | ${await v('#t9')}`);
    check('Tricky: pay and work-permission wording the rules miss is left for the user', (await v('#t6')) === '' && (await amber('#t6')) && (await v('#t7')) === '' && (await amber('#t7')));
    check('Tricky: "do you require a work permit?" does not get the "authorized to work" Yes', (await v('#t12')) === '' && (await amber('#t12')), await v('#t12'));
    check('Tricky: plain fields still fill', (await v('#t10')) === PROFILE.email);
    check('Tricky: form NOT submitted', !(await page.evaluate(() => window.__submitted)));
    await page.screenshot({ path: path.join(OUT, 'page-tricky.png'), fullPage: true });
    await r.popup.close(); await page.close();

    // Half the facts are not enough to answer a question about both
    const saved = (await sw.evaluate(() => chrome.storage.local.get('profile'))).profile;
    await sw.evaluate((p) => chrome.storage.local.set({ profile: p }), { ...saved, requireSponsorship: '' });
    const half = await openForm('http://127.0.0.1:8901/tricky.html?half');
    const r2 = await fillViaPopup(half.tabId);
    check('Tricky: "without sponsorship?" is left for the user when the profile has only half the answer',
      (await half.page.inputValue('#t1')) === '' && await half.page.evaluate(() => document.querySelector('#t1').dataset.lazyform === 'review'));
    await sw.evaluate((p) => chrome.storage.local.set({ profile: p }), saved);
    await r2.popup.close(); await half.page.close();
  }

  // ------------------------------------------------------------ answers that depend on the company or country
  {
    const saved = (await sw.evaluate(() => chrome.storage.local.get('profile'))).profile;
    const YN = ['Yes', 'No'];
    // Builds one dropdown per question on a page for a job at Globex, fills it, returns what was picked
    const ask = async (profile, questions, jobLocation = '') => {
      await sw.evaluate((p) => chrome.storage.local.set({ profile: p }), { ...PROFILE, customQA: [], ...profile });
      const { page, tabId } = await openForm(`http://127.0.0.1:8901/company.html?${Math.random()}`);
      await page.evaluate(({ qs, loc }) => {
        if (loc) document.querySelector('h1').insertAdjacentHTML('afterend', `<div class="job__location">${loc}</div>`);
        qs.forEach(([q, options], i) => {
          const f = document.createElement('div');
          f.append(Object.assign(document.createElement('label'), { textContent: q, htmlFor: 'q' + i }));
          const sel = Object.assign(document.createElement('select'), { id: 'q' + i });
          ['Select...', ...options].forEach((o, j) => sel.append(new Option(o, j ? String(j) : '')));
          f.append(sel);
          document.querySelector('form').append(f);
        });
      }, { qs: questions.map((q) => (Array.isArray(q) ? q : [q, YN])), loc: jobLocation });
      const r = await fillViaPopup(tabId);
      const got = await page.$$eval('select', (els) => els.map((e) => (e.selectedIndex ? e.options[e.selectedIndex].text : '')));
      await r.popup.close(); await page.close();
      return got;
    };
    const expect = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));

    const WORKED = [
      'Have you ever worked at Globex?', 'Have you previously been employed by Globex, Inc. in any capacity?', 'Have you worked here before?',
      'Are you a current or former employee of Globex?', 'Have you ever worked for Globex or any of its affiliates?',
    ];
    expect('Company: never had a job → No to every “worked here before?”', await ask({ experience: [], workHistoryComplete: 'Yes' }, WORKED), ['No', 'No', 'No', 'No', 'No']);
    expect('Company: worked elsewhere → No, but affiliates are left for the user', await ask({ workHistoryComplete: 'Yes' }, WORKED), ['No', 'No', 'No', 'No', '']);
    expect('Company: worked there → Yes', await ask({ workHistoryComplete: 'Yes', experience: [{ title: 'Analyst', company: 'Globex Inc.', startDate: '2019-01', endDate: '2020-01' }] },
      ['Have you ever worked at Globex?', 'Are you currently employed by Globex?', 'Have you worked for Globex in the last 12 months?', WORKED[2]]), ['Yes', 'No', '', '']);
    expect('Company: work history not confirmed as complete → left for the user', await ask({}, WORKED), ['', '', '', '', '']);
    expect('Company: look-alike questions are not answered', await ask({ workHistoryComplete: 'Yes' }, [
      'Have you ever worked for a Big 4 firm?', 'Have you worked with Salesforce?', 'Have you ever worked for the U.S. government?', 'Do you have experience working at a startup?', 'Have you ever worked for Globex or Example Payments?',
      'If you previously worked at Globex, may we contact your manager?', 'Have you worked at Initech before?']), ['', '', '', '', '', '', '']);

    const RIGHTS = [
      'Are you legally authorized to work in the United States?', 'Will you require sponsorship to work in the U.S.?', 'Are you authorized to work in Canada without sponsorship?',
      'Are you legally authorized to work in India?', 'Will you now or in the future require visa sponsorship to work in India?', 'Are you authorized to work in the UK or India?',
    ];
    expect('Country: job outside your countries → not authorized, needs sponsorship', await ask({ workCountries: 'India' }, RIGHTS), ['No', 'Yes', 'No', 'Yes', 'No', '']);
    const HERE = ['Are you authorized to work in the country where this job is located?', 'Will you now or in the future require visa sponsorship (e.g. H-1B for the US)?'];
    expect('Country: read from the job location when the question doesn’t name one', await ask({ workCountries: 'India' }, HERE, 'Toronto, Canada'), ['No', 'Yes']);
    expect('Country: unknown → your saved answers', await ask({ workCountries: 'India' }, HERE), ['Yes', 'No']);
    expect('Country: no list saved → works as before', await ask({}, RIGHTS), ['Yes', 'No', 'Yes', 'Yes', 'No', 'Yes']);
    expect('Citizenship yes / no', await ask({ nationality: 'Indian' }, ['Are you a U.S. citizen?', 'Are you a citizen of India?', 'Are you a U.S. citizen or permanent resident?']), ['No', 'Yes', '']);

    const ASIAN = ['Black or African American', 'East Asian', 'South Asian', 'Middle Eastern', 'White', 'I prefer not to say'];
    expect('Ethnicity: several Asian groups → never guesses', await ask({ race: 'Asian' }, [['Race/Ethnicity', ASIAN]]), ['']);
    expect('Ethnicity: uses your specific group, and falls back to the broad one', await ask({ race: 'Asian', ethnicityDetail: 'South Asian' },
      [['Race/Ethnicity', ASIAN], ['Race', ['White (Not Hispanic or Latino)', 'Asian (Not Hispanic or Latino)', 'Decline to self-identify']], ['Ethnicity', ['Hispanic or Latino', 'Not Hispanic or Latino']]]),
      ['South Asian', 'Asian (Not Hispanic or Latino)', 'Not Hispanic or Latino']);
    expect('Agreements, relatives and other yes / no answers', await ask({ nonCompete: 'No', existingAgreement: 'No', relativesAtCompany: 'No', sexualOrientation: 'Decline to self-identify' }, [
      'Are you currently subject to any non-compete or non-solicitation agreement?', 'Do you have an existing contract or offer with Globex?', 'Do you have any relatives currently employed with Globex?',
      ['What is your sexual orientation?', ['Heterosexual', 'Gay', 'I prefer not to answer']]]), ['No', 'No', 'No', 'I prefer not to answer']);
    expect('Zero experience: picks the lowest bracket', await ask({ experience: [], yearsExperience: '', workHistoryComplete: 'Yes' }, [
      ['Total years of professional experience', ['No experience', '1-3 years', '4+ years']], ['Years of work experience', ['Less than 1 year', '1-3 years']]]), ['No experience', 'Less than 1 year']);
    await sw.evaluate((p) => chrome.storage.local.set({ profile: p }), saved);
  }

  // ------------------------------------------------------------ cross-origin iframe embed
  {
    const { page, tabId } = await openForm('http://127.0.0.1:8901/iframe.html');
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html?tabId=${tabId}`);
    await popup.click('#fill');
    await popup.waitForSelector('.host');
    const frame = page.frames().find((f) => f.url().includes(':8902/'));
    check('Iframe: a form from another site waits, and the popup names the site', (await frame.inputValue('#email')) === '' && (await popup.textContent('.host')) === '127.0.0.1:8902');
    await popup.click('text=Fill that form too');
    await popup.waitForSelector('.summary');
    check('Iframe: fills a cross-origin embedded form once approved', (await frame.inputValue('#email')) === PROFILE.email && (await frame.inputValue('#first_name')) === 'Priya');
    await popup.close(); await page.close();
  }

  // ------------------------------------------------------------ restricted page
  {
    const popup = await ctx.newPage();
    const tabId = await sw.evaluate(async () => (await chrome.tabs.create({ url: 'chrome://version' })).id);
    await popup.goto(`chrome-extension://${extId}/popup.html?tabId=${tabId}`);
    await popup.waitForSelector('.err', { timeout: 8000 }).catch(() => {});
    check('Restricted page shows a clear message', (await popup.textContent('#view')).includes('Can’t fill this page'));
    await popup.close();
  }

  // ------------------------------------------------------------ service-worker restart
  {
    const before = await sw.evaluate(() => chrome.storage.local.get('profile'));
    check('Data persists in storage (worker-independent)', before.profile?.email === PROFILE.email);
  }
} catch (e) {
  check('Unexpected error', false, e.stack);
} finally {
  await ctx.close();
  servers.forEach((s) => s.kill());
  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
