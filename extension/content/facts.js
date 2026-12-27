/*
 * Answers that depend on which company or country the form is about:
 * "Have you worked here before?", "Will you need sponsorship in Canada?",
 * "Are you a US citizen?". Worked out from the profile, the question and the
 * page. When something is unclear the answer is "unsure", never a guess.
 */
(() => {
  if (window.__lazyFormFacts) return;

  const squash = (s) => String(s || '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const words = (s) => ` ${String(s || '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  const yes = { value: 'Yes' };
  const no = { value: 'No' };
  const unsure = (reason) => ({ unsure: true, reason });

  // ------------------------------------------------------------------ countries
  const EU = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ');
  const NAMES = new Map(); // " united states " → US
  {
    const display = new Intl.DisplayNames(['en'], { type: 'region' });
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    // Also a US state, a UK island or a person's name, so a question that says it is not clear enough
    const skip = new Set(['Georgia', 'Jersey', 'Jordan', 'Chad', 'World', 'Unknown Region', 'European Union', 'Eurozone', 'United Nations']);
    for (const a of A) for (const b of A) {
      let name;
      try { name = display.of(a + b); } catch { continue; }
      if (!name || name === a + b || skip.has(name) || /^(EU|EZ|UN|UK|X[A-Z]|ZZ|Q[M-Z]|A[A]|SU|DD|YU|CS|TP|ZR|BU|FX|NT|DY|HV|NH|RH|VD|YD|AN)$/.test(a + b)) continue;
      NAMES.set(words(name), a + b);
    }
    const more = {
      US: ['united states of america', 'usa', 'america', 'u s', 'u s a', 'american'], GB: ['uk', 'u k', 'great britain', 'britain', 'england', 'scotland', 'wales', 'northern ireland', 'british'],
      AE: ['uae', 'emirates', 'emirati'], NL: ['holland', 'dutch'], KR: ['korea', 'republic of korea', 'korean'], CZ: ['czech republic', 'czech'], TR: ['turkey', 'turkish'], VN: ['vietnamese', 'viet nam'],
      HK: ['hong kong'], MO: ['macau', 'macao'], IN: ['indian'], CA: ['canadian'], AU: ['australian'], DE: ['german'], FR: ['french'], CN: ['chinese'], PK: ['pakistani'], BD: ['bangladeshi'],
      NG: ['nigerian'], IE: ['irish'], IT: ['italian'], ES: ['spanish'], PT: ['portuguese'], BR: ['brazilian'], MX: ['mexican'], PH: ['filipino'], JP: ['japanese'], SG: ['singaporean'],
      NP: ['nepali', 'nepalese'], LK: ['sri lankan'], ZA: ['south african'], NZ: ['new zealander'], KE: ['kenyan'], EG: ['egyptian'], PL: ['polish'], UA: ['ukrainian'], RU: ['russian'],
    };
    Object.entries(more).forEach(([code, list]) => list.forEach((n) => NAMES.set(words(n), code)));
    NAMES.set(' eu ', 'EU');
    NAMES.set(' e u ', 'EU');
    NAMES.set(' european union ', 'EU');
  }
  const LONGEST = [...NAMES.keys()].sort((a, b) => b.length - a.length);

  // Names in the order of length, so "South Korea" is not also read as "Korea"
  function countriesIn(raw) {
    // "us" in lower case is the pronoun
    let text = words(String(raw || '').replace(/\bU\.?S\.?(A\.?)?(?![A-Za-z])/g, ' United States '));
    const found = new Set();
    for (const name of LONGEST) {
      if (!text.includes(name)) continue;
      found.add(NAMES.get(name));
      text = text.split(name).join(' | ');
    }
    return [...found];
  }

  const covers = (mine, code) => mine.includes(code) || (mine.includes('EU') && EU.includes(code));

  // The country the job is in, when the page says so
  function jobCountries() {
    const found = new Set();
    const read = (node) => {
      if (Array.isArray(node)) return node.forEach(read);
      if (!node || typeof node !== 'object') return;
      if (node['@graph']) read(node['@graph']);
      if (![].concat(node['@type'] || []).includes('JobPosting')) return;
      [].concat(node.jobLocation || []).forEach((l) => {
        const c = l?.address?.addressCountry;
        const name = typeof c === 'object' ? c?.name : c;
        if (!name) return;
        if (/^[A-Z]{2}$/.test(name)) found.add(name === 'UK' ? 'GB' : name);
        else countriesIn(name).forEach((x) => found.add(x));
      });
    };
    document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => { try { read(JSON.parse(s.textContent)); } catch {} });
    if (!found.size) {
      document.querySelectorAll('.job__location, .job-location, .posting-categories .location, .app-title + .location, #header .location, [itemprop="jobLocation"], [data-automation-id="locations"]').forEach((n) => {
        if (n.textContent.length < 200) countriesIn(n.textContent).forEach((x) => found.add(x));
      });
    }
    return [...found];
  }

  // key: authorizedToWork | requireSponsorship | authorizedWithoutSponsorship.
  // null = nothing to go on, so the saved Yes / No is used.
  function workRights(raw, key, profile) {
    const mine = countriesIn(profile.workCountries);
    if (!mine.length) return null;
    // Examples in brackets ("H-1B, US only") don't say where the job is
    let asked = countriesIn(String(raw).replace(/\([^)]*\)?/g, ' '));
    if (!asked.length) asked = jobCountries();
    if (!asked.length) return null;
    const ok = asked.filter((c) => covers(mine, c)).length;
    if (ok && ok < asked.length) return unsure('It names several countries and you can only work in some of them');
    return (ok > 0) === (key !== 'requireSponsorship') ? yes : no;
  }

  // "Are you a US citizen?"
  function citizenOf(raw, profile) {
    const asked = countriesIn(raw);
    const mine = countriesIn(profile.nationality);
    if (!asked.length || !mine.length) return null;
    if (asked.some((c) => mine.includes(c) || (c === 'EU' && mine.some((m) => EU.includes(m))))) return yes;
    return no;
  }

  // ------------------------------------------------------------------ past employers
  const SUFFIX = /\b(inc|incorporated|llc|ltd|limited|pvt|private|plc|gmbh|corp|corporation|co|company|s ?a|ag|bv|the)\b/g;
  const bare = (s) => words(words(s).replace(SUFFIX, ' '));

  const pageName = () => [
    document.title, location.hostname, location.pathname, location.search,
    document.querySelector('meta[property="og:site_name"]')?.content, document.querySelector('h1')?.textContent,
  ].join(' ');

  // Which company the question means: { name } | { here: true } | null
  function companyIn(raw) {
    const m = String(raw).match(/\b(?:worked|work|working|employed|employee|engaged|consulted|contractor)\b[^?]*?\b(?:at|for|by|of|with|here)\b\s*(.*)/i);
    if (!m) return null;
    const rest = m[1].replace(/^the\s+/i, '');
    if (/\bhere\b/i.test(m[0]) || /^(us|our|this (company|organi[sz]ation|firm|employer)|company)\b/i.test(rest)) return { here: true };
    const name = rest.match(/^[A-Z0-9][\p{L}\p{N}&.'’-]*(?:\s+(?:&|of|and)?\s*[A-Z0-9][\p{L}\p{N}&.'’-]*)*/u);
    return name ? { name: name[0].replace(/[.'’]+$/, '') } : null;
  }

  function workedHere(raw, profile) {
    const jobs = (profile.experience || []).filter((j) => j && j.company);
    if (profile.currentCompany && !jobs.some((j) => squash(j.company) === squash(profile.currentCompany))) jobs.unshift({ company: profile.currentCompany });
    const complete = profile.workHistoryComplete === 'Yes';
    if (complete && !jobs.length) return no; // never had a job, so never worked for anyone

    const about = companyIn(raw);
    if (!about) return unsure('Not clear which company it means');
    const page = pageName();
    // "Have you worked at a Big 4 firm?" is not about this employer
    if (about.name && !squash(page).includes(squash(bare(about.name)))) return unsure(`Not clear whether ${about.name} is this company`);

    const target = about.name ? bare(about.name) : null;
    const same = target && jobs.filter((j) => bare(j.company) === target);
    if (same && same.length) {
      if (/\b(within|last|past|since)\b.{0,20}\b(\d+|month|year|day)/i.test(raw)) return unsure('It asks about a time period — check your dates');
      const nowOnly = /\b(currently|current|now)\b/i.test(raw) && !/\b(ever|previous(ly)?|before|past|former(ly)?|have you)\b/i.test(raw);
      return nowOnly && same.every((j) => j.endDate) ? no : yes;
    }
    const near = target
      ? jobs.some((j) => target.includes(bare(j.company)) || bare(j.company).includes(target))
      : jobs.some((j) => words(page).includes(bare(j.company)) || squash(location.hostname).includes(squash(bare(j.company))));
    if (near || jobs.some((j) => words(raw).includes(bare(j.company)))) return unsure('It may be one of your past employers');
    if (!complete) return { missing: true, reason: 'In LazyForm, say whether your work experience list is complete to answer this' };
    if (/affiliat|subsidiar|acquired|parent compan|sister compan|entit(y|ies)|group compan|\bbrands?\b|predecessor|agency|staffing|government|federal|customer|competitor| or (a|an|any|one|its|our) |\/[A-Z]/i.test(raw)) {
      return unsure('It also asks about related companies');
    }
    return no;
  }

  window.__lazyFormFacts = { workedHere, workRights, citizenOf, countriesIn };
})();
