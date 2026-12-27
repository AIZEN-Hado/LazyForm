/*
 * The only places where LazyForm goes online:
 *  get()  opens a public page, without cookies and without saying where the visit came from.
 *  ask()  sends a question to OpenRouter with the user's own key, and only once they switched it on.
 */
import { companyUrl } from './sites.js';

// site: the address came from a web page, not from the user, so it has to stay on the public web
export async function get(url, { accept, site = false, max = 400000 } = {}) {
  if (site && !companyUrl(url)) throw new Error('That address can’t be opened');
  const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: accept ? { Accept: accept } : {}, signal: AbortSignal.timeout(15000) });
  if (r.status === 403 || r.status === 429) throw new Error('That site is limiting requests. Try again in an hour');
  if (r.status === 404) throw new Error('Not found');
  if (!r.ok) throw new Error('The site answered with error ' + r.status);
  if (site && r.url && !companyUrl(r.url)) throw new Error('That address can’t be opened');
  return (await r.text()).slice(0, max);
}

const API = 'https://openrouter.ai/api/v1/';
export async function ask(path, key, body, ms = 60000) {
  let r;
  try {
    r = await fetch(API + path, {
      method: body ? 'POST' : 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(ms),
      headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) { throw new Error(e.name === 'TimeoutError' ? 'OpenRouter took too long' : 'Couldn’t reach OpenRouter'); }
  if (r.status === 401) throw new Error('OpenRouter didn’t accept that key');
  if (r.status === 402) throw new Error('OpenRouter says this key has no allowance left');
  if (r.status === 429) throw new Error('The free limit is used up for now. Try again later');
  if (r.status === 404) throw new Error('None of the approved free models is available right now');
  if (!r.ok) throw new Error('OpenRouter answered with error ' + r.status);
  return r.text();
}
