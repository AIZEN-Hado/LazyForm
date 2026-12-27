/*
 * Auto-apply mode (page side). Injected by the background worker only into the
 * tab where the user switched the mode on. Keeps filling new fields as steps,
 * sections and pages appear, and presses Next once a step needs nothing more
 * from the user. It never presses Submit or Apply.
 */
(() => {
  if (window.__lazyFormSession) return;

  const isTop = window.top === window;
  let cfg = null;
  let active = false;
  let observer = null;
  let timer = null;
  let lastRun = 0;
  let totals = { filled: 0, needs: 0 };
  let banner = null; // { host, root }
  let countdown = null; // top frame: { until, tick } while a step is about to change

  const ATTR_FILTER = ['class', 'style', 'hidden', 'aria-hidden', 'disabled', 'open'];

  function siteAllowed() {
    if (!cfg) return false;
    const host = location.hostname;
    return cfg.origins.includes(location.origin) || cfg.ats.some((d) => host === d || host.endsWith('.' + d));
  }

  function send(msg) {
    try { chrome.runtime.sendMessage(msg).catch(() => {}); } catch { /* extension reloaded */ }
  }

  // --------------------------------------------------------------- filling
  async function run() {
    timer = null;
    if (!active || !window.__lazyForm) return;
    const since = Date.now() - lastRun;
    if (since < 1200) { timer = setTimeout(run, 1200 - since); return; }
    lastRun = Date.now();
    const res = await window.__lazyForm.fill({ onlyNew: true, silent: true });
    if (res.busy) { schedule(); return; }
    send({ type: 'session:filled', filled: res.filled.length, needs: res.pageNeeds || 0 });
    consider(res.filled.length > 0);
  }

  // --------------------------------------------------------------- next step
  // One press per step. A step the user comes back to, or chose to stay on, is theirs to leave.
  const STEP_DELAY = 4000;
  const UPLOAD_DELAY = 8000; // sites often read the resume and fill fields from it
  const NEXT_RE = /^(save (and )?)?(next|continue|proceed)( (to )?(the )?(next )?(step|page|section)( \d+)?)?$|^(save (and )?)?(continue|proceed|go) to (the )?next( (step|page|section))?$|^next [a-z ]{3,40}$|^(continue to )?review( (my|your|the))?( application)?$/;
  const NOT_NEXT_RE = /\b(submit|apply|finish|send|complete|sign|pay|agree|accept|confirm|later|skip)\b|\b(job|result|month|year|week|day|slide|image|photo)s?$/;
  const FINAL_RE = /\bsubmit\b|^(send|finish)\b|^apply( now)?$/;
  let pending = null; // { id, timer, uploaded }
  let pressed = null; // the last step whose Next was pressed
  let seen = null; // the step on screen now
  const byUser = new WeakSet(); // fields the user answered
  const stay = new Set(); // steps the user chose to stay on

  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
  const wordsOf = (el) => (el.tagName === 'INPUT' ? el.value : el.innerText || el.getAttribute('aria-label') || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

  function nextButton(els) {
    const { isVisible } = window.__lazyForm;
    const all = [...document.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"], form a[href]')]
      .filter((b) => isVisible(b) && !b.closest('[data-lazyform-ui]'));
    const form = els[els.length - 1].closest('form');
    const elsewhere = (b) => form && b.closest('form') && b.closest('form') !== form;
    // A page with a Submit button is the last step
    if (all.some((b) => b.tagName !== 'A' && !elsewhere(b) && FINAL_RE.test(wordsOf(b)))) return null;
    const found = all.filter((b) => {
      const text = wordsOf(b);
      if (!NEXT_RE.test(text) || NOT_NEXT_RE.test(text)) return false;
      if (b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
      if (b.closest('nav, table, [role="grid"], [role="navigation"], [class*="paginat" i], [aria-label*="paginat" i], [class*="carousel" i], [class*="calendar" i], [class*="datepicker" i]')) return false;
      if (b.tagName === 'A' && (b.target === '_blank' || b.rel.includes('next') || new URL(b.href, location.href).origin !== location.origin)) return false;
      if (elsewhere(b)) return false;
      return true;
    }).filter((b, i, list) => !list.some((o) => o !== b && o.contains(b)));
    return found.length === 1 ? found[0] : null; // two candidates: not clear, so leave it
  }

  function current() {
    const s = window.__lazyForm?.step?.();
    if (!active || !s) return null;
    const id = hash(s.id);
    // Leaving a step any other way, such as the user's own click, counts as leaving it too
    if (seen && seen !== id) left(seen);
    seen = id;
    if (!s.ready || !(s.filled || s.els.some((el) => byUser.has(el)))) return null;
    const button = nextButton(s.els);
    return button ? { id, button, uploaded: s.uploaded } : null;
  }

  function left(id) {
    cfg.advanced = cfg.advanced || [];
    if (!cfg.advanced.includes(id)) cfg.advanced.push(id);
  }

  function cancelNext() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending = null;
    send({ type: 'session:next', ms: 0 });
  }

  function consider(changed) {
    const c = current();
    if (!c || stay.has(c.id) || (cfg.advanced || []).includes(c.id) || pressed === c.id) return cancelNext();
    if (pending && pending.id === c.id && !changed) return;
    cancelNext();
    const ms = c.uploaded ? UPLOAD_DELAY : STEP_DELAY;
    pending = { id: c.id, timer: setTimeout(advance, ms) };
    send({ type: 'session:next', ms });
  }

  async function advance() {
    const id = pending?.id;
    pending = null;
    const c = current(); // look again: the page or the answers may have changed
    if (!c || c.id !== id) { send({ type: 'session:next', ms: 0 }); return schedule(); }
    // The background remembers the step across page loads, and refuses if the session has ended
    let res = null;
    try { res = await chrome.runtime.sendMessage({ type: 'session:advance', id }); } catch { /* extension reloaded */ }
    if (!res?.ok || !active || stay.has(id) || current()?.id !== id) return;
    pressed = id; // if the site stays here it wants something, so the user takes over
    c.button.click();
    schedule();
  }

  // Typing or clicking on the page holds the countdown until the user pauses
  function onUser(e) {
    if (!active || !e.isTrusted || e.target?.closest?.('[data-lazyform-ui]')) return;
    if (e.type === 'input' || e.type === 'change') byUser.add(e.target);
    cancelNext();
    schedule();
  }

  function schedule() {
    if (!active || timer) return;
    timer = setTimeout(run, 700);
  }

  function observe() {
    if (observer) return;
    observer = new MutationObserver((records) => {
      for (const r of records) {
        const t = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        if (t && t.closest && t.closest('[data-lazyform-ui]')) continue;
        schedule();
        return;
      }
    });
    ['input', 'change', 'pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, onUser, true));
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ATTR_FILTER });
  }

  function stopLocal() {
    active = false;
    observer?.disconnect();
    observer = null;
    clearTimeout(timer);
    timer = null;
    if (pending) { clearTimeout(pending.timer); pending = null; }
    clearInterval(countdown?.tick);
    countdown = null;
    ['input', 'change', 'pointerdown', 'keydown'].forEach((t) => document.removeEventListener(t, onUser, true));
    banner?.host.remove();
    banner = null;
  }

  // --------------------------------------------------------------- banner (top frame only)
  // Closed shadow root + isTrusted checks: page scripts can't read or press these buttons.
  function trusted(fn) {
    return (e) => { if (e.isTrusted) fn(e); };
  }

  function renderBanner() {
    if (!isTop) return;
    if (!banner) {
      const host = document.createElement('div');
      host.setAttribute('data-lazyform-ui', '');
      host.style.cssText = 'position:fixed;z-index:2147483647;left:16px;bottom:16px;';
      const root = host.attachShadow({ mode: 'closed' });
      root.innerHTML = `
        <style>
          :host{all:initial}
          .bar{display:flex;align-items:center;gap:12px;font:500 13px/1.35 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:-.005em;
            background:#0a0a0a;color:#fafafa;border-radius:999px;padding:6px 6px 6px 8px;box-shadow:0 20px 44px -16px rgba(0,0,0,.45);max-width:calc(100vw - 32px)}
          .dot{width:28px;height:28px;border-radius:50%;flex:none;
            background:radial-gradient(circle at 30% 28%,#ffd3a8 0 18%,transparent 46%),radial-gradient(circle at 72% 30%,#b9c6ff 0 20%,transparent 52%),radial-gradient(circle at 46% 78%,#ffb4d6 0 22%,transparent 56%),radial-gradient(circle,#9fe3ff,#c7b8ff 70%);
            animation:breathe 2.6s ease-in-out infinite}
          .dot.wait{animation:none;filter:grayscale(.85)}
          @keyframes breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}
          @media (prefers-reduced-motion: reduce){.dot{animation:none}}
          .txt{min-width:0;padding-right:4px}
          .txt b{font-weight:600}
          .sub{display:block;color:#a3a3a3;font-size:12px}
          button{font:500 12.5px/1 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;cursor:pointer;border-radius:999px;padding:9px 14px;border:0;background:#262626;color:#fafafa;white-space:nowrap}
          button:hover{background:#333}
          button:focus-visible{outline:2px solid #8ea2ff;outline-offset:2px}
          .go{background:#fafafa;color:#0a0a0a}
          .go:hover{background:#e5e5e5}
          .acts{display:flex;gap:6px;flex:none}
          [hidden]{display:none!important}
          @media (prefers-color-scheme: dark){.bar{background:#fafafa;color:#0a0a0a}.sub{color:#555}
            button{background:#ebebeb;color:#0a0a0a}button:hover{background:#dcdcdc}.go{background:#0a0a0a;color:#fafafa}.go:hover{background:#262626}}
        </style>
        <div class="bar" role="region" aria-label="LazyForm auto-apply mode">
          <span class="dot" aria-hidden="true"></span>
          <span class="txt" aria-live="polite"><b class="t1"></b><span class="sub t2"></span></span>
          <span class="acts">
            <button class="go" type="button" hidden>Fill on this site</button>
            <button class="stay" type="button" hidden>Stay here</button>
            <button class="review" type="button" hidden>Review</button>
            <button class="stop" type="button">Stop</button>
          </span>
        </div>`;
      root.querySelector('.stop').addEventListener('click', trusted(() => { send({ type: 'session:stop' }); stopLocal(); }));
      root.querySelector('.review').addEventListener('click', trusted(() => window.__lazyForm?.showPanel()));
      root.querySelector('.stay').addEventListener('click', trusted(() => { send({ type: 'session:stay' }); showCountdown(0); }));
      root.querySelector('.go').addEventListener('click', trusted(() => send({ type: 'session:allowSite' })));
      (document.body || document.documentElement).appendChild(host);
      banner = { host, root };
    }
    const { root } = banner;
    const allowed = siteAllowed();
    root.querySelector('.dot').classList.toggle('wait', !allowed);
    root.querySelector('.go').hidden = allowed;
    root.querySelector('.stay').hidden = !countdown;
    root.querySelector('.review').hidden = !allowed || !totals.needs || !!countdown;
    root.querySelector('.t1').textContent = countdown ? `Next step in ${Math.max(1, Math.ceil((countdown.until - Date.now()) / 1000))}s` : allowed ? 'Auto-apply is on' : `Auto-apply paused on ${location.hostname}`;
    root.querySelector('.t2').textContent = allowed
      ? `${totals.filled} filled${totals.needs ? ` · ${totals.needs} need you` : ''} · nothing is submitted`
      : 'New site — fill here too?';
  }

  function showCountdown(ms) {
    clearInterval(countdown?.tick);
    countdown = ms > 0 ? { until: Date.now() + ms, tick: setInterval(() => (Date.now() > countdown.until + 1500 ? showCountdown(0) : renderBanner()), 500) } : null;
    if (banner) renderBanner();
  }

  // --------------------------------------------------------------- control
  function start(nextCfg) {
    cfg = nextCfg;
    totals = nextCfg.totals || totals;
    if (siteAllowed()) {
      active = true;
      observe();
      lastRun = 0;
      schedule();
    } else {
      active = false;
      observer?.disconnect();
      observer = null;
    }
    renderBanner();
  }

  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (sender.id !== chrome.runtime.id || sender.tab) return; // only our background worker
    if (msg?.type === 'session:stop') stopLocal();
    if (msg?.type === 'session:stay') { const s = window.__lazyForm?.step?.(); if (s) stay.add(hash(s.id)); if (pending) { clearTimeout(pending.timer); pending = null; } }
    if (msg?.type === 'session:next' && isTop) showCountdown(msg.ms);
    if (msg?.type === 'session:totals' && isTop) { totals = msg.totals; if (banner) renderBanner(); }
  });

  window.addEventListener('pagehide', () => { if (active && seen) send({ type: 'session:left', id: seen }); });

  window.__lazyFormSession = { start, stop: stopLocal, again: () => { lastRun = 0; schedule(); } };
})();
