// Three made-up companies. They want the same few facts and word them differently.
const YESNO = ['Select…', 'Yes', 'No'];
const FORMS = {
  globex: ['Support Engineer at Globex', [
    ['First name'], ['Last name'], ['Email', 'email'], ['City'],
    ['Years of experience', ['Select…', '0 to 2 years', '3 to 5 years', '6 to 10 years', 'More than 10 years']],
    ['Will you need visa sponsorship?', YESNO],
    ['I agree to the terms and certify that my answers are true', 'checkbox'],
  ]],
  northwind: ['Account Manager at Northwind', [
    ['Legal name'], ['Where are you currently based?'], ['E-mail address'], ['Total experience in years'],
    ['Are you authorized to work here without sponsorship?', YESNO],
    ['What is your experience with email marketing?', 'textarea'],
  ]],
  umbra: ['Platform Engineer at Umbra Labs', [
    ['Given name'], ['Surname'], ['Current location'], ['How can we email you?'],
    ['How many years of Kubernetes experience do you have?'], ['Social security number'],
    ['Will you now or in the future require sponsorship?', YESNO],
  ]],
};
const box = document.getElementById('fields');

function add([text, kind], i) {
  const row = document.createElement('div');
  row.className = 'row' + (kind === 'textarea' || kind === 'checkbox' || text.length > 52 ? ' wide' : '') + (kind === 'checkbox' ? ' check' : '');
  const label = document.createElement('label');
  label.htmlFor = 'q' + i;
  label.textContent = text + ' *';
  const el = document.createElement(Array.isArray(kind) ? 'select' : kind === 'textarea' ? 'textarea' : 'input');
  if (Array.isArray(kind)) for (const [n, o] of kind.entries()) el.add(new Option(o, n ? o : ''));
  else if (kind && kind !== 'textarea') el.type = kind;
  el.id = 'q' + i;
  el.required = true;
  row.append(...(kind === 'checkbox' ? [el, label] : [label, el]));
  box.append(row);
}

// What kind of box a real form would use for this question
const kindOf = (q) => (/^(are|do|does|did|will|would|have|has|is|can|could)\b/i.test(q) ? YESNO : /^(why|describe|tell|explain|what (is|was|are|were|do|did|would|makes)\b.{22,})/i.test(q) ? 'textarea' : undefined);

let queue = Promise.resolve();
// company, what to fill it with, the visitor's own question, and whether to play the filling
window.show = (company, profile, own, play) => (queue = queue.then(async () => {
  window.lazy.profile = profile;
  const [job, fields] = own ? ['Your question', [[own, kindOf(own)]]] : FORMS[company];
  document.getElementById('job').textContent = job;
  box.replaceChildren();
  fields.forEach(add);
  document.body.className = '';
  const got = await window.__lazyForm.fill();
  [...box.children].forEach((row, i) => row.style.setProperty('--i', i));
  for (const s of got.skipped) {
    if (!s.attention) continue;
    const row = [...box.querySelectorAll('.row')].find((r) => r.querySelector('label').textContent.startsWith(s.label.replace(/[\s*…]+$/, '')));
    if (!row) continue;
    const why = document.createElement('p');
    why.className = 'why wide';
    why.textContent = s.reason.replace(/ — /g, '. ').replace(/\. (.)/, (_, c) => '. ' + c.toUpperCase());
    if (row.classList.contains('check')) { why.style.setProperty('--i', getComputedStyle(row).getPropertyValue('--i')); row.after(why); } else row.append(why);
  }
  if (play) { void document.body.offsetWidth; document.body.className = 'play'; }
  return { missing: got.skipped.some((s) => /^Add your /.test(s.reason)), filled: got.filled.length, left: fields.length - got.filled.length, height: document.querySelector('form').offsetHeight };
}));
document.querySelector('form').addEventListener('submit', (e) => e.preventDefault());
