// Job-application platforms a career page commonly hands you off to.
export const ATS_DOMAINS = [
  'greenhouse.io', 'lever.co', 'ashbyhq.com', 'myworkdayjobs.com', 'myworkday.com', 'workday.com', 'myworkdaysite.com',
  'smartrecruiters.com', 'icims.com', 'taleo.net', 'successfactors.com', 'successfactors.eu', 'sapsf.com', 'sapsf.eu',
  'jobvite.com', 'bamboohr.com', 'workable.com', 'recruitee.com', 'breezy.hr', 'applytojob.com', 'teamtailor.com',
  'personio.de', 'personio.com', 'freshteam.com', 'zohorecruit.com', 'zohorecruit.in',
  'darwinbox.in', 'darwinbox.com', 'keka.com', 'rippling.com', 'rippling-ats.com', 'dover.com', 'wellfound.com',
  'jazzhr.com', 'paylocity.com', 'adp.com', 'ultipro.com', 'ukg.com', 'avature.net', 'eightfold.ai', 'phenompeople.com',
  'hirebridge.com', 'pinpointhq.com', 'homerun.co', 'comeet.com', 'comeet.co', 'gem.com', 'hire.trakstar.com',
];

const on = (list, host) => list.some((d) => host === d || host.endsWith('.' + d));
// Oracle's job sites share an address with storage that anyone can put a page on: only "….fa.….oraclecloud.com" is recruiting
export const isAts = (host) => on(ATS_DOMAINS, host) || /^[a-z0-9-]+\.fa\.([a-z0-9-]+\.)*oraclecloud\.com$/.test(host);

// Job boards and social sites: a link to one of these is not the company's own website
const OTHERS = ['linkedin.com', 'indeed.com', 'glassdoor.com', 'naukri.com', 'monster.com', 'ziprecruiter.com', 'internshala.com', 'instahyre.com', 'foundit.in', 'dice.com',
  'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'youtube.com', 'tiktok.com', 'threads.net', 'bsky.app', 'medium.com', 'github.com', 'crunchbase.com', 'wikipedia.org', 'google.com',
  'apple.com/app-store', 'g.co', 'bit.ly', 't.co', 'cookiebot.com', 'onetrust.com'];
export const isBoard = (host) => on(OTHERS, host);

/*
 * A company's website, or '' when the address shouldn't be opened.
 * A job page can name any address as "the company", so only ordinary public websites pass:
 * no numbers for a host, no ports, no names used inside home and office networks.
 */
export function companyUrl(address) {
  let u;
  try { u = new URL(address); } catch { return ''; }
  if (u.protocol === 'http:') u.protocol = 'https:';
  const host = u.hostname;
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return '';
  if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(host)) return '';
  if (/\.(local|localhost|localdomain|internal|intranet|private|lan|corp|home|arpa|onion)$/i.test(host)) return '';
  u.hash = '';
  return u.href;
}
