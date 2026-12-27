// Made-up people for testing the personal network and the writer. AI-written; nobody real.
// ask: [question, the item it is about]. other: the same, sharing few or no words with the answer.
// never: things this person has not done, so nothing should be drafted
export default [
  { items: [
    { id: 'kart', kind: 'job', name: 'Kartwheel', role: 'Backend intern', lines: ['Fixed an order page that timed out every evening by replacing one query per cart item with a single query', 'Cut page load time from 9 seconds to under 1 second', 'Tested the fix on staging and released it while my manager was on leave'] },
    { id: 'bus', kind: 'project', name: 'BusLate', tech: 'Flutter Python', lines: ['An app that predicts how late the college bus will be', 'Built the mobile app in Flutter and the prediction service in Python', 'Collected GPS data by riding the bus for two weeks in the monsoon', 'Reached 140 students in the first month'] },
    { id: 'fest', kind: 'other', name: 'TechFest', lines: ['Organised the college tech festival with 30 volunteers', 'Raised sponsorship from 6 local businesses'] },
  ], goal: 'I like finding out why something is slow, and I want to work on a product people use every day', ask: [
    ['Describe your experience with SQL queries and slow databases', 'kart'], ['Have you built any mobile apps? Tell us about one', 'bus'], ['Tell us about an event you ran', 'fest'],
    ['Describe a time you improved page speed', 'kart'], ['Tell us how you collected data for a project', 'bus'], ['What is your experience with sponsorship and fundraising?', 'fest'], ['Describe your Flutter experience', 'bus'], ['Tell us about a release you handled on staging', 'kart']],
    other: [['Describe your experience with databases', 'kart'], ['What is your experience in transportation?', 'bus'], ['Describe your experience planning a conference', 'fest'], ['Describe your experience making software faster', 'kart']],
    never: ['Describe your experience with Kubernetes', 'What is your experience in nursing?', 'Describe your sales quota experience', 'What experience do you have teaching children?'] },
  { items: [
    { id: 'clinic', kind: 'job', name: 'Northside Clinic', role: 'Front desk coordinator', lines: ['Managed appointments for 4 doctors and about 90 patients a day', 'Introduced text reminders that cut missed appointments by 22%', 'Trained 3 new receptionists on the booking system'] },
    { id: 'shop', kind: 'job', name: 'Bean & Leaf', role: 'Barista', lines: ['Served customers during the morning rush', 'Closed the till and balanced cash every night', 'Designed a loyalty card that brought back regular customers'] },
    { id: 'food', kind: 'project', name: 'Community Pantry', lines: ['Started a weekly food pantry in my neighbourhood', 'Coordinated 15 volunteers and deliveries to 60 families'] },
  ], goal: 'I want a role where I look after people and keep things organised', ask: [
    ['What experience do you have with scheduling patients?', 'clinic'], ['Tell us about your experience handling cash', 'shop'], ['Describe any volunteering you have done', 'food'], ['Have you trained new staff?', 'clinic'],
    ['Describe a time you brought customers back', 'shop'], ['Tell us about work you did for families in need', 'food'], ['What booking systems have you used?', 'clinic'], ['Describe your delivery and logistics experience', 'food']],
    other: [['Describe your experience in healthcare', 'clinic'], ['Describe your experience in hospitality or restaurants', 'shop'], ['What experience do you have with charity work?', 'food'], ['Describe your administrative experience', 'clinic']],
    never: ['Describe your experience with Python', 'What is your experience with machine learning?', 'Describe your experience with legal contracts', 'What experience do you have in video editing?'] },
  { items: [
    { id: 'vision', kind: 'project', name: 'LeafScan', tech: 'PyTorch OpenCV', lines: ['Trained an image classifier in PyTorch that spots 12 plant diseases', 'Reached 94% accuracy on photos taken by farmers', 'Learned that my first model failed on blurry photos because I had trained only on clean ones'] },
    { id: 'pay', kind: 'job', name: 'Ledgerly', role: 'Software engineer', lines: ['Owned the refunds service from design to launch', 'Debugged a race condition that paid some refunds twice', 'Moved 3 services from a virtual machine to Kubernetes', 'Mentored 2 interns'] },
    { id: 'rob', kind: 'project', name: 'LineBot', tech: 'Arduino C++', lines: ['Built a line-following robot with an Arduino in C++', 'Won second place at the state robotics contest'] },
  ], goal: 'I want to build payment systems that people can trust', ask: [
    ['Please tell us about a favourite project in C++', 'rob'], ['What is your experience with computer vision?', 'vision'], ['Describe your experience with Kubernetes', 'pay'], ['Tell us about a machine learning model you trained', 'vision'],
    ['Tell us about a concurrency bug such as a race condition', 'pay'], ['Have you worked with hardware such as Arduino?', 'rob'], ['Tell us about a contest you entered', 'rob'], ['Describe a payments or refunds system you worked on', 'pay'], ['How accurate was a classifier you built?', 'vision']],
    other: [['Describe your experience with artificial intelligence', 'vision'], ['What is your experience in fintech?', 'pay'], ['Describe your experience with electronics', 'rob'], ['Describe your experience in agriculture', 'vision']],
    never: ['Describe your experience in retail sales', 'What is your experience with accounting audits?', 'Describe your experience as a flight attendant', 'What experience do you have in fashion design?'] },
  { items: [
    { id: 'ads', kind: 'job', name: 'Brightlane Media', role: 'Marketing executive', lines: ['Ran paid social campaigns with a monthly budget of $20,000', 'Increased newsletter signups by 35% in 4 months', 'Worked with 2 designers and a copywriter on every launch'] },
    { id: 'blog', kind: 'project', name: 'Slow Travel Notes', lines: ['Wrote a travel blog that reached 8,000 monthly readers', 'Learned SEO by rewriting the 20 oldest posts'] },
    { id: 'uni', kind: 'other', name: 'Debate Society', lines: ['President of the debate society for two years', 'Led a team to the national final'] },
  ], goal: '', ask: [
    ['What is your experience with paid advertising budgets?', 'ads'], ['Describe your SEO experience', 'blog'], ['Tell us about public speaking or debate experience', 'uni'], ['Share your experience growing a newsletter', 'ads'],
    ['Tell us about something you wrote for readers', 'blog'], ['Describe a time you led a team at a national event', 'uni'], ['How have you worked with designers?', 'ads'], ['Have you run a blog?', 'blog']],
    other: [['Describe your experience with content creation', 'blog'], ['What is your experience with growth and customer acquisition?', 'ads'], ['Describe your experience arguing a point in front of people', 'uni'], ['Describe your experience in advertising', 'ads']],
    never: ['Describe your experience with Java', 'What is your experience in construction?', 'Describe your experience with lab equipment', 'What experience do you have caring for patients?'] },
];
