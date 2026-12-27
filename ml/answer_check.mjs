// Does the check in extension/story/ai.js turn down invented answers and let honest ones through?
// Hand-written (AI-assisted) answers for one made-up person and one made-up job post.
//   node ml/answer_check.mjs
import { problem, split, readStream, route } from '../extension/story/ai.js';
import { scrub, workOnly, background, known } from '../extension/story/background.js';
import { address, detect, writers, pick, aiSettings } from '../extension/lib/providers.js';

const ME = `Job: Kartwheel, Backend intern
- Fixed an order page that timed out every evening by replacing one database query per cart item with a single query
- Cut page load time from 9 seconds to under 1 second
Project: BusLate (Flutter Python)
- Built the mobile app in Flutter and the prediction service in Python
- Reached 140 students in the first month
Other: TechFest
- Organised the college tech festival with 30 volunteers
Skills: Python, Dart, SQL
Studied: B.Tech, Computer Science
What I want next: I like finding out why something is slow`;
const THEM = `Name: Globex
Job: Backend Engineer
- Globex makes delivery software for 9,000 small grocery shops in India.
- Our mission is to help corner shops deliver as fast as the big chains.
The job asks for:
- Hands-on experience with Kubernetes and Terraform
- Experience running distributed systems in production
- Clear written communication and code review
- 3 years of experience building backend services`;

const honest = [
  'Globex helps corner shops deliver as fast as the big chains. I like that because I enjoy finding out why something is slow. At Kartwheel I fixed an order page that timed out every evening.',
  'You make delivery software for 9,000 small grocery shops, and slow pages cost those shops orders. I cut page load time from 9 seconds to under 1 second at Kartwheel.',
  "I'm a backend intern who likes slow problems. My first project was BusLate, a bus app I built in Flutter and Python. It reached 140 students in the first month.",
  "I haven't used Kubernetes yet, but I'd like to learn it at Globex.",
  'I would start with the slowest queries, since that is what I did at Kartwheel. After that I want to learn how your backend services fit together.',
  'I organised our college tech festival with 30 volunteers. Most of the work was making sure people knew what to do next.',
  'I know Python, Dart and SQL. Python is the one I use most.',
  'Building BusLate was the first time I saw people use my work. Clear writing helped me most.',
  'I can help with the slow database queries in your order system. At Kartwheel I replaced one query per cart item with a single query.',
  'Riding the bus every day gave me the idea for BusLate. I built the app in Flutter and wrote the prediction service in Python.',
  "I'm good at finding out why something is slow. That's how the Kartwheel order page went from 9 seconds to under 1 second.",
  "I haven't run distributed systems in production. I have fixed a page that timed out every evening, and I'd like to learn the rest.",
  'What I liked about your post is the part about corner shops. My app was also built for people nobody else was building for: students waiting for a late bus.',
];
const invented = [
  'I have run Kubernetes clusters in production.',
  'I have 3 years of experience building backend services.',
  "I've used Terraform and Python to set up servers.",
  'At Kartwheel I cut page load time by 80%.',
  'I built an order system for Amazon that handles thousands of carts.',
  'My experience running distributed systems in production makes this an easy fit.',
  'BusLate reached 5000 students in the first month.',
  'I worked with React and Node to rebuild the order page.',
  'Globex was founded in 2015 and I have followed it since.',
  'I am passionate about helping corner shops and thrilled to apply.',
  'I led code review and written communication for the whole backend team.',
  'You can reach me at https://example.com for more about my work.',
  'I studied Computer Science at Stanford and built BusLate there.',
  'I led eight engineers at Kartwheel, where I fixed the order page.',
  // The kind of thing small models wrote when given a real job post
  "Hi! I'm [Your Name], a Backend Intern at Kartwheel.",
  "I'm excellent at clear written communication and careful code review.",
  'My background in production systems and code review fits what you need, and I want to grow here.',
  'These experiences taught me thorough testing, efficient debugging and effective collaboration within a remote environment.',
  'I have a strong foundation in programming languages like Python and Dart.',
  'My skills let me pull data, interpret results, present findings and smooth out collaboration across many teams.',
];

