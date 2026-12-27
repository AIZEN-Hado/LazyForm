/*
 * The only places where LazyForm goes online:
 *  get()  opens a public page, without cookies and without saying where the visit came from.
 *  ask()  sends a question to the AI service the user chose, with their own key, and only once they switched it on.
 */
import { companyUrl } from './sites.js';

// Reads an answer up to a length, so an endless one can't fill the computer's memory
async function read(r, max) {
  const reader = r.body?.getReader();
  if (!reader) return '';
  const words = new TextDecoder();
  let out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return (out + words.decode()).slice(0, max);
    out += words.decode(value, { stream: true });
    if (out.length >= max) { reader.cancel().catch(() => {}); return out.slice(0, max); }
  }
}

// site: the address came from a web page, not from the user, so it has to stay on the public web
export async function get(url, { accept, site = false, max = 400000 } = {}) {
  if (site && !companyUrl(url)) throw new Error('That address can’t be opened');
  const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: accept ? { Accept: accept } : {}, signal: AbortSignal.timeout(15000) });
  if (r.status === 403 || r.status === 429) throw new Error('That site is limiting requests. Try again in an hour');
  if (r.status === 404) throw new Error('Not found');
  if (!r.ok) throw new Error('The site answered with error ' + r.status);
  if (site && r.url && !companyUrl(r.url)) throw new Error('That address can’t be opened');
  return read(r, max);
}

// service: from lib/providers.js, { name, url, key, headers, local }. The key goes to that address and nowhere else.
export async function ask(service, path, body, ms = 150000) {
  const { name } = service;
  if (!service.url) throw new Error('Type the address of your AI service first');
  let r;
  let text;
  try {
    r = await fetch(service.url + path, {
      method: body ? 'POST' : 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: AbortSignal.timeout(ms),
      headers: { ...service.headers, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    text = await read(r, 8000000);
  } catch (e) { throw new Error(e.name === 'TimeoutError' ? `${name} took too long` : `Couldn’t reach ${name}${service.local ? '. Is it running, and does it accept browser extensions?' : ''}`); }
  if (r.ok) return text;
  let said = '';
  try { const j = [JSON.parse(text)].flat()[0]; said = String(j.error?.metadata?.raw || j.error?.message || (typeof j.error === 'string' ? j.error : '') || j.message || ''); } catch {}
  if (service.key) said = said.split(service.key).join('[key]');
  said = said.replace(/\s+/g, ' ').trim().slice(0, 180);
  const big = r.status === 413 || (r.status === 400 && /context|too (long|large|many)|maximum.{0,30}tokens|token limit/i.test(said));
  const wrong = r.status === 401 || (r.status === 400 && /api.?key/i.test(said)); // Google answers 400 to a wrong key
  const why = wrong ? `${name} didn’t accept that key`
    : big ? `Your background is too long for this model. Pick a bigger one`
      : r.status === 402 || /insufficient.{0,12}(quota|balance|credit)|credit balance is too low/i.test(said) ? `${name} says this key has no credit left`
        : r.status === 429 ? `${name}’s limit is used up for now. Try again later`
          : r.status === 403 ? (service.local ? `${name} turned LazyForm away. It has to be told to accept browser extensions` : `${name} doesn’t allow this key to do that${said ? ': ' + said : ''}`)
            : r.status === 404 && service.openrouter ? 'Nobody offers that model without training on your text. Pick another one'
              : `${name} answered with error ${r.status}${said ? ': ' + said : ''}`;
  throw Object.assign(new Error(why.replace(/[.\s]+$/, '')), { big });
}
