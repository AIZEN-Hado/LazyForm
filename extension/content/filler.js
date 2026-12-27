/*
 * LazyForm fill engine.
 * Injected on demand: by the popup, a shortcut, or auto-apply mode in the tab where it is on.
 * Finds form controls, works out what each one is asking for, and fills it with details
 * from the background worker, which decides whether this page may have them. It never submits a form.
 */
(() => {
  if (window.__lazyForm) return;

  const UI_ATTR = 'data-lazyform-ui';
  const MARK_ATTR = 'data-lazyform';

  // ---------------------------------------------------------------------------
  // Text helpers
  // ---------------------------------------------------------------------------
  const norm = (s) =>
    String(s || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_\-\[\]\.\/\\:()]+/g, ' ')
      .replace(/[*?]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const clip = (s, n = 160) => {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  };

  const STOP = new Set(
    'the a an of to and or for in on at is are be you your yours do does did have has with this that what which please if any as by from we our us will would can could select choose enter provide'.split(' ')
  );
  const tokens = (s) =>
    norm(s)
      .split(' ')
      .filter((w) => w.length > 1 && !STOP.has(w))
      .map((w) => w.replace(/(ing|ed|es|s)$/, ''));

  function similarity(a, b) {
    const A = new Set(tokens(a));
    const B = new Set(tokens(b));
    if (!A.size || !B.size) return 0;
    let inter = 0;
    A.forEach((t) => B.has(t) && inter++);
    return inter / Math.min(A.size, B.size) * (inter / Math.max(A.size, B.size)) ** 0.25;
  }

  // ---------------------------------------------------------------------------
  // What each profile value looks like on a form
  // Order matters: earlier, more specific rules win ties.
  // ---------------------------------------------------------------------------
  const RULES = [
    { key: 'linkedin', re: /linked ?in/ },
    { key: 'github', re: /git ?hub/ },
    { key: 'twitter', re: /twitter|\bx handle\b|\bx com\b/ },
    // "Have you ever worked at Globex?", not "Have you worked with Excel?" or "Are you authorized to work for…?"
    {
      key: 'workedHere',
      re: /\b(have|has) you\b.{0,60}\b(worked|been employed|been engaged|been an? .{0,20}(employee|contractor)|consulted)\b.{0,60}\b(at|for|by|with|of|here)\b|\b(are|were) you\b.{0,50}\b(employed (at|by|with|here)|(employee|contractor) (at|of|with|for)|working (at|for) )|\bdo you (currently|now|presently)\b.{0,50}\bwork (at|for|here)\b|\bdid you\b.{0,30}\bwork (at|for|here)\b/,
      not: /^if\b|authori[sz]|eligib|permit|allowed|legal|visa|sponsor|relative|family|related|relationship|spouse|anyone|someone|friend|willing|comfortable|\bopen to\b|how (many|long|much)|\byears?\b.{0,15}(experience|of)|which|what|when|why|describe|experience|remote|worked with|government|federal|competitor|customer/,
    },
    { key: 'relativesAtCompany', re: /\b(relative|family member|related to|spouse|domestic partner)s?\b.{0,140}\b(work|employ|employee)|\b(work|employ).{0,60}\b(relative|family member)/, not: /^if\b|\bunderstand|working relationship|name of|government|official|refer|describe|please (list|provide|share|explain)/ },
    { key: 'nonCompete', re: /non ?(compet|solicit)|restrictive (covenant|agreement)|post employment restriction|(subject to|bound by).{0,60}(agreement|contract|obligation|restriction)|agreements?.{0,60}(restrict|prevent|prohibit|preclude|limit) (you|your)/, not: /^(if|what)\b|government|public (servant|official)|confidential|comment|describe|please (list|provide|share|explain|specify)|you (will|must|agree)|i (agree|understand|acknowledge|confirm)/ },
    { key: 'existingAgreement', re: /\b(have|are|is there)\b.{0,50}\b(existing|current|ongoing|active|prior|pending)\b.{0,30}\b(agreement|contract|deal|offer|business relationship)\b.{0,40}\b(with|from)\b/, not: /^if\b|describe|lease|please (list|provide|share|explain)/ },
    { key: 'citizenOf', re: /\bare you (currently )?(an? )?.{0,40}\bcitizen/, not: /^if\b|resident|green card|national\b|refugee|asyl|additional|\bnot\b|\bor\b/ },
    { key: 'sexualOrientation', re: /sexual orientation/ },
    { key: 'transgender', re: /\btransgender\b/, not: /lgbt|lesbian|queer/ },
    { key: 'yearsExperience', re: /years? of (relevant |professional |total |work |industry )?experience|how many years|total experience|experience \(?in years|years experience/ },
    { key: 'currentSalary', re: /current (base )?(salary|ctc|compensation|pay)|present (salary|ctc)/ },
    { key: 'expectedSalary', re: /(expected|desired|target|expectation|requirement).{0,20}(salary|compensation|ctc|pay|remuneration)|(salary|compensation|pay|ctc).{0,20}(expect|desire|requirement)|^salary$/ },
    { key: 'rangeStart', re: /^(from|start|start date|date from|from date|start month|start year|started|date started)$|^(from|start) \(|^start date \(/, section: true },
    { key: 'rangeEnd', re: /^(to|end|end date|date to|to date|end month|end year|until|ended|date ended|graduation date)$|^(to|end) \(|^end date \(/, section: true },
    { key: 'currentlyHere', re: /currently work|i (currently )?work here|still (work|employed)|^current(ly)? (job|role|position|employer)$|^present$/, section: 'experience' },
    { key: 'jobDescription', re: /role description|job description|responsibilit|describe (your|the) (role|work)|^description$|achievements|what did you do/, section: 'experience' },
    { key: 'availableStartDate', re: /start date|earliest (possible )?(start|date)|date (you are )?available|available (to start|from)|when (can|could) you start|joining date|date of joining/ },
    { key: 'noticePeriod', re: /notice period|how (soon|quickly) can you (join|start)|notice (time|required|in days|days)|serving notice/ },
    // "Authorized to work WITHOUT sponsorship?" is the opposite question to "Do you need sponsorship?"
    { key: 'authorizedWithoutSponsorship', re: /(authori[sz]|eligible|entitled|permitted|allowed|right to work|able to work|can you|unrestricted).{0,140}(without|not (need|require)).{0,60}sponsor/, not: /(will|would|do) you( now)?.{0,40} (need|require)/ },
    { key: 'requireSponsorship', re: /sponsor/ },
    // "Do you REQUIRE a work permit?" is not "Are you allowed to work?": a Yes there means the opposite
    { key: 'authorizedToWork', not: /\b(do|will|would) you\b(?!.{0,80}\bwithout\b).{0,80}\b(require|need)\b/, re: /(legally )?(authori[sz]ed|eligible|permitted|allowed) to work|right to work|work authori[sz]ation|work permit|employment eligibility/ },
    { key: 'willingToRelocate', re: /relocat/ },
    { key: 'over18', re: /18 years|over 18|at least 18|eighteen|legal age/ },
    { key: 'pronouns', re: /pronoun/ },
    { key: 'hispanic', re: /hispanic|latin[oax]/ },
    { key: 'race', re: /\brace\b|ethnicity|ethnic/ },
    { key: 'gender', re: /gender|\bsex\b/, not: /transgender|orientation/ },
    { key: 'veteran', re: /veteran|military|armed forces/ },
    { key: 'disability', re: /disabilit/ },
    { key: 'email', re: /e ?mail/, not: /referr|manager|recruiter|reference/ },
    { key: 'phoneCountryCode', re: /country (dial |calling )?code|dial(ing)? code|phone (country|prefix)/ },
    { key: 'phone', re: /phone|mobile|\btel\b|telephone|cell|contact (number|no)|whats ?app/, not: /type|extension|\bext\b|referr|reference|manager/ },
    { key: 'preferredName', re: /preferred (first )?name|nick ?name|goes by|known as/ },
    { key: 'middleName', re: /middle (name|initial)/ },
    { key: 'firstName', re: /first ?name|given ?name|\bfname\b|fore ?name/, not: /referr|emergency|reference|manager|recruiter/ },
    { key: 'lastName', re: /last ?name|sur ?name|family ?name|\blname\b/, not: /referr|emergency|reference|manager|recruiter/ },
    { key: 'dateOfBirth', re: /date of birth|\bdob\b|birth ?date|birthday/ },
    { key: 'currentCompany', re: /current (company|employer|organi[sz]ation)|^(company|employer)( name)?$|present (company|employer)|company name|employer name/, not: /previous|past|why|reference|referr|desired/ },
    { key: 'currentTitle', re: /current (job )?(title|role|position|designation)|^(job )?title$|^designation$|present (title|role|position)|job title/, not: /appl|desired|interest|which (position|role)/ },
    { key: 'fullName', re: /full ?name|legal name|your name|^name$|candidate name|applicant name/, not: /company|school|university|referr|reference|emergency|manager|recruiter|employer|file|user ?name|business|pet|first|last|middle|preferred/ },
    { key: 'street2', re: /address ?(line)? ?2|\bapt\b|apartment|suite|\bunit\b/ },
    { key: 'postalCode', re: /\bzip\b|zip ?code|postal|post ?code|pin ?code|postcode/ },
    { key: 'city', re: /\bcity\b|\btown\b|locality/, not: /ethnic|citizen/ },
    { key: 'state', re: /\bstate\b|province|\bregion\b|\bcounty\b/, not: /statement|united state/ },
    { key: 'nationality', re: /citizenship|nationality|citizen of/ },
    { key: 'country', re: /\bcountry\b|country of residence/, not: /code|dial|citizen/ },
    { key: 'street', re: /street|address ?(line)? ?1|^address$|mailing address|home address|residential address|current address|postal address|\baddress\b/, not: /e ?mail|line 2|address 2|\bip\b|web|url|city|ethereum|wallet/ },
    { key: 'location', re: /^(current )?location$|where are you (currently )?(located|based)|current location|city of residence|where do you (currently )?live|based in/ },
    { key: 'workMode', re: /remote|hybrid|on ?site|work (arrangement|mode|location preference)/, not: /relocat/ },
    { key: 'school', re: /school|universit|college|institution|alma mater/ },
    { key: 'fieldOfStudy', re: /field of study|\bmajor\b|discipline|speciali[sz]ation|course of study|area of study/ },
    { key: 'degree', re: /degree|qualification|education level|highest (level of )?education/ },
    { key: 'graduationDate', re: /graduat|year of (completion|passing)|completion (year|date)|passing year/ },
    { key: 'gpa', re: /\bgpa\b|\bcgpa\b|grade point|percentage|\bmarks\b/ },
    { key: 'coverLetter', re: /cover ?letter/ },
    { key: 'summary', re: /summary|about (yourself|you)|tell us (about|a bit)|\bbio\b|introduce yourself|describe yourself|professional profile/ },
    { key: 'skills', re: /\bskills?\b|technologies|tech stack|key expertise/ },
    { key: 'languages', re: /languages? (spoken|known|you speak)|which languages|language proficiency|spoken languages/ },
    { key: 'howHeard', re: /how did you (hear|find|learn|come across)|where did you (hear|find|see)|referral source|^source$|how you heard/ },
    { key: 'portfolio', re: /portfolio|personal (web ?)?site|^website$|website|\bblog\b|\burl\b|other (link|profile)|\blinks?\b/, not: /company|linked ?in|git ?hub|twitter/ },
  ];

  const AUTOCOMPLETE = {
    'given-name': 'firstName', 'additional-name': 'middleName', 'family-name': 'lastName',
    name: 'fullName', nickname: 'preferredName', email: 'email', tel: 'phone', 'tel-national': 'phone',
    'tel-country-code': 'phoneCountryCode', 'street-address': 'street', 'address-line1': 'street',
    'address-line2': 'street2', 'address-level2': 'city', 'address-level1': 'state',
    'postal-code': 'postalCode', country: 'country', 'country-name': 'country',
    organization: 'currentCompany', 'organization-title': 'currentTitle', url: 'portfolio',
    bday: 'dateOfBirth', sex: 'gender',
  };

  const KEY_LABELS = {
    linkedin: 'LinkedIn URL', github: 'GitHub URL', twitter: 'X / Twitter', email: 'email', phoneCountryCode: 'phone country code',
    phone: 'phone number', preferredName: 'preferred name', middleName: 'middle name', firstName: 'first name', lastName: 'last name',
    dateOfBirth: 'date of birth', currentCompany: 'current company', currentTitle: 'current job title', fullName: 'name',
    street2: 'address line 2', postalCode: 'postal code', city: 'city', state: 'state / province', nationality: 'citizenship',
    country: 'country', street: 'street address', location: 'city & country', yearsExperience: 'years of experience',
    currentSalary: 'current salary', expectedSalary: 'expected salary', availableStartDate: 'earliest start date',
    noticePeriod: 'notice period', requireSponsorship: 'sponsorship answer', authorizedToWork: 'work authorisation answer',
    authorizedWithoutSponsorship: 'work authorisation and sponsorship answers',
    willingToRelocate: 'relocation answer', over18: 'age (18+) answer', workMode: 'work-mode preference', pronouns: 'pronouns',
    hispanic: 'Hispanic/Latino answer', race: 'race / ethnicity answer', gender: 'gender answer', veteran: 'veteran status',
    disability: 'disability answer', school: 'school (Education)', fieldOfStudy: 'field of study', degree: 'degree',
    graduationDate: 'graduation date', gpa: 'GPA / grade', coverLetter: 'cover letter', summary: 'professional summary',
    workedHere: 'work history', relativesAtCompany: '“family at the company” answer', nonCompete: 'non-compete answer',
    existingAgreement: '“existing agreement” answer', citizenOf: 'citizenship', sexualOrientation: 'sexual orientation answer', transgender: 'transgender answer',
    skills: 'skills', languages: 'languages', howHeard: '“how did you hear about us” answer', portfolio: 'portfolio / website',
  };

  // Keys whose answer is a yes / no
  const YES_NO_KEYS = new Set(['authorizedToWork', 'requireSponsorship', 'authorizedWithoutSponsorship', 'willingToRelocate', 'over18',
    'workedHere', 'relativesAtCompany', 'nonCompete', 'existingAgreement', 'citizenOf', 'transgender']);
  // A wrong answer here can cost someone the job, so the model alone is never enough to fill these
  const HIGH_STAKES = new Set([
    'authorizedToWork', 'requireSponsorship', 'authorizedWithoutSponsorship', 'over18', 'dateOfBirth',
    'currentSalary', 'expectedSalary', 'gender', 'hispanic', 'race', 'veteran', 'disability',
  ]);
  // "Years of Kubernetes experience?" is not "years of experience?", so here the model must actively agree
  const MUST_AGREE = new Set(['yearsExperience']);
  // "Location (City)" asks for one fact under two names, so rule and model naming different ones is not a conflict
  const SAME_FACT = { city: 'location', location: 'city' };
  // Answers that depend on the company or country the form is about (see facts.js)
  const DERIVED = {
    workedHere: (f, q, p) => f.workedHere(q, p),
    citizenOf: (f, q, p) => f.citizenOf(q, p),
    authorizedToWork: (f, q, p) => f.workRights(q, 'authorizedToWork', p),
    requireSponsorship: (f, q, p) => f.workRights(q, 'requireSponsorship', p),
    authorizedWithoutSponsorship: (f, q, p) => f.workRights(q, 'authorizedWithoutSponsorship', p),
  };
  // Long-form answers only belong in multi-line boxes
  const LONG_KEYS = new Set(['summary', 'coverLetter']);
  // Checkboxes that represent legal consent are never ticked for the user
  const CONSENT_RE = /\bagree|consent|terms|privacy|acknowledge|certify|attest|confirm that|i understand|accurate|true and complete|signature|subscribe|newsletter|marketing|text messages|sms/;

  // ---------------------------------------------------------------------------
  // Profile → flat value map
  // ---------------------------------------------------------------------------
  let raceFacts = { hispanic: '', detail: '' };
  function flatten(p) {
    const v = { ...p };
    const exp = (p.experience || [])[0] || {};
    const edu = (p.education || [])[0] || {};
    v.currentTitle = p.currentTitle || exp.title || '';
    v.currentCompany = p.currentCompany || exp.company || '';
    v.school = edu.school || '';
    v.degree = edu.degree || '';
    v.fieldOfStudy = edu.fieldOfStudy || '';
    v.gpa = edu.gpa || '';
    v.graduationDate = edu.endDate || '';
    v.fullName = [p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ');
    v.location = [p.city, p.state, p.country].filter(Boolean).join(', ');
    if (!v.coverLetter && v.summary) v.coverLetter = '';
    if (!String(p.yearsExperience ?? '').trim() && p.workHistoryComplete === 'Yes' && !(p.experience || []).length && !p.currentCompany) v.yearsExperience = '0';
    raceFacts = { hispanic: p.hispanic || '', detail: p.ethnicityDetail || '' };
    v.authorizedWithoutSponsorship = p.authorizedToWork && p.requireSponsorship
      ? (p.authorizedToWork === 'Yes' && p.requireSponsorship === 'No' ? 'Yes' : 'No')
      : '';
    return v;
  }

  // ---------------------------------------------------------------------------
  // DOM collection
  // ---------------------------------------------------------------------------
  function collectControls(root = document, out = []) {
    const sel = 'input, select, textarea, [role="combobox"]:not(input), [aria-haspopup="listbox"]:not(input)';
    root.querySelectorAll(sel).forEach((el) => out.push(el));
    root.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot && !el.hasAttribute(UI_ATTR)) collectControls(el.shadowRoot, out);
    });
    return out;
  }

  const SKIP_TYPES = new Set(['hidden', 'password', 'submit', 'button', 'reset', 'image', 'search', 'range', 'color']);

  // Can the user see it? A page can ask for the email in plain sight and for the rest in fields
  // that are folded away, faded, clipped or pushed off the side. Those get nothing.
  const GONE_CLIP = /inset\((100%|[5-9]\d(\.\d+)?%\)|[5-9]\d(\.\d+)?% [5-9]\d)|circle\(0|polygon\(0(px|%)? 0(px|%)?, 0(px|%)? 0(px|%)?, 0/;
  function isVisible(el) {
    if (!el.isConnected || !el.getClientRects().length) return false;
    if (getComputedStyle(el).visibility !== 'visible') return false;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    if (r.right + window.scrollX < 0 || r.bottom + window.scrollY < 0) return false;
    const page = document.documentElement;
    if (r.left + window.scrollX >= Math.max(page.clientWidth, window.innerWidth) && [page, document.body].some((n) => n && /hidden|clip/.test(getComputedStyle(n).overflowX))) return false;
    const box = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    let shown = 1;
    let position = 'static'; // of the nearest box that decides what clips this one
    for (let n = el; n && n.nodeType === 1; n = n.assignedSlot || n.parentElement || n.getRootNode().host) {
      const s = getComputedStyle(n);
      shown *= parseFloat(s.opacity) * (s.filter.includes('opacity(') ? parseFloat(s.filter.split('opacity(')[1]) : 1);
      if (shown < 0.1) return false;
      if (s.clipPath !== 'none' && GONE_CLIP.test(s.clipPath)) return false;
      if (s.position !== 'static' && Number(s.zIndex) < 0) return false;
      if (/^(absolute|fixed)$/.test(s.position) && s.clip.startsWith('rect(')) {
        const [t, right, b, l] = s.clip.slice(5).split(/[ ,]+/).map(parseFloat);
        if (right - l < 4 || b - t < 4) return false;
      }
      if (n === document.body || n === page) break;
      if (n !== el) {
        const holds = s.transform !== 'none' || (position !== 'fixed' && (position !== 'absolute' || s.position !== 'static'));
        if (!holds) continue;
        const b = /hidden|clip/.test(s.overflowX + s.overflowY) ? n.getBoundingClientRect() : null;
        if (b && /hidden|clip/.test(s.overflowX)) { box.l = Math.max(box.l, b.left); box.r = Math.min(box.r, b.right); }
        if (b && /hidden|clip/.test(s.overflowY)) { box.t = Math.max(box.t, b.top); box.b = Math.min(box.b, b.bottom); }
        // A part of the page that scrolls by itself: what is further down in it can be reached
        if (/auto|scroll/.test(s.overflowX + s.overflowY)) { const v = n.getBoundingClientRect(); box.l = Math.max(box.l, v.left); box.t = Math.max(box.t, v.top); box.r = Math.max(box.l + 4, Math.min(box.r, v.right)); box.b = Math.max(box.t + 4, Math.min(box.b, v.bottom)); }
        if (box.r - box.l < 4 || box.b - box.t < 4) return false;
      }
      position = s.position;
    }
    return true;
  }

  function isUsable(el) {
    if (el.closest(`[${UI_ATTR}]`)) return false;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    const tag = el.tagName;
    if (tag === 'INPUT') {
      const type = (el.type || 'text').toLowerCase();
      if (SKIP_TYPES.has(type)) return false;
      if (el.readOnly && !el.getAttribute('role')) return false;
      if (/captcha|recaptcha|honeypot|\bhp\b/i.test(el.name + ' ' + el.id + ' ' + el.className)) return false;
      if (type === 'radio' || type === 'checkbox' || type === 'file') {
        // custom-styled controls are often visually hidden; accept if their label shows
        return isVisible(el) || (el.labels && [...el.labels].some(isVisible)) || isVisible(el.parentElement || el);
      }
    }
    return isVisible(el);
  }

  // ---------------------------------------------------------------------------
  // Working out what a control is asking for
  // ---------------------------------------------------------------------------
  function textOf(node, skip) {
    if (!node) return '';
    let s = '';
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(n) {
        if (n.nodeType === 1) {
          if (skip && (n === skip || skip.contains?.(n))) return NodeFilter.FILTER_REJECT;
          if (/^(SCRIPT|STYLE|SELECT|OPTION|TEXTAREA|BUTTON|SVG|NOSCRIPT)$/i.test(n.tagName)) return NodeFilter.FILTER_REJECT;
          if (n.hasAttribute?.(UI_ATTR)) return NodeFilter.FILTER_REJECT;
          if (n.getAttribute?.('role') === 'listbox') return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    while (walker.nextNode()) s += ' ' + walker.currentNode.nodeValue;
    return s.replace(/\s+/g, ' ').trim();
  }

  const byIds = (ids, rootNode) =>
    (ids || '')
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => (rootNode.getElementById ? rootNode.getElementById(id) : document.getElementById(id)))
      .filter(Boolean)
      .map((n) => textOf(n))
      .join(' ');

  function labelText(el) {
    const root = el.getRootNode();
    const parts = [];
    if (el.labels && el.labels.length) parts.push([...el.labels].map((l) => textOf(l, el)).join(' '));
    const lb = el.getAttribute('aria-labelledby');
    if (lb) parts.push(byIds(lb, root));
    if (el.getAttribute('aria-label')) parts.push(el.getAttribute('aria-label'));
    return parts.join(' ').trim();
  }

  // Nearby text for frameworks that don't link labels (Lever, Ashby, Workday, …)
  function contextText(el) {
    let node = el.parentElement;
    for (let depth = 0; node && depth < 5; depth++, node = node.parentElement) {
      const controls = node.querySelectorAll('input:not([type=hidden]), select, textarea');
      const radiosOnly = [...controls].every((c) => c.type === 'radio' || c.type === 'checkbox');
      if (controls.length > 1 && !(radiosOnly && el.type !== 'text')) {
        // too broad – fall back to the closest preceding sibling text
        break;
      }
      const t = textOf(node, el);
      if (t && t.length > 1) return clip(t, 220);
    }
    // preceding sibling heading/label
    let prev = el.previousElementSibling || el.parentElement?.previousElementSibling;
    for (let i = 0; prev && i < 3; i++, prev = prev.previousElementSibling) {
      const t = textOf(prev);
      if (t) return clip(t, 220);
    }
    return '';
  }

  function groupQuestion(el) {
    const fs = el.closest('fieldset');
    if (fs) {
      const legend = fs.querySelector('legend');
      if (legend) return textOf(legend);
    }
    const group = el.closest('[role="radiogroup"], [role="group"]');
    if (group) {
      const t = byIds(group.getAttribute('aria-labelledby'), el.getRootNode()) || group.getAttribute('aria-label');
      if (t) return t;
    }
    // walk up to a container holding the whole group, take its text minus option labels
    const name = el.name;
    let node = el.parentElement;
    for (let depth = 0; node && depth < 6; depth++, node = node.parentElement) {
      const same = name ? node.querySelectorAll(`input[name="${CSS.escape(name)}"]`) : [el];
      const all = node.querySelectorAll('input:not([type=hidden]), select, textarea');
      if (same.length === all.length && all.length >= 1) {
        const optionText = new Set([...same].map((r) => norm(optionLabel(r))));
        const sib = node.previousElementSibling;
        const own = textOf(node)
          .split(/\s{2,}|\n/)
          .join(' ');
        let q = own;
        optionText.forEach((o) => { if (o) q = norm(q).replace(o, ' '); });
        q = q.trim();
        if (q.length > 2) return q;
        if (sib) return textOf(sib);
      } else break;
    }
    return contextText(el);
  }

  function optionLabel(input) {
    if (input.labels && input.labels.length) return textOf(input.labels[0], input) || input.value;
    const al = input.getAttribute('aria-label');
    if (al) return al;
    const next = input.nextElementSibling || input.parentElement;
    return (next && textOf(next, input)) || input.value || '';
  }

  function describe(el) {
    const label = labelText(el);
    const attrs = [el.name, el.id, el.getAttribute('placeholder'), el.getAttribute('data-automation-id'), el.getAttribute('title'), el.getAttribute('data-qa')]
      .filter(Boolean)
      .join(' ');
    const isGroup = el.type === 'radio' || (el.type === 'checkbox' && el.name && document.querySelectorAll(`input[name="${CSS.escape(el.name)}"]`).length > 1);
    const question = isGroup ? groupQuestion(el) : '';
    const context = label ? '' : contextText(el);
    return {
      label: norm(question || label),
      attrs: norm(attrs),
      context: norm(context),
      full: question || label || context || '',
      display: clip(question || label || context || el.getAttribute('placeholder') || el.name || el.id || 'Unlabelled field', 90),
      autocomplete: (el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/).pop(),
      required:
        el.required ||
        el.getAttribute('aria-required') === 'true' ||
        /\*\s*$|\*/.test(question || label || context),
    };
  }

  const SECTION_HEAD = 'h1,h2,h3,h4,h5,h6,legend,[role="heading"],[data-automation-id*="Header"],[data-automation-id*="header"]';
  const sectionCache = new WeakMap();
  function sectionOf(el) {
    let node = el.parentElement;
    for (let depth = 0; node && depth < 10; depth++, node = node.parentElement) {
      if (sectionCache.has(node)) return sectionCache.get(node);
      let head = '';
      const own = node.querySelector(':scope > ' + SECTION_HEAD.split(',').join(', :scope > ')) || (node.tagName === 'FIELDSET' && node.querySelector('legend'));
      if (own) head = norm(textOf(own));
      if (!head && node.getAttribute('aria-labelledby')) head = norm(byIds(node.getAttribute('aria-labelledby'), node.getRootNode()));
      if (!head && node.getAttribute('aria-label')) head = norm(node.getAttribute('aria-label'));
      let kind = null;
      if (head) {
        if (/work experience|experience|employment|work history|professional history|previous (job|position|role)s?|positions? held/.test(head)) kind = 'experience';
        else if (/education|academic|school|universit|qualification|degree/.test(head)) kind = 'education';
      }
      if (kind) { sectionCache.set(node, kind); return kind; }
      if (node === document.body) break;
    }
    return null;
  }

  // What the matcher may know about the control: long text, yes/no, a choice, or short text
  function fieldKind(el) {
    if (el.tagName === 'TEXTAREA') return 'long';
    const isGroup = el.type === 'radio' || el.type === 'checkbox';
    if (el.tagName !== 'SELECT' && !isGroup) return el.tagName === 'INPUT' && !el.getAttribute('role') ? 'short' : '';
    if (isGroup && !el.name) return '';
    const texts = isGroup
      ? [...(el.form || el.getRootNode()).querySelectorAll(`input[name="${CSS.escape(el.name)}"]`)].map(optionLabel)
      : [...el.options].map((o) => o.text);
    const opts = new Set(texts.map(norm).filter((t) => t && !PLACEHOLDER.test(t)));
    if (isGroup && opts.size < 2) return '';
    return opts.has('yes') && opts.has('no') && opts.size <= 3 ? 'yesno' : 'choice';
  }

  // Rules propose, the on-device model checks. When they disagree the field is left for the user.
  function classify(el, d, section = null) {
    const byRule = classifyByRule(el, d, section);
    const matcher = window.__lazyFormMatcher;
    if (!matcher || (byRule && byRule.certain)) return byRule;
    if (byRule && section && SECTION_MAP[section][byRule.key]) return byRule;
    const text = d.label || d.context || d.attrs;
    const kind = fieldKind(el);
    const guess = matcher.match(text, kind);
    if (!guess) return byRule;
    const { keep: usual, add } = matcher.thresholds;
    if (byRule) {
      const keep = MUST_AGREE.has(byRule.key) ? Math.max(usual, 0.5) : usual;
      const p = guess.prob(byRule.key);
      if (p === null || p >= keep || guess.key === SAME_FACT[byRule.key]) return byRule;
      // The rule may have matched the field's name rather than its label
      const from = byRule.text && byRule.text !== text ? matcher.match(byRule.text, kind) : null;
      if (from && from.prob(byRule.key) >= keep) return byRule;
      return { key: byRule.key, unsure: true };
    }
    if (guess.key === 'other' || guess.p < add) return null;
    if (LONG_KEYS.has(guess.key) && el.tagName !== 'TEXTAREA') return null;
    return { key: guess.key, score: 1, unsure: HIGH_STAKES.has(guess.key) };
  }

  function classifyByRule(el, d, section = null) {
    const type = (el.type || '').toLowerCase();
    if (d.autocomplete && AUTOCOMPLETE[d.autocomplete] && d.autocomplete !== 'off' && d.autocomplete !== 'on') {
      return { key: AUTOCOMPLETE[d.autocomplete], score: 10, certain: true };
    }
    if (type === 'email') return { key: 'email', score: 9, certain: true };
    if (type === 'tel' && !/code|extension/.test(d.label + d.attrs)) return { key: 'phone', score: 8, certain: true };

    let best = null;
    const sources = [
      [d.label, 3],
      [d.attrs, 2],
      [d.context, 1.5],
    ];
    RULES.forEach((rule, idx) => {
      if (rule.section && !(section && (rule.section === true || rule.section === section))) return;
      let score = 0;
      let from = '';
      for (const [text, w] of sources) {
        if (!text) continue;
        if (rule.re.test(text) && !(rule.not && rule.not.test(text)) && w > score) { score = w; from = text; }
      }
      // a label that says something different outranks a hint in the name attribute
      if (score && score < 3 && d.label && !rule.re.test(d.label) && RULES.some((r) => r !== rule && r.re.test(d.label) && !(r.not && r.not.test(d.label)))) {
        score -= 1.2;
      }
      if (score > 0) {
        const s = score - idx * 0.001;
        if (!best || s > best.score) best = { key: rule.key, score: s, text: from };
      }
    });
    if (best && LONG_KEYS.has(best.key) && el.tagName !== 'TEXTAREA' && !el.isContentEditable) return null;
    return best;
  }

  // Never fill or remember these: government IDs, bank / card details, passwords
  const SENSITIVE_RE = /social security|\bssn\b|aadh?aar|\bpan (card|number|no)\b|passport (no|number|#)|national (id|insurance)|\bnin\b|social insurance|voter id|(id|identity) (number|card|no)\b|bank account|account (number|no)|routing|\bifsc\b|\biban\b|\bswift\b|sort code|credit card|debit card|card number|\bcvv\b|\bcvc\b|expir(y|ation) date|tax (id|file|identification)|\btin\b|\bitin\b|licen[cs]e number|password|passcode|\botp\b|security (code|answer|question)|mother s maiden|(atm|card|security) pin/;
  const isSensitive = (text) => SENSITIVE_RE.test(norm(text));
  // The whole question, not the shortened one that is shown
  const asksForId = (f) => isSensitive(`${f.d.full} ${f.d.display} ${f.d.attrs}`) || /^(cc-|one-time-code|current-password|new-password)/.test(f.d.autocomplete);

  // Capitalised names inside a question ("Acme" in "Why do you want to work at Acme?")
  const properNouns = (q) =>
    String(q || '')
      .split(/[^A-Za-z0-9&'.-]+/)
      .slice(1)
      .filter((w) => /^[A-Z][a-zA-Z0-9&'.-]+$/.test(w) && !/^(I|I'm|LinkedIn|GitHub|US|USA|UK|EU|CV|GPA|CTC|Yes|No|Please|If|What|Why|How|When|Where|Which)$/.test(w))
      .map((w) => w.toLowerCase().replace(/[.']+$/, ''));

  function customAnswer(question, qa) {
    let best = null;
    const newNouns = properNouns(question);
    for (const item of qa || []) {
      if (!item || !item.question || !item.answer) continue;
      const savedNouns = properNouns(item.question);
      // A saved answer about one company must never be reused for another
      if (savedNouns.some((n) => !norm(question).includes(n))) continue;
      // Generic saved question ("…work here?") can match a company-specific one ("…work at Globex?")
      const strip = (q, nouns) => nouns.reduce((t, n) => t.replace(new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), ' '), q);
      const a = strip(question, newNouns).replace(/\b(here|there|us|our company|this company|at|join)\b/gi, ' ');
      const b = strip(item.question, savedNouns).replace(/\b(here|there|us|our company|this company|at|join)\b/gi, ' ');
      const nq = norm(question);
      const nk = norm(item.question);
      let s = similarity(a, b);
      if (nq && nk && (nq === nk || (nk.length > 12 && nq.includes(nk)))) s = Math.max(s, 0.95);
      if (!best || s > best.score) best = { answer: item.answer, score: s, question: item.question };
    }
    return best;
  }

  // ---------------------------------------------------------------------------
  // Choosing among options (selects, radios, custom dropdowns)
  // ---------------------------------------------------------------------------
  const COUNTRY_ALIASES = [
    ['united states', 'united states of america', 'usa', 'us', 'u s', 'u s a', 'america'],
    ['united kingdom', 'uk', 'u k', 'great britain', 'britain', 'england', 'gb'],
    ['india', 'in', 'ind', 'bharat'],
    ['united arab emirates', 'uae', 'emirates'],
    ['canada', 'ca', 'can'],
    ['germany', 'de', 'deutschland'],
    ['australia', 'au', 'aus'],
    ['netherlands', 'nl', 'holland', 'the netherlands'],
    ['south korea', 'korea', 'republic of korea', 'korea republic of'],
  ];
  const DECLINE = /decline|prefer not|do not wish|don t wish|dont wish|not wish|choose not|rather not|not to (say|answer|disclose|self identify)|not specified|i don t want/;
  const PLACEHOLDER = /^(select|choose|please select|please choose|pick|none selected|\-+|—|select one|select an option|\s*)$/;

  const yesish = (s) => !noish(s) && /^(yes|y|true|i am|i do|i will|i have|i can|i would)\b/.test(norm(s));
  const noish = (s) => /^(no|n|false|i am not|i do not|i don t|i will not|i won t|i have not|i cannot|i can t)\b/.test(norm(s));

  function aliasSet(v) {
    const n = norm(v);
    const group = COUNTRY_ALIASES.find((g) => g.includes(n));
    return group || [n];
  }

  function parseRange(text) {
    const t = String(text || '').toLowerCase().replace(/,/g, '');
    let m = t.match(/(\d+(?:\.\d+)?)\s*(?:to|-|–|and)\s*(\d+(?:\.\d+)?)/);
    if (m) return [parseFloat(m[1]), parseFloat(m[2])];
    m = t.match(/(\d+(?:\.\d+)?)\s*(?:\+|or more|or above|and above|and over|plus)|(?:more than|over|above|at least|greater than)\s*(\d+(?:\.\d+)?)/);
    if (m) return [parseFloat(m[1] || m[2]), Infinity];
    m = t.match(/(?:less than|under|below|up to|fewer than)\s*(\d+(?:\.\d+)?)/);
    if (m) return [0, parseFloat(m[1])];
    m = t.match(/^(\d+(?:\.\d+)?)\b/);
    if (m) return [parseFloat(m[1]), parseFloat(m[1])];
    return null;
  }

  // Forms split "Asian" into East / South / Southeast Asian, and some "Ethnicity" questions only ask Hispanic or not
  function pickRace(real, desired) {
    const text = (o) => norm(o.text);
    const declined = DECLINE.test(norm(desired));
    if (declined) return real.find((o) => DECLINE.test(text(o))) || null;
    const choices = real.filter((o) => !DECLINE.test(text(o)));
    if (choices.length && choices.every((o) => /^((yes|no) )?(i am )?(not |non )?(of )?(hispanic|latin)|^(yes|no)$/.test(text(o)))) {
      const isNot = (o) => /^(no|not|non)\b/.test(text(o));
      if (raceFacts.hispanic === 'Yes') return choices.find((o) => !isNot(o)) || null;
      if (raceFacts.hispanic === 'No') return choices.find(isNot) || null;
      return null;
    }
    // "Indian" must not land on "American Indian"
    const named = (o) => text(o).replace(/\bnot (hispanic|latin).*/, '').replace(/\bamerican indian\b/, 'american-indian');
    for (const want of [...raceFacts.detail.split(/[,;]/), desired].map(norm).filter(Boolean)) {
      const exact = choices.find((o) => text(o) === want);
      if (exact) return exact;
      const re = new RegExp(`(^|\\s)${want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`);
      const starts = choices.filter((o) => named(o).startsWith(want + ' '));
      const hits = starts.length ? starts : choices.filter((o) => re.test(named(o)));
      if (hits.length === 1) return hits[0];
      if (hits.length > 1) return null; // several fit: the user picks
      const close = choices.filter((o) => similarity(o.text, want) >= 0.6);
      if (close.length === 1) return close[0];
    }
    return null;
  }

  // options: [{text, value, ref}] → best option or null
  function pickOption(options, desired, key) {
    const real = options.filter((o) => !PLACEHOLDER.test(norm(o.text)) || (o.value && !PLACEHOLDER.test(norm(o.value)) && norm(o.text)));
    if (!real.length || desired == null || desired === '') return null;
    const want = norm(desired);

    if (key === 'race') return pickRace(real, desired);
    if (key === 'gender' && /^(male|female)$/.test(want)) {
      const same = want === 'male' ? /^(cis(gender)? )?(male|man)\b/ : /^(cis(gender)? )?(female|woman)\b/;
      const hits = real.filter((o) => same.test(norm(o.text)) && !/trans|\band\b/.test(norm(o.text)));
      return hits.length === 1 ? hits[0] : null;
    }
    if (YES_NO_KEYS.has(key) || want === 'yes' || want === 'no') {
      const isYes = /^(yes|y|true)$/.test(want);
      const isNo = /^(no|n|false)$/.test(want);
      if (isYes || isNo) {
        const hit = real.find((o) => (isYes ? yesish(o.text) : noish(o.text)));
        if (hit) return hit;
      }
    }
    if (DECLINE.test(want)) {
      const hit = real.find((o) => DECLINE.test(norm(o.text)));
      if (hit) return hit;
    }
    const aliases = aliasSet(desired);
    let hit = real.find((o) => aliases.includes(norm(o.text)) || aliases.includes(norm(o.value)));
    if (hit) return hit;

    if (key === 'yearsExperience' || /^\d+(\.\d+)?$/.test(want)) {
      const n = parseFloat(want);
      if (!isNaN(n)) {
        hit = real.find((o) => {
          const r = parseRange(o.text);
          return r && n >= r[0] && n <= r[1];
        });
        if (hit) return hit;
        if (n === 0) hit = real.find((o) => /^none$|^(no|zero)\b.*experience/.test(norm(o.text)));
        if (hit) return hit;
      }
    }

    // starts-with / contains (avoid "male" ↔ "female", "no" ↔ "not")
    const wordRe = new RegExp(`(^|\\s)${want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`);
    hit = real.find((o) => norm(o.text).startsWith(want + ' ') || wordRe.test(norm(o.text)));
    if (hit && want.length >= 2) return hit;
    hit = real.find((o) => {
      const t = norm(o.text);
      return t.length >= 3 && new RegExp(`(^|\\s)${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(want);
    });
    if (hit) return hit;

    // token similarity as a last resort
    let best = null;
    real.forEach((o) => {
      const s = similarity(o.text, desired);
      if (s >= 0.6 && (!best || s > best.s)) best = { o, s };
    });
    return best ? best.o : null;
  }

  // ---------------------------------------------------------------------------
  // Setting values so React / Vue / Angular notice
  // ---------------------------------------------------------------------------
  function setNativeValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, value);
  }

  function fire(el, ...types) {
    for (const t of types) {
      const ev = t === 'input' ? new InputEvent('input', { bubbles: true, composed: true }) : new Event(t, { bubbles: true, composed: true });
      el.dispatchEvent(ev);
    }
  }

  function typeText(el, value) {
    el.focus({ preventScroll: true });
    fire(el, 'focus', 'focusin');
    setNativeValue(el, value);
    fire(el, 'input', 'change');
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'Unidentified' }));
    el.blur();
    fire(el, 'blur', 'focusout');
  }

  let DATE_PREF = 'auto';
  function formatDate(iso, el) {
    if (!iso) return '';
    const m = String(iso).match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
    if (!m) return iso;
    const [, y, mo, d = '01'] = m;
    const type = (el.type || '').toLowerCase();
    if (type === 'date') return `${y}-${mo}-${d}`;
    if (type === 'month') return `${y}-${mo}`;
    const ph = norm(el.getAttribute('placeholder') + ' ' + labelText(el));
    if (/dd mm yyyy|dd mm yy/.test(ph)) return `${d}/${mo}/${y}`;
    if (/mm yyyy|mm yy/.test(ph) && !/dd/.test(ph)) return `${mo}/${y}`;
    if (/yyyy mm dd/.test(ph)) return `${y}-${mo}-${d}`;
    if (/\byyyy\b/.test(ph) && !/mm/.test(ph)) return y;
    if (/^(year)$|\byear\b/.test(ph) && !/month|mm/.test(ph)) return y;
    if (/^(month)$|\bmonth\b/.test(ph) && !/year|yy/.test(ph)) return String(Number(mo));
    let pref = DATE_PREF;
    if (pref === 'auto') pref = /^en-us|^en-ph|^en-ca/i.test(navigator.language || '') ? 'MM/DD/YYYY' : 'DD/MM/YYYY';
    return pref === 'MM/DD/YYYY' ? `${mo}/${d}/${y}` : `${d}/${mo}/${y}`;
  }

  function adaptValue(el, key, value) {
    if (value == null) return '';
    let v = String(value);
    if (/date|range/i.test(key) || key === 'dateOfBirth' || (el.type || '').match(/^(date|month)$/)) {
      if (/^\d{4}-\d{2}/.test(v)) v = formatDate(v, el);
    }
    if (key === 'graduationDate' && /\byear\b/.test(norm(labelText(el) + ' ' + el.name)) && /^\d{4}/.test(String(value))) {
      v = String(value).slice(0, 4);
    }
    if ((el.type || '') === 'number') {
      const n = String(v).match(/-?\d+(\.\d+)?/);
      v = n ? n[0] : '';
    }
    const max = el.maxLength;
    if (max && max > 0 && v.length > max) v = v.slice(0, max);
    return v;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function waitFor(fn, timeout = 1500, step = 60) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const v = fn();
      if (v) return v;
      await sleep(step);
    }
    return fn();
  }

  function visibleOptions(near) {
    const scope = near?.getAttribute?.('aria-controls') || near?.getAttribute?.('aria-owns');
    const owned = scope && document.getElementById(scope);
    const list = owned ? owned.querySelectorAll('[role="option"]') : document.querySelectorAll('[role="option"], [data-automation-id="promptOption"]');
    return [...list].filter(isVisible).map((n) => ({ text: textOf(n) || n.getAttribute('aria-label') || '', value: '', ref: n }));
  }

  function clickLike(node) {
    const opts = { bubbles: true, cancelable: true, composed: true, view: window };
    node.dispatchEvent(new PointerEvent('pointerdown', opts));
    node.dispatchEvent(new MouseEvent('mousedown', opts));
    node.dispatchEvent(new PointerEvent('pointerup', opts));
    node.dispatchEvent(new MouseEvent('mouseup', opts));
    node.click();
  }

  async function fillCombobox(el, value, key) {
    const isInput = el.tagName === 'INPUT';
    if (isInput) {
      el.focus();
      clickLike(el);
      setNativeValue(el, String(value).slice(0, 40));
      fire(el, 'input');
      el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowDown' }));
    } else {
      clickLike(el);
    }
    let opts = await waitFor(() => {
      const o = visibleOptions(el);
      return o.length ? o : null;
    }, 1800);
    if (!opts || !opts.length) {
      if (isInput) {
        // free-text combobox (e.g. location autocompletes): leave the typed value
        fire(el, 'change');
        return 'typed';
      }
      return false;
    }
    let choice = pickOption(opts, value, key);
    if (!choice && isInput) {
      // retry with a shorter query (first word)
      setNativeValue(el, String(value).split(/[ ,]/)[0]);
      fire(el, 'input');
      await sleep(400);
      opts = visibleOptions(el);
      choice = pickOption(opts, value, key);
    }
    if (!choice) {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
      el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
      if (isInput) { setNativeValue(el, ''); fire(el, 'input'); }
      return false;
    }
    clickLike(choice.ref);
    await sleep(120);
    return choice.text;
  }

  async function attachResume(el, resume) {
    const res = await fetch(resume.dataUrl);
    const blob = await res.blob();
    const file = new File([blob], resume.name, { type: resume.type || blob.type, lastModified: Date.now() });
    const dt = new DataTransfer();
    dt.items.add(file);
    el.files = dt.files;
    fire(el, 'input', 'change');
    return resume.name;
  }

  // ---------------------------------------------------------------------------
  // Highlighting + on-page summary
  // ---------------------------------------------------------------------------
  function ensureStyle() {
    if (document.getElementById('lazyform-style')) return;
    const st = document.createElement('style');
    st.id = 'lazyform-style';
    st.textContent = `
      [${MARK_ATTR}="filled"]{outline:2px solid #22a35a !important;outline-offset:2px !important;border-radius:6px;transition:outline-color .3s}
      [${MARK_ATTR}="review"]{outline:2px dashed #e0a030 !important;outline-offset:2px !important;border-radius:6px}`;
    (document.head || document.documentElement).appendChild(st);
  }

  function clearMarks() {
    document.querySelectorAll(`[${MARK_ATTR}]`).forEach((n) => n.removeAttribute(MARK_ATTR));
  }

  function markTarget(el) {
    if (el.type === 'radio' || el.type === 'checkbox') {
      return el.closest('fieldset, [role="radiogroup"], [role="group"]') || el.parentElement || el;
    }
    if (el.type === 'file') return el.closest('label, div') || el;
    return el;
  }

  function showPanel(result) {
    document.getElementById('lazyform-panel-host')?.remove();
    if (window.top !== window && !result.filled.length) return;
    const host = document.createElement('div');
    host.id = 'lazyform-panel-host';
    host.setAttribute(UI_ATTR, '');
    host.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;';
    const root = host.attachShadow({ mode: 'closed' });
    const review = result.skipped.filter((s) => s.attention);
    root.innerHTML = `
      <style>
        :host{all:initial}
        .card{font:13px/1.5 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#0a0a0a;background:#fff;border:1px solid #ebebeb;border-radius:20px;
          box-shadow:0 24px 48px -20px rgba(0,0,0,.28);width:310px;max-height:60vh;display:flex;flex-direction:column;overflow:hidden;letter-spacing:-.005em}
        header{display:flex;align-items:center;gap:10px;padding:14px 16px 10px}
        .dot{width:20px;height:20px;border-radius:50%;flex:none;background:radial-gradient(circle at 30% 28%,#ffd3a8 0 18%,transparent 46%),radial-gradient(circle at 72% 30%,#b9c6ff 0 20%,transparent 52%),radial-gradient(circle at 46% 78%,#ffb4d6 0 22%,transparent 56%),radial-gradient(circle,#9fe3ff,#c7b8ff 70%)}
        h2{font-size:14.5px;font-weight:600;letter-spacing:-.02em;margin:0;flex:1}
        button{font:inherit;cursor:pointer}
        .x{border:0;background:#f5f5f5;font-size:15px;line-height:1;color:#555;width:28px;height:28px;border-radius:50%}
        .x:hover,.x:focus-visible{background:#ebebeb;outline:none}
        .body{padding:4px 16px 14px;overflow:auto}
        p{margin:0 0 8px;color:#555}
        ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}
        li button{width:100%;text-align:left;border:0;background:#f5f5f5;color:#0a0a0a;border-radius:12px;padding:8px 10px}
        li button:hover,li button:focus-visible{background:#ebebeb;outline:none}
        .req{color:#9a5b00;font-weight:600}
        .foot{font-size:12px;color:#6e6e6e;margin-top:12px}
        @media (prefers-color-scheme: dark){
          .card{background:#121212;color:#f7f7f7;border-color:#262626}
          p{color:#b5b5b5} .foot{color:#a0a0a0}
          li button{background:#1a1a1a;color:#f7f7f7} li button:hover{background:#262626}
          .x{background:#1a1a1a;color:#b5b5b5} .x:hover{background:#262626} .req{color:#f5b84a}
        }
      </style>
      <div class="card" role="status" aria-live="polite">
        <header><span class="dot" aria-hidden="true"></span>
          <h2>Filled ${result.filled.length} field${result.filled.length === 1 ? '' : 's'}</h2>
          <button class="x" aria-label="Close LazyForm summary">×</button></header>
        <div class="body">
          ${review.length ? `<p>${review.length} need${review.length === 1 ? 's' : ''} your attention:</p><ul></ul>` : '<p>Nothing obvious left — check the form before you submit.</p>'}
          <div class="foot">Green = filled · dashed amber = check yourself. Nothing was submitted.</div>
        </div>
      </div>`;
    const ul = root.querySelector('ul');
    review.slice(0, 30).forEach((s) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.innerHTML = `${s.required ? '<span class="req">Required · </span>' : ''}`;
      b.append(document.createTextNode(s.label));
      b.addEventListener('click', () => {
        const target = s.el;
        if (target && target.isConnected) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => target.focus?.({ preventScroll: true }), 300);
        }
      });
      li.append(b);
      ul.append(li);
    });
    const close = () => host.remove();
    root.querySelector('.x').addEventListener('click', close);
    root.addEventListener('keydown', (e) => e.key === 'Escape' && close());
    (document.body || document.documentElement).appendChild(host);
  }

  // ---------------------------------------------------------------------------
  // Dates split over separate boxes: Month | Day | Year (Workday and many others)
  // ---------------------------------------------------------------------------
  const PART = { month: 'month', mm: 'month', mmm: 'month', day: 'day', dd: 'day', year: 'year', yyyy: 'year', yy: 'year' };
  const PART_WORD = /\b(month|day|year|mm|dd|yyyy|yy)\b/gi;
  const unjoin = (s) => String(s || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^A-Za-z0-9]+/g, ' ').trim().toLowerCase();
  const JAN_TO_DEC = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleString('en', { month: 'long' }).toLowerCase());

  // Which part of a date a control holds → { part, base, sure } or null. base: what is left of its label, "start date"
  function datePart({ kind, el }) {
    if (!['text', 'select', 'combo'].includes(kind) || el.tagName === 'TEXTAREA' || /^(date|month|email|tel|url)$/.test(el.type)) return null;
    const workday = [el.getAttribute('data-automation-id'), el.id].map((x) => String(x || '').match(/(?:dateSection|^)(month|day|year)-input$/i)).find(Boolean);
    if (workday) return { part: workday[1].toLowerCase(), base: '', sure: true };
    const bday = (el.getAttribute('autocomplete') || '').match(/^bday-(month|day|year)$/);
    if (bday) return { part: bday[1], base: 'birth date' };
    const label = norm(labelText(el));
    const rest = (t, word) => t.replace(new RegExp(`\\b${word}\\b`), ' ').replace(/\s+/g, ' ').trim().replace(/^(of|for) | (of|in)$/g, '');
    if (kind === 'select') { // a list of months, days or years says so itself
      const opts = [...el.options].map((o) => norm(o.text)).filter((t) => t && !PLACEHOLDER.test(t) && !PART[t]);
      const part = JAN_TO_DEC.every((m) => opts.some((t) => t.includes(m.slice(0, 3)))) ? 'month'
        : opts.length > 4 && opts.every((t) => /^(19|20)\d\d$/.test(t)) ? 'year' : opts.length === 31 && opts.every((t) => +t >= 1 && +t <= 31) ? 'day' : null;
      if (part) return { part, base: rest(label, part) };
    }
    const own = label || norm(el.getAttribute('placeholder'));
    if (PART[own]) return { part: PART[own], base: '' };
    const word = (t) => t.match(/\b(month|day|year)$/)?.[1] || t.match(/^(month|day|year)\b/)?.[1];
    if (own && word(own) && own.length < 60) return { part: word(own), base: rest(own, word(own)) };
    if (own) return null;
    const name = [el.name, el.id].map(unjoin).find(word);
    return name ? { part: word(name), base: '' } : null;
  }

  // The question above a group of date boxes
  function dateQuestion(els, base) {
    if (base) return /\bdate\b/.test(base) || /^(from|to)$/.test(base) ? base : base + ' date';
    const tidy = (t) => t.replace(/current value is.*$/i, ' ').replace(PART_WORD, ' ').replace(/[\s/.,:|-]+$/, '').replace(/\s+/g, ' ').trim();
    let node = els[0].parentElement;
    for (let i = 0; node && node !== document.body && i < 8; i++, node = node.parentElement) {
      const inside = [...node.querySelectorAll('input:not([type=hidden]), select, textarea')].filter(isVisible);
      if (inside.some((x) => !els.includes(x))) break;
      if (!els.every((x) => node.contains(x))) continue;
      const named = byIds(node.getAttribute('aria-labelledby'), node.getRootNode()) || node.getAttribute('aria-label') || '';
      const t = tidy(named) || tidy(textOf(node));
      if (/[a-z]{2}/i.test(t)) return clip(t, 220);
    }
    return tidy(contextText(els[0]));
  }

  // Neighbouring month, day and year boxes become one field, so a start date is asked for once
  function joinDates(fields) {
    const out = [];
    for (let i = 0; i < fields.length; i++) {
      const first = datePart(fields[i]);
      if (!first) { out.push(fields[i]); continue; }
      const parts = { [first.part]: fields[i] };
      let base = first.base;
      let n = i + 1;
      for (; n < fields.length; n++) {
        const next = datePart(fields[n]);
        if (!next || parts[next.part] || !!next.sure !== !!first.sure || (base && next.base && next.base !== base)) break;
        // Two boxes of different questions never share a small wrapper
        const box = first.sure && fields[i].el.closest('[data-automation-id^="formField"]');
        if (box && !box.contains(fields[n].el)) break;
        base = base || next.base;
        parts[next.part] = fields[n];
      }
      const group = fields.slice(i, n);
      const members = group.map((f) => f.el);
      const question = dateQuestion(members, base);
      const wrapper = members[0].closest('[data-automation-id^="formField"]')?.getAttribute('data-automation-id') || '';
      // "Total experience: [years] [months]" is a length of time, not a date
      const length = group.length > 1 && /experience|notice|duration|how (long|many)|period|tenure/i.test(question);
      if (length || (group.length < 2 && !first.sure) || !(parts.year || (parts.month && parts.day))) { if (length) group.forEach((f) => { f.length = true; f.d.display = clip(`${question} (${f.d.display.toLowerCase()})`, 90); }); out.push(...group); i = n - 1; continue; }
      out.push({
        kind: 'date', el: members[0], members, parts,
        d: {
          label: norm(question.replace(/\([^)]*\)/g, ' ')), attrs: unjoin(wrapper.replace(/^formField-?/, '') + ' ' + members[0].name).replace(PART_WORD, ' ').trim(), context: '',
          full: question, display: clip(question.charAt(0).toUpperCase() + question.slice(1) || 'Date', 90), autocomplete: '',
          required: group.some((f) => f.d.required) || /\*/.test(question),
        },
      });
      i = n - 1;
    }
    return out;
  }

  // → { shown, guessed } or null when a box didn't take its value
  async function fillDate(f, iso) {
    const m = String(iso).match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
    if (!m) return null;
    const value = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3] || 1) };
    for (const part of ['month', 'day', 'year']) {
      const box = f.parts[part];
      if (!box) continue;
      const { el } = box;
      const n = value[part];
      const right = (t) => { const s = norm(t); return s !== '' && (Number(s) === n || (part === 'year' && Number(s) === n % 100 && s.length === 2) || (part === 'month' && (s.startsWith(JAN_TO_DEC[n - 1].slice(0, 3)) || s.split(' ').includes(JAN_TO_DEC[n - 1])))); };
      if (box.kind === 'combo') {
        if (!(await fillCombobox(el, part === 'month' ? JAN_TO_DEC[n - 1] : String(n), 'date'))) return null;
        continue;
      }
      if (box.kind === 'select') {
        const opts = [...el.options];
        const o = opts.find((x) => right(x.text)) || opts.find((x) => right(x.value));
        if (!o) return null;
        el.focus({ preventScroll: true });
        setNativeValue(el, o.value);
        o.selected = true;
        fire(el, 'input', 'change');
        el.blur();
        await sleep(30);
        if (!right(el.options[el.selectedIndex]?.text) && !right(el.value)) return null;
        continue;
      }
      const text = part === 'year' ? (el.maxLength === 2 || norm(el.placeholder) === 'yy' ? String(n).slice(2) : String(n)) : String(n).padStart(2, '0');
      typeText(el, text);
      await sleep(30);
      if (right(el.value)) continue;
      // Some boxes only listen to typing
      el.focus({ preventScroll: true });
      el.select?.();
      document.execCommand('insertText', false, text);
      el.blur();
      await sleep(30);
      if (!right(el.value)) return null;
    }
    const shown = [f.parts.day && String(value.day), f.parts.month && JAN_TO_DEC[value.month - 1].slice(0, 3).replace(/^./, (c) => c.toUpperCase()), f.parts.year && value.year].filter(Boolean).join(' ');
    return { shown, guessed: !!(f.parts.day && !m[3]) };
  }

  // ---------------------------------------------------------------------------
  // Main: scan + fill
  // ---------------------------------------------------------------------------
  function buildFields() {
    const controls = collectControls().filter(isUsable);
    const fields = [];
    const seenGroups = new Set();
    for (const el of controls) {
      const type = (el.type || '').toLowerCase();
      if (el.tagName === 'INPUT' && (type === 'radio' || (type === 'checkbox' && el.name))) {
        const groupKey = el.form ? `${type}:${el.name}:${[...document.forms].indexOf(el.form)}` : `${type}:${el.name}`;
        const members = el.name
          ? [...(el.form || el.getRootNode()).querySelectorAll(`input[type="${type}"][name="${CSS.escape(el.name)}"]`)]
          : [el];
        if (el.name && seenGroups.has(groupKey)) continue;
        seenGroups.add(groupKey);
        if (type === 'checkbox' && members.length === 1) {
          fields.push({ kind: 'checkbox', el, d: describe(el) });
        } else {
          fields.push({ kind: type === 'radio' ? 'radio' : 'checkgroup', el, members, d: describe(el) });
        }
        continue;
      }
      if (type === 'checkbox') {
        fields.push({ kind: 'checkbox', el, d: describe(el) });
        continue;
      }
      if (type === 'file') {
        fields.push({ kind: 'file', el, d: describe(el) });
        continue;
      }
      if (el.tagName === 'SELECT') {
        fields.push({ kind: 'select', el, d: describe(el) });
        continue;
      }
      const role = el.getAttribute('role');
      const isCombo =
        role === 'combobox' ||
        (el.getAttribute('aria-haspopup') === 'listbox' && el.tagName !== 'INPUT') ||
        (el.tagName === 'INPUT' && el.getAttribute('aria-autocomplete') === 'list');
      if (isCombo && el.tagName !== 'TEXTAREA') {
        // buttons that open a listbox but sit inside another combobox are handled by it
        if (el.tagName !== 'INPUT' && el.querySelector('input')) continue;
        fields.push({ kind: 'combo', el, d: describe(el) });
        continue;
      }
      if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') fields.push({ kind: 'text', el, d: describe(el) });
    }
    return joinDates(fields);
  }

  function isFilled(f) {
    const el = f.el;
    if (f.kind === 'date') return Object.values(f.parts).every(isFilled);
    if (f.kind === 'radio' || f.kind === 'checkgroup') return f.members.some((m) => m.checked);
    if (f.kind === 'checkbox') return el.checked;
    if (f.kind === 'file') return el.files && el.files.length > 0;
    if (f.kind === 'select') {
      const o = el.options[el.selectedIndex];
      return !!(o && el.selectedIndex > 0 && o.value !== '' && !PLACEHOLDER.test(norm(o.text)));
    }
    if (f.kind === 'combo' && el.tagName !== 'INPUT') {
      const t = norm(textOf(el));
      return !!t && !PLACEHOLDER.test(t) && !/^select/.test(t);
    }
    return !!String(el.value || '').trim();
  }

  async function loadData() {
    const got = await chrome.runtime.sendMessage({ type: 'page:data' }).catch(() => null);
    return got && { profile: got.profile, settings: { overwrite: false, highlight: true, showPanel: true, ...got.settings } };
  }
  const loadResume = async () => (await chrome.runtime.sendMessage({ type: 'page:data', resume: true }).catch(() => null))?.resume;

  // Experience / education blocks: which entry field i belongs to
  const SECTION_MAP = {
    experience: { currentTitle: 'title', currentCompany: 'company', location: 'location', city: 'location', rangeStart: 'startDate', rangeEnd: 'endDate', availableStartDate: 'startDate', jobDescription: 'description', summary: 'description', currentlyHere: '__current' },
    education: { school: 'school', degree: 'degree', fieldOfStudy: 'fieldOfStudy', gpa: 'gpa', rangeStart: 'startDate', rangeEnd: 'endDate', graduationDate: 'endDate', availableStartDate: 'startDate' },
  };

  // Work out key + section + entry index for every field, in page order
  function plan(fields, profile) {
    const counters = {};
    for (const f of fields) {
      if (f.kind === 'file') continue;
      const section = sectionOf(f.el);
      const cls = classify(f.el, f.d, section);
      f.cls = cls;
      f.section = null;
      // "Earliest start date" and "Graduation date" on a page headed "My experience" are not about a job there
      const ownDate = section === 'experience' && (/graduat/.test(f.d.label) ? 'graduationDate' : /earliest|availab|when (can|could)/.test(f.d.label) ? 'availableStartDate' : '');
      if (ownDate && cls && ['rangeStart', 'rangeEnd', 'availableStartDate'].includes(cls.key)) { cls.key = ownDate; continue; }
      if (cls && !cls.unsure && section && SECTION_MAP[section][cls.key]) {
        const ck = section + ':' + cls.key;
        f.section = section;
        f.entryIndex = counters[ck] = ck in counters ? counters[ck] + 1 : 0;
        f.entryField = SECTION_MAP[section][cls.key];
      }
    }
    return fields;
  }

  function resolve(f, values, qa, profile) {
    const question = f.d.display;
    if (asksForId(f)) return { sensitive: true };
    if (f.length) return { key: 'yearsExperience', unsure: true };
    const cls = f.cls !== undefined ? f.cls : classify(f.el, f.d, sectionOf(f.el));
    if (f.section) {
      const list = profile[f.section] || [];
      const entry = list[f.entryIndex];
      const noun = f.section === 'experience' ? 'job' : 'education entry';
      if (!entry) return { key: cls.key, value: '', missing: true, reason: `Your profile has no ${ordinal(f.entryIndex + 1)} ${noun}` };
      if (f.entryField === '__current') return { key: 'currentlyHere', value: entry.endDate ? 'No' : 'Yes' };
      const v = entry[f.entryField];
      if (v == null || String(v).trim() === '') {
        if (f.entryField === 'endDate' && f.section === 'experience') return { key: cls.key, value: '', quiet: true, reason: 'Current job — no end date' };
        return { key: cls.key, value: '', missing: true };
      }
      return { key: cls.key, value: v };
    }
    const custom = customAnswer(question, qa);
    if (custom && custom.score >= 0.8) return { key: 'custom', value: custom.answer, source: `Saved answer: “${clip(custom.question, 50)}”` };
    if (cls && cls.unsure) return { key: cls.key, unsure: true };
    const derive = cls && window.__lazyFormFacts && DERIVED[cls.key];
    const fact = derive && derive(window.__lazyFormFacts, f.d.full, profile);
    if (fact) {
      // "If yes, give details" needs more than a Yes
      if (fact.value === 'Yes' && f.kind === 'text') return { key: cls.key, unsure: true, reason: 'Your answer is Yes — add the details yourself' };
      return { key: cls.key, value: '', ...fact };
    }
    if (cls && !cls.key.startsWith('range') && cls.key !== 'jobDescription' && cls.key !== 'currentlyHere') {
      const v = values[cls.key];
      if (v != null && String(v).trim() !== '') return { key: cls.key, value: v };
      return { key: cls.key, value: '', missing: true };
    }
    return null;
  }

  const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

  // Fields already handled once in this page; auto-apply mode never touches them again,
  // so a value the user changed or cleared is left alone.
  const touched = new WeakSet();
  // Drafted answers the user has looked at (clicked into or typed in)
  const readDrafts = new WeakSet();
  function watchDraft(el) {
    const seen = (e) => {
      if (!e.isTrusted) return;
      readDrafts.add(el);
      if (markTarget(el).hasAttribute(MARK_ATTR)) markTarget(el).setAttribute(MARK_ATTR, 'filled');
      ['pointerdown', 'keydown', 'input'].forEach((t) => el.removeEventListener(t, seen));
    };
    ['pointerdown', 'keydown', 'input'].forEach((t) => el.addEventListener(t, seen));
  }

  // Questions that want a written answer, not a detail from the profile
  const isEssay = (f) => f.kind === 'text' && (f.el.tagName === 'TEXTAREA' || (f.el.type === 'text' && f.d.display.length > 30))
    && !(f.el.maxLength > 0 && f.el.maxLength < 80);

  // What the page says about the job, so a draft can lead with the closest experience
  function jobContext() {
    let company = '';
    let job = '';
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const find = (n) => (Array.isArray(n) ? n.map(find).find(Boolean) : n && typeof n === 'object' ? (n['@type'] === 'JobPosting' ? n : find(n['@graph'])) : null);
        const p = find(JSON.parse(s.textContent));
        if (p) { company = p.hiringOrganization?.name || company; job = `${p.title || ''} ${String(p.description || '').replace(/<[^>]+>/g, ' ')}`; }
      } catch {}
    }
    if (!company) company = (document.title.match(/\bat ([A-Z][\w&.' ]{1,40}?)(?:\s[|–—-]|$)/) || [])[1] || '';
    if (!company) {
      const site = document.querySelector('meta[property="og:site_name"]')?.content || '';
      if (site.length < 40 && !/\b(careers?|jobs?|linkedin|indeed|greenhouse|lever|workday|workable|ashby|smartrecruiters|naukri|glassdoor|google forms)\b/i.test(site)) company = site;
    }
    if (!job) job = [...document.querySelectorAll('h1,h2,[class*="description" i],[id*="description" i]')].filter(isVisible).slice(0, 8).map((n) => textOf(n)).join(' ');
    return { company: String(company).trim(), job: job.slice(0, 6000) };
  }

  // The words on the page without the form, menus or anything typed. Copied into an empty
  // document first, so nothing loads or runs. Used only when AI answers are switched on.
  function pageCopy() {
    const copy = document.implementation.createHTMLDocument('').importNode(document.body, true);
    const drop = (what) => copy.querySelectorAll(what).forEach((n) => n.remove());
    drop(`script,style,noscript,svg,iframe,nav,footer,input,textarea,select,button,template,[contenteditable],[${UI_ATTR}]`);
    // Some sites put the whole page inside one form
    if ([...copy.querySelectorAll('form')].reduce((n, f) => n - f.textContent.length, copy.textContent.length) > 400) drop('form');
    const head = [...document.querySelectorAll('title,meta[name="description"],meta[property="og:site_name"],script[type="application/ld+json"]')].map((n) => n.outerHTML).join('\n');
    return (head.slice(0, 100000) + copy.innerHTML.replace(/ (class|style|data-[\w-]+|aria-[\w-]+)="[^"]*"/g, '')).slice(0, 300000);
  }

  // Set an answer without moving the cursor away from where the user is typing
  function setQuietly(el, value) {
    setNativeValue(el, value);
    fire(el, 'input', 'change');
  }
  let lastResult = null;
  let lastFields = [];
  let autoNext = true;
  const filledHere = new WeakSet();
  let running = false;
  let writing = 0; // answers still on their way from the AI service

  async function fill(opts = {}) {
    if (running) return { busy: true, fieldCount: 0, filled: [], skipped: [] };
    running = true;
    try {
      const data = await loadData();
      if (!data) return { refused: location.origin, fieldCount: buildFields().length, filled: [], skipped: [] };
      const { profile, settings } = data;
      DATE_PREF = settings.dateFormat || 'auto';
      const values = flatten(profile);
      const qa = profile.customQA || [];
      const fields = plan(buildFields(), profile);
      lastFields = fields;
      autoNext = settings.autoNext !== false;
      const filled = [];
      const skipped = [];
      if (settings.highlight) { ensureStyle(); if (!opts.onlyNew) clearMarks(); }

      const mark = (f, state) => settings.highlight && (f.kind === 'date' ? f.members : [f.el]).forEach((el) => markTarget(el).setAttribute(MARK_ATTR, state));
      const done = (f, key, value) => { filled.push({ label: f.d.display, key, value: clip(value, 60) }); filledHere.add(f.el); mark(f, 'filled'); };
      const skip = (f, reason, attention = false) => {
        skipped.push({ label: f.d.display, reason, required: !!f.d.required, attention: attention || !!f.d.required, el: f.el });
        if (attention || f.d.required) mark(f, 'review');
      };
      const focused = document.activeElement;
      const essays = [];

      for (const f of fields) {
        if (opts.onlyNew && (touched.has(f.el) || f.el === focused || (f.kind === 'date' && f.members.includes(focused)))) continue;
        touched.add(f.el);
        if (f.members) f.members.forEach((m) => touched.add(m));
        // A date the user has begun is theirs to finish
        if (!settings.overwrite && (f.kind === 'date' ? Object.values(f.parts).some(isFilled) : isFilled(f))) { continue; }

        if (f.kind === 'file') {
          const what = norm(f.d.label + ' ' + f.d.attrs + ' ' + f.d.context);
          const isResume = /resume|\bcv\b|curriculum|r sum/.test(what) || (!/cover|photo|image|avatar|transcript|portfolio|certificate|id proof|passport|document/.test(what) && fields.filter((x) => x.kind === 'file').length === 1);
          const resume = isResume ? await loadResume() : null;
          if (resume?.dataUrl) {
            try { done(f, 'resume', await attachResume(f.el, resume)); }
            catch { skip(f, 'Could not attach your resume here — upload it manually', true); }
          } else if (isResume) skip(f, 'Add your resume in LazyForm settings', true);
          else skip(f, 'File upload — attach manually', f.d.required);
          continue;
        }

        const r = resolve(f, values, qa, profile);
        if (r && r.sensitive) { skip(f, 'Sensitive (ID, bank or card details) — LazyForm never fills these', true); continue; }

        if (f.kind === 'checkbox') {
          const q = f.d.label || f.d.context;
          if (CONSENT_RE.test(q)) { skip(f, 'Consent / declaration — tick it yourself after reading', true); continue; }
          if (r && !r.unsure && !r.missing && !r.quiet && (YES_NO_KEYS.has(r.key) || r.key === 'custom' || r.key === 'currentlyHere')) {
            const want = yesish(r.value) || /^(true|y)$/i.test(r.value);
            if (want !== f.el.checked) f.el.click();
            done(f, r.key, want ? 'Checked' : 'Unchecked');
          } else if (f.d.required) skip(f, 'Unrecognised checkbox', true);
          continue;
        }

        if (isEssay(f) && (!r || r.unsure || (r.missing && !f.section))) { essays.push({ f, r }); continue; }
        if (r && r.unsure) { skip(f, r.reason || `Not sure what this asks (maybe your ${KEY_LABELS[r.key] || r.key}) — answer it yourself`, true); continue; }
        if (!r) { skip(f, 'No matching info in your profile', f.d.required); continue; }
        if (r.quiet) continue;
        if (r.missing) { skip(f, r.reason || `Add your ${KEY_LABELS[r.key] || r.key} in LazyForm to fill this`, f.d.required || r.key === 'authorizedWithoutSponsorship'); continue; }
        if (f.kind === 'date') {
          const got = await fillDate(f, r.value);
          if (!got) { skip(f, 'Couldn’t set this date — type it yourself', true); continue; }
          done(f, r.key, got.shown);
          if (got.guessed) {
            skipped.push({ label: f.d.display, reason: 'Your profile has no day, so this says the 1st — check it', required: !!f.d.required, attention: true, el: f.el });
            mark(f, 'review');
          }
          continue;
        }
        const value = adaptValue(f.el, r.key, r.value);

        if (f.kind === 'select') {
          const options = [...f.el.options].map((o) => ({ text: o.text, value: o.value, ref: o }));
          const choice = pickOption(options, value, r.key);
          if (!choice) { skip(f, `No option matches “${clip(value, 30)}”`, true); continue; }
          f.el.focus();
          setNativeValue(f.el, choice.value);
          choice.ref.selected = true;
          fire(f.el, 'input', 'change');
          f.el.blur();
          done(f, r.key, choice.text);
          continue;
        }

        if (f.kind === 'radio' || f.kind === 'checkgroup') {
          const options = f.members.map((m) => ({ text: optionLabel(m), value: m.value, ref: m }));
          const want = f.kind === 'checkgroup' ? String(value).split(/\s*[,;]\s*/) : [value];
          const picks = want.map((w) => pickOption(options, w, r.key)).filter(Boolean);
          if (!picks.length) { skip(f, `No option matches “${clip(value, 30)}”`, true); continue; }
          picks.forEach((p) => { if (!p.ref.checked) p.ref.click(); });
          done(f, r.key, picks.map((p) => p.text).join(', '));
          continue;
        }

        if (f.kind === 'combo') {
          try {
            const got = await fillCombobox(f.el, value, r.key);
            if (got === 'typed') {
              done(f, r.key, value);
              skipped.push({ label: f.d.display, reason: 'Typed — if the site shows suggestions, pick one', required: !!f.d.required, attention: true, el: f.el });
              mark(f, 'review');
            } else if (got) done(f, r.key, got);
            else skip(f, `Couldn't pick “${clip(value, 30)}” in this dropdown — choose it yourself`, true);
          } catch { skip(f, 'Dropdown needs manual selection', true); }
          continue;
        }

        if (f.kind === 'text') {
          if (r.key === 'email' && f.el.type && !/email|text/.test(f.el.type)) { skip(f, 'Unexpected field type'); continue; }
          typeText(f.el, value);
          done(f, r.key, value);
        }
      }

      let better = null;
      if (essays.length) {
        const questions = essays.map(({ f }) => ({ text: f.d.display, max: f.el.maxLength }));
        const context = jobContext();
        let res = null;
        try { res = await chrome.runtime.sendMessage({ type: 'story:draft', questions, ...context }); } catch {}
        const coming = [];
        essays.forEach(({ f, r }, i) => {
          const d = res?.drafts?.[i];
          if (isFilled(f) || !f.el.isConnected) return; // the user got there first
          const more = !!res?.more?.[i];
          if (d?.text) {
            typeText(f.el, d.text);
            filled.push({ label: f.d.display, key: 'draft', value: clip(d.text, 60) });
            filledHere.add(f.el);
            watchDraft(f.el);
            skipped.push({ label: f.d.display, reason: d.prepared ? `From ${d.source} — read it before you send` : d.own ? 'Your saved answer — check it fits this question' : `Draft from ${d.source} — read it before you send`, required: !!f.d.required, attention: true, draft: true, el: f.el });
            mark(f, 'review');
          } else {
            const known = r && (r.reason || (r.unsure ? `Not sure what this asks (maybe your ${KEY_LABELS[r.key] || r.key}) — answer it yourself` : `Add your ${KEY_LABELS[r.key] || r.key} in LazyForm to fill this`));
            skip(f, d?.reason || known || 'No matching info in your profile', !!d?.human || !!(r && r.unsure));
          }
          if (more) { const line = skipped[skipped.length - 1]; coming.push({ f, line, was: line.reason, placed: f.el.value, question: questions[i] }); line.reason = 'Writing a better answer…'; }
        });
        if (coming.length) better = () => improve(coming, context, settings, opts, mark);
      }

      // Keep a running list for the page so auto-apply mode can show everything left to do
      if (opts.onlyNew && lastResult) {
        const stillOpen = lastResult.skipped.filter((s) => s.el && s.el.isConnected && (s.draft ? !readDrafts.has(s.el) : !isFilledEl(s.el)));
        lastResult = { filled: lastResult.filled.concat(filled), skipped: stillOpen.concat(skipped) };
      } else {
        lastResult = { filled, skipped };
      }

      const result = {
        url: location.href,
        frame: window.top === window ? 'top' : 'frame',
        fieldCount: fields.length,
        filled,
        skipped: skipped.map(({ el, ...rest }) => rest),
        pageNeeds: lastResult.skipped.filter((s) => s.attention).length,
      };
      if (settings.showPanel && !opts.silent && fields.length) showPanel(lastResult);
      better?.();
      return result;
    } finally {
      running = false;
    }
  }

  // Swap in the AI service's answers when they arrive, except where the user has already started
  async function improve(coming, context, settings, opts, mark) {
    writing++;
    let res = null;
    try { res = await chrome.runtime.sendMessage({ type: 'story:write', questions: coming.map((c) => c.question), company: context.company, html: pageCopy() }); } catch {}
    coming.forEach(({ f, line, was, placed }, i) => {
      line.reason = was;
      const a = res?.answers?.[i];
      if (!a?.text) { if (res?.error) line.reason += ` (${res.error})`; return; }
      if (!f.el.isConnected || readDrafts.has(f.el) || f.el === document.activeElement || f.el.value !== placed) return;
      setQuietly(f.el, a.text);
      if (!line.draft) { lastResult?.filled.push({ label: f.d.display, key: 'draft', value: clip(a.text, 60) }); filledHere.add(f.el); watchDraft(f.el); }
      Object.assign(line, { reason: `Written from ${a.source} — read it before you send`, attention: true, draft: true });
      mark(f, 'review');
    });
    writing--;
    if (settings.showPanel && !opts.silent && lastResult && document.getElementById('lazyform-panel-host')) showPanel(lastResult);
    window.__lazyFormSession?.again?.();
  }

  // Styled dropdowns empty their text box after a pick and show the choice next to it
  const answered = (f) => isFilled(f) || (f.kind === 'combo' && (filledHere.has(f.el) || !!f.el.closest('[class*="control" i]')?.querySelector('[class*="single-value" i], [class*="singleValue"], [class*="multi-value" i], [class*="multiValue"]')));

  // Is this step finished, so auto-apply may press Next? Only when nothing is left for the user.
  function step() {
    const fields = lastFields.filter((f) => f.el.isConnected && isUsable(f.el));
    const heads = [...document.querySelectorAll('h1,h2,h3,legend')].filter(isVisible).map((n) => textOf(n)).join('|').slice(0, 400);
    const optionalOptIn = (s) => !s.required && s.el.type === 'checkbox' && /subscribe|newsletter|marketing|text messages|\bsms\b|future (job|role|opportunit|opening)|talent (pool|community|network)/.test(norm(s.label));
    const open = lastResult
      ? lastResult.skipped.filter((s) => s.attention && fields.some((f) => f.el === s.el && (s.draft ? !readDrafts.has(f.el) : !answered(f))) && !optionalOptIn(s))
      : [];
    const empty = fields.filter((f) => f.d.required && !answered(f));
    const invalid = fields.some((f) => (f.kind === 'date' ? f.members : [f.el]).some((el) => el.getAttribute('aria-invalid') === 'true' || (el.willValidate && !el.validity.valid)));
    const password = [...document.querySelectorAll('input[type=password]')].some(isVisible);
    return {
      id: location.pathname + '#' + heads + '#' + fields.map((f) => f.kind + f.d.display).join('|'),
      ready: autoNext && !running && !writing && !password && !invalid && !open.length && !empty.length && fields.length > 0,
      filled: fields.some((f) => filledHere.has(f.el)),
      els: fields.flatMap((f) => (f.kind === 'date' ? f.members : [f.el])),
      uploaded: fields.some((f) => f.kind === 'file' && isFilled(f)),
    };
  }

  function isFilledEl(el) {
    if (el.type === 'checkbox' || el.type === 'radio') return el.name ? !!document.querySelector(`input[name="${CSS.escape(el.name)}"]:checked`) : el.checked;
    if (el.tagName === 'SELECT') return el.selectedIndex > 0;
    if (el.type === 'file') return el.files && el.files.length > 0;
    return !!String(el.value || '').trim();
  }

  // Quick count used by auto-detect and the popup
  function scan() {
    const fields = buildFields();
    const keys = new Set();
    fields.forEach((f) => {
      if (f.kind === 'file') return;
      const c = classify(f.el, f.d, sectionOf(f.el));
      if (c && !c.unsure) keys.add(c.key);
    });
    const hasPassword = !!document.querySelector('input[type=password]');
    return {
      fields: fields.length,
      recognised: keys.size,
      keys: [...keys],
      looksLikeApplication: keys.size >= 3 && !(hasPassword && fields.length < 6),
    };
  }

  // Answers the user typed themselves into questions LazyForm didn't recognise
  function capture() {
    const fields = buildFields();
    const out = [];
    return loadData().then((data) => {
      if (!data) return [];
      const { profile } = data;
      const values = flatten(profile);
      const qa = profile.customQA || [];
      for (const f of fields) {
        if (f.kind === 'file' || f.kind === 'date' || !isFilled(f)) continue;
        if (asksForId(f) || (f.el.type || '') === 'password') continue;
        plan([f], profile);
        const r = resolve(f, values, qa, profile);
        if (r && !r.unsure) continue; // a known profile field — better saved in the profile itself
        let answer = '';
        if (f.kind === 'select') answer = f.el.options[f.el.selectedIndex]?.text || '';
        else if (f.kind === 'radio' || f.kind === 'checkgroup') answer = f.members.filter((m) => m.checked).map(optionLabel).join(', ');
        else if (f.kind === 'checkbox') { if (CONSENT_RE.test(f.d.label)) continue; answer = f.el.checked ? 'Yes' : 'No'; }
        else if (f.kind === 'combo' && f.el.tagName !== 'INPUT') answer = textOf(f.el);
        else answer = f.el.value;
        answer = String(answer).trim();
        const question = f.d.display;
        if (!answer || !question || question === 'Unlabelled field' || answer.length > 4000) continue;
        if (/^\d{9,}$/.test(answer.replace(/[\s-]/g, ''))) continue; // long digit strings look like ID / account numbers
        out.push({ question, answer });
      }
      return out;
    });
  }

  window.__lazyForm = { fill, scan, capture, step, isVisible, textOf, showPanel: () => lastResult && showPanel(lastResult), version: 2 };
})();