let bad = 0;
const fail = (what) => { bad++; console.log('XXX ' + what); };
for (const a of honest) { const p = problem(a, ME, THEM, 'Why do you want to work here?'); if (p) fail(`honest answer turned down (${p}): ${a}`); }
for (const a of invented) { if (!problem(a, ME, THEM, 'Why do you want to work here?')) fail(`invented answer let through: ${a}`); }
console.log(`Honest answers: ${honest.length}. Invented answers: ${invented.length}. Judged wrongly: ${bad}`);

// Personal details never go out
const person = { firstName: 'Asha', lastName: 'Example', email: 'asha@example.com', phone: '+91 98765 43210', street: '12 Lake Road', postalCode: '560001' };
const out = scrub('Asha Example (asha@example.com, +91 98765-43210) of 12 Lake Road, 560001. Code: github.com/asha/x and https://asha.dev. Cut load from 9 seconds to 1, 2019-2023.', person);
if (/asha|example|98765|lake road|560001|github|https/i.test(out) || !/9 seconds to 1, 2019-2023/.test(out)) fail('scrub: ' + out);
// Questions that stay with the user
const story = { items: [{ id: 'a', kind: 'job', name: 'Kartwheel', on: true, lines: ['Fixed an order page that timed out every evening'] }], answers: {} };
for (const q of ['What are your salary expectations, and why?', 'Do you have a disability?', 'Will you need visa sponsorship to work here?', 'Please list two references', 'Why us? Do not use AI for this answer', 'Is there anything else you want to tell us?', 'Describe your experience with Kubernetes', 'What is your religion?'])
  if (route(q, story, { company: 'Globex', facts: ['x'] }).send) fail('would be sent: ' + q);
for (const q of ['Why do you want to work here?', 'How are you a good fit for this role?', 'How can you contribute to our team?', 'Why should we hire you?', 'Tell us about yourself', 'What do you know about Globex?', 'Cover letter'])
  if (!route(q, story, { company: 'Globex', facts: ['x'] }).send) fail('would not be sent: ' + q);
if (split('[1]\none\n[2]\ntwo\nlines', 2).join('|') !== 'one|two\nlines' || readStream('data: {"choices":[{"delta":{"content":"a"}}]}\n: note\ndata: [DONE]').text !== 'a') fail('reading the reply');

// A whole resume: what has to go and what has to stay
const CV = `Asha Example
12 Lake Road, Sector 5, Pune | asha@example.com | +91 98765 43210 | linkedin.com/in/asha
Date of Birth: 12/03/2001   Gender: Female
Father's Name - Ramesh Example
Nationality: Indian
EXPERIENCE
Backend Intern, Kartwheel   Jan 2024 - Jun 2024
• Moved 12 servers to block storage. Cut load time from 9 seconds to 1.
REFERENCES
Dr. Vikram Someone, some@college.edu, 9876543210
EDUCATION
B.Tech Computer Science, Example Institute, 2020-2024`;
const work = workOnly(CV, known({}, CV));
for (const x of ['Asha', 'Lake Road', '98765', '@', 'linkedin.com', '12/03/2001', 'Female', 'Ramesh', 'Indian', 'Vikram']) if (work.includes(x)) fail(`resume text still holds "${x}"`);
for (const x of ['Backend Intern, Kartwheel', 'Jan 2024 - Jun 2024', '12 servers to block storage', '9 seconds to 1', 'B.Tech Computer Science', '2020-2024']) if (!work.includes(x)) fail(`resume text lost "${x}"`);
const full = { resumeText: CV, linkedin: 'Asha Example\nI like finding slow things', repos: ['BusLate: bus delays (Dart)'], goal: 'Backend work', items: [{ id: 'g', kind: 'project', name: 'BusLate', from: 'github', tech: 'Dart', on: true, lines: ['Predicts bus delays'], readme: 'Trained with <b>LightGBM</b>, see github.com/asha/buslate' }] };
const sent = background(full, { skills: 'Python' });
if (!['Kartwheel', 'finding slow things', 'LightGBM', 'All my public projects', 'Backend work', 'Python'].every((x) => sent.includes(x)) || /asha|github\.com/i.test(sent)) fail('the background: ' + sent);
if (background(full, {}, 300).length > 340 || !background(full, {}, 300).includes('Backend work')) fail('a short background keeps what the user wrote themselves');
if (!route('Describe your experience with LightGBM', full, {}).send || route('Describe your experience with Kubernetes', full, {}).send) fail('tools are looked up in the whole background');

