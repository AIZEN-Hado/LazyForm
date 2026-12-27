/*
 * The AI services a user can bring a key for. LazyForm has no key of its own.
 * Every service speaks one of two languages: OpenAI's chat format, or Anthropic's.
 * No model list is kept here, because names change every few weeks: the service is asked
 * which models the key can use, and `prefer` only decides which one is picked first.
 */
export const FREE = {
  // OpenRouter's free models, checked on 27 December 2026 against the data policy listed for each.
  // Most free models train on what they are sent, so only these two are offered as free choices.
  'free:private': { name: 'GLM 5.3, free. Doesn’t store what you send', ids: ['z-ai/glm-5.3:free'], reasoning: { effort: 'low', exclude: true } },
  'free:fast': { name: 'Gemma 4, free. Google keeps requests up to 55 days, doesn’t train on them', ids: ['google/gemma-4-31b-it:free', 'google/gemma-4-26b-a4b-it:free'], reasoning: { enabled: false } },
};

const GENERAL = 'What happens to your text depends on your account there. Free plans often keep it or train on it, so check before you send a resume.';
export const PROVIDERS = {
  openrouter: { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1/', key: /^sk-or-/, looks: 'sk-or-…', keys: 'https://openrouter.ai/settings/keys', prefer: [],
    note: 'One key for hundreds of models, two of them free here. LazyForm asks OpenRouter to use only companies that don’t train on your text.' },
  openai: { name: 'OpenAI', url: 'https://api.openai.com/v1/', key: /^sk-(proj|svcacct|admin)-/, looks: 'sk-…', keys: 'https://platform.openai.com/api-keys', prefer: [/^gpt-[\d.]+-terra$/, /^gpt-[\d.]+-sol$/, /^gpt-[\d.]+(-mini)?$/, /^gpt-/], note: GENERAL },
  anthropic: { name: 'Anthropic (Claude)', url: 'https://api.anthropic.com/v1/', key: /^sk-ant-/, looks: 'sk-ant-…', keys: 'https://platform.claude.com/settings/keys', prefer: [/^claude-opus-/, /^claude-/], anthropic: true, note: GENERAL },
  google: { name: 'Google Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai/', key: /^AIza/, looks: 'AIza…', keys: 'https://aistudio.google.com/apikey', prefer: [/^gemini-[\d.]+-flash$/, /^gemini-.*flash/, /^gemini-/],
    note: 'On Google’s free plan, people at Google may read what you send, and its terms ask you not to send personal information. Use a key from a project with billing switched on.' },
  groq: { name: 'Groq', url: 'https://api.groq.com/openai/v1/', key: /^gsk_/, looks: 'gsk_…', keys: 'https://console.groq.com/keys', prefer: [/gpt-oss-120b$/, /gpt-oss/], note: GENERAL + ' Groq’s free plan allows little text a minute, so LazyForm may have to shorten your background.' },
  xai: { name: 'xAI (Grok)', url: 'https://api.x.ai/v1/', key: /^xai-/, looks: 'xai-…', keys: 'https://console.x.ai', prefer: [/^grok-[\d.]+$/, /^grok-/], note: GENERAL },
  mistral: { name: 'Mistral', url: 'https://api.mistral.ai/v1/', looks: 'your key', keys: 'https://console.mistral.ai/api-keys', prefer: [/^mistral-large-latest$/, /^mistral-medium-latest$/, /^mistral-/], note: GENERAL },
  deepseek: { name: 'DeepSeek', url: 'https://api.deepseek.com/v1/', looks: 'sk-…', keys: 'https://platform.deepseek.com/api_keys', prefer: [/^deepseek-chat$/, /^deepseek-v[\d.]+-flash$/, /^deepseek/], note: GENERAL },
  custom: { name: 'Another service, or a model on this computer', url: '', looks: 'leave empty if it needs none', prefer: [], note: 'Works with any service that accepts OpenAI’s format. For Ollama use http://localhost:11434/v1 and start it with OLLAMA_ORIGINS=chrome-extension://* so it accepts LazyForm. Then nothing leaves this computer.' },
};

// Which service a pasted key belongs to, when its first letters say so
export const detect = (key) => Object.keys(PROVIDERS).find((id) => PROVIDERS[id].key?.test(String(key || '').trim())) || null;

