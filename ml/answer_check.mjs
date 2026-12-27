// Does the check in extension/story/ai.js turn down invented answers and let honest ones through?
// Hand-written (AI-assisted) answers for one made-up person and one made-up job post.
//   node ml/answer_check.mjs
import { problem, scrub, split, readStream, route } from '../extension/story/ai.js';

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
const person = { firstName: 'Asha', lastName: 'Example', email: 'asha@example.com', phone: '+91 98765 43210', address: '12 Lake Road', postalCode: '560001' };
const out = scrub('Asha Example (asha@example.com, +91 98765-43210) of 12 Lake Road, 560001. Code: github.com/asha/x and https://asha.dev. Cut load from 9 seconds to 1, 2019-2023.', person);
if (/asha|example|98765|lake road|560001|github|https/i.test(out) || !/9 seconds to 1, 2019-2023/.test(out)) fail('scrub: ' + out);
// Questions that stay with the user
const story = { items: [{ id: 'a', kind: 'job', name: 'Kartwheel', on: true, lines: ['Fixed an order page that timed out every evening'] }], answers: {} };
for (const q of ['What are your salary expectations, and why?', 'Do you have a disability?', 'Will you need visa sponsorship to work here?', 'Please list two references', 'Why us? Do not use AI for this answer', 'Is there anything else you want to tell us?', 'Describe your experience with Kubernetes', 'What is your religion?'])
  if (route(q, story, { company: 'Globex', facts: ['x'] }).send) fail('would be sent: ' + q);
for (const q of ['Why do you want to work here?', 'How are you a good fit for this role?', 'How can you contribute to our team?', 'Why should we hire you?', 'Tell us about yourself', 'What do you know about Globex?', 'Cover letter'])
  if (!route(q, story, { company: 'Globex', facts: ['x'] }).send) fail('would not be sent: ' + q);
if (split('[1]\none\n[2]\ntwo\nlines', 2).join('|') !== 'one|two\nlines' || readStream('data: {"choices":[{"delta":{"content":"a"}}]}\n: note\ndata: [DONE]') !== 'a') fail('reading the reply');
console.log(bad ? `${bad} problems` : 'All good');
process.exit(bad ? 1 : 0);