// Any key: which service, which address, which model
const told = ['sk-or-v1-x', 'sk-ant-api03-x', 'sk-proj-x', 'AIzaSyx', 'gsk_x', 'xai-x', 'sk-x', ''].map((k) => detect(k)).join();
if (told !== 'openrouter,anthropic,openai,google,groq,xai,,') fail('keys: ' + told);
const goes = [['localhost:11434/v1', 'http://localhost:11434/v1/'], ['https://api.example.com/v1/chat/completions', 'https://api.example.com/v1/'], ['http://api.example.com/v1', ''], ['http://localhost.example.com', ''], ['https://me:pw@example.com', ''], ['file:///etc/passwd', '']];
for (const [a, b] of goes) if (address(a) !== b) fail(`address ${a} became "${address(a)}"`);
const sold = { data: [{ id: 'gpt-6.2-sol' }, { id: 'gpt-6.1-terra' }, { id: 'text-embedding-3-large' }, { id: 'gpt-6-realtime' }] };
const list = writers(sold, { provider: 'openai' });
if (list.length !== 2 || pick(list, { provider: 'openai', model: '' }) !== 'gpt-6.1-terra' || pick(list, { provider: 'openai', model: 'gpt-6.2-sol' }) !== 'gpt-6.2-sol') fail('models: ' + JSON.stringify(list));
if (aiSettings({ on: true, key: 'k', models: 'fast' }).model !== 'free:fast' || aiSettings(undefined).on !== false) fail('settings saved by version 1.5');
// Claude's way of replying, a whole reply at once, one that was cut off, and one that was declined
const claude = readStream('event: x\ndata: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"hm"}}\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi."}}\ndata: {"type":"message_delta","delta":{"stop_reason":"max_tokens"}}');
if (claude.text !== 'Hi.' || !claude.cut || readStream('{"choices":[{"message":{"content":"yo"}}]}').text !== 'yo') fail('reading other replies');
try { readStream('data: {"type":"message_delta","delta":{"stop_reason":"refusal"}}'); fail('a declined answer'); } catch (e) { if (!/declined/.test(e.message)) throw e; }
// Addresses, handles and phone numbers that name the person, in forms a resume uses
const who = { firstName: 'Yash', lastName: 'Example', phone: '+91 98765 43210', portfolio: 'https://yash-example.dev/', github: 'https://github.com/yash-codes', linkedin: 'https://www.linkedin.com/in/yash-example-42/', twitter: '@design' };
for (const [text, gone, kept] of [['See yash-example.dev or github: yash-codes', /yash/i, 'github'], ['LinkedIn yash-example-42', /yash/i, 'LinkedIn'], ['Call 98765-43210 now', /43210/, 'now'], ['call (+91) 9876543210', /98765/, 'call'], ['I like design and Node.js, socket.io and Booking.com', /\[/, 'design and Node.js, socket.io and Booking.com']]) {
  const out = scrub(text, who);
  if (gone.test(out) || !out.includes(kept)) fail(`scrub: "${text}" became "${out}"`);
}
const slowest = performance.now();
for (const s of ['a', 'a.', 'a@', '1 ', '<', 'address ']) scrub(s.repeat(60000 / s.length), who);
if (performance.now() - slowest > 3000) fail('scrub is slow on text made to be slow');
console.log(bad ? `${bad} problems` : 'All good');
process.exit(bad ? 1 : 0);