const HERE = /^(localhost|127\.0\.0\.1|\[::1\])$/;
// An address the user typed: https anywhere, plain http only on this computer. '' when it can't be used
export function address(typed) {
  let s = String(typed || '').trim();
  if (!s) return '';
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(s)) s = (/^(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(s) ? 'http://' : 'https://') + s;
  let u;
  try { u = new URL(s); } catch { return ''; }
  if (u.hostname === '[::1]') u.hostname = 'localhost'; // the same computer, in the spelling Chrome's rules understand
  if (u.username || u.password || !(u.protocol === 'https:' || (u.protocol === 'http:' && HERE.test(u.hostname)))) return '';
  return u.origin + u.pathname.replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/, '') + '/';
}

const BLANK = { on: false, provider: 'openrouter', key: '', model: '', url: '', list: [] };
// What is stored → what the code uses. Version 1.5 knew only OpenRouter, with { key, models: 'private' | 'fast' }
export function aiSettings(stored) {
  const { models, ...ai } = { ...BLANK, ...(stored && typeof stored === 'object' ? stored : {}) };
  if (!PROVIDERS[ai.provider]) ai.provider = 'openrouter';
  if (models && !ai.model && ai.key) ai.model = `free:${models === 'fast' ? 'fast' : 'private'}`;
  return ai;
}

// Everything lib/web.js needs to reach the chosen service
export function service(ai) {
  const p = PROVIDERS[ai.provider] || PROVIDERS.openrouter;
  const url = p.url || address(ai.url);
  const host = url ? new URL(url).hostname : '';
  return {
    name: p.url ? p.name.replace(/ \(.*/, '') : host || 'the AI service', url, key: ai.key, local: HERE.test(host), anthropic: !!p.anthropic, openrouter: ai.provider === 'openrouter',
    headers: p.anthropic ? { 'x-api-key': ai.key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' } : ai.key ? { Authorization: 'Bearer ' + ai.key } : {},
  };
}
export const origin = (ai) => { const { url } = service(ai); return url ? new URL(url).origin.replace(/:\d+$/, '') + '/*' : ''; }; // Chrome's site patterns have no port
export const ready = (ai) => !!(ai?.on && ai.model && service(ai).url && (ai.key || ai.provider === 'custom'));

// Services list everything they sell. These can't write an answer
const NOT_WRITERS = /embed|whisper|\btts\b|-tts|audio|realtime|transcri|image|imagen|\bveo|video|moderation|guard|rerank|dall-e|\bsora|-live\b|-live-|\bocr\b|speech|voice|babbage|davinci|gpt-3\.5-turbo-instruct|orpheus|lyria|robotics|computer-use|deep-research|codex|-search|banana|voxtral|:batch$/i;

// The service's own list → [{ id, name }], newest first where it says when a model came out
export function writers(reply, ai) {
  const rows = (Array.isArray(reply) ? reply : reply?.data || reply?.models || []).filter((m) => m && (m.id || m.name));
  const when = (m) => (typeof m.created === 'number' ? m.created * 1000 : Date.parse(m.created_at) || 0);
  const out = rows.filter((m) => !NOT_WRITERS.test(m.id || m.name) && (m.architecture?.output_modalities || ['text']).includes('text'))
    .sort((a, b) => when(b) - when(a) || String(b.id || b.name).localeCompare(String(a.id || a.name), 'en', { numeric: true })).map((m) => ({ id: String(m.id || m.name).replace(/^models\//, ''), name: String(m.display_name || (m.id ? m.name : '') || m.id || m.name).replace(/^models\//, '').slice(0, 80) }));
  if (ai.provider !== 'openrouter') return out.slice(0, 600);
  // OpenRouter's other free models may train on a resume, so they aren't offered
  return [...Object.entries(FREE).map(([id, f]) => ({ id, name: f.name })), ...out.filter((m) => !/:free$/.test(m.id) && !/^openrouter\//.test(m.id))].slice(0, 600);
}
export function pick(list, ai) {
  if (list.some((m) => m.id === ai.model)) return ai.model;
  for (const re of PROVIDERS[ai.provider].prefer) { const hit = list.find((m) => re.test(m.id)); if (hit) return hit.id; }
  return list[0]?.id || '';
}
