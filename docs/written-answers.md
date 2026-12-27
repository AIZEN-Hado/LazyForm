# Written answers

[← Back to the README](../README.md)

LazyForm can help with two kinds of written questions:

| Question | Help | Needs |
| --- | --- | --- |
| "What was your biggest challenge?" | [A draft from your resume](#drafts-from-your-resume) | Nothing. It runs on your computer |
| "Why do you want to work here?" | [An answer about the company](#answers-about-the-company) | Your own AI key |

You read every answer before it goes.

## Drafts from your resume

Open **Your story** on the setup page. LazyForm reads your resume (PDF, Word or text), your public GitHub projects and any website your resume links to. It then drafts answers to questions like "Tell us about a time you took ownership".

**How it works**
1. A small neural network, trained on 222 real questions and hand-written examples, works out what kind of question it is.
2. A second network trains **in your browser, on your material**, in about a second. It learns which of your jobs or projects a question is about.
3. The answer is put together from your own resume lines. LazyForm doesn't make up facts. If your story has nothing on the subject, it says so.

Edit the drafts on the setup page and your version is used on forms. If your Chrome has built-in AI, **Smooth with Chrome's AI** can reword a draft on your computer. A rewrite that adds a new number or name is thrown away.

**What to expect**
- Every draft on a form is outlined in amber, and auto-apply won't press Next until you've clicked into it.
- Questions that say "do not use AI" are left for you to write.
- On 83 real questions kept aside for testing, 37 were given a type, and 6 of those (16%) got the wrong one.
- On four made-up people, the two methods used together picked the right job or project for 32 of 33 questions, and 10 of 16 when the question used different words. Your network alone got 31 and 9; choosing the closest meaning without any training got 32 and 9. So the training on your material adds a little, not a lot.
- Of 16 questions about things those people had never done, 1 still got a draft.

More detail is in the [model card](../ml/MODEL_CARD.md#drafted-answers).

## Answers about the company

For questions the drafts above can't answer well: "Why do you want to work here?", "How are you a good fit?", "How would you contribute?", "Why should we hire you?".

1. **Paste a link** to a job post or a company website under **Company answers** on the setup page. LazyForm pulls out what the company says about itself and what the job asks for. If a site can't be read, paste the text instead.
2. **See the match.** Each thing the job asks for is shown next to the line of your story that covers it, or listed as missing. This part runs in your browser and needs no key.
3. **Write the answers.** Switch on AI answers, paste an API key and press **Connect**. There are 24 common questions ready to go, and a box for any other. On a job form, the answers replace the offline drafts when they arrive, unless you've started typing.

**Bring your own key.** LazyForm doesn't come with one, and your key's account pays for what you use. It recognises most keys when you paste them, asks the service which models the key can use, and picks one you can change.

| Service | Good to know |
| --- | --- |
| [OpenRouter](https://openrouter.ai) | One key for hundreds of models. Two are free here and don't train on your text: GLM 5.3 stores nothing, Gemma 4 is kept up to 55 days by Google. That was checked on 27 December 2026 and can change. LazyForm asks OpenRouter to use only companies that don't train on your text |
| OpenAI, Anthropic (Claude), xAI, Mistral, DeepSeek | What happens to your text depends on your account with them |
| Google Gemini | On the free plan, people at Google may read what you send, and the terms ask you not to send personal information. Use a project with billing switched on |
| Groq | The free plan allows little text a minute, so your background may be shortened |
| Anything else | Any `https` address that accepts OpenAI's format. Or a model on your own computer, such as Ollama at `http://localhost:11434/v1`, started with `OLLAMA_ORIGINS=chrome-extension://*`. Then nothing leaves your computer |

**What the AI gets.** With AI answers on, it gets your whole background, so it can pick the right experience for each question:

- the full text of your resume, and your LinkedIn profile if you add it (**Your story → Add my LinkedIn PDF**, or paste it)
- your GitHub projects with their README text, and a list of your public repositories
- websites you added, your notes, skills, goal, and up to three answers you edited, so it can match how you write
- the question, what the company says about itself, and what the job asks for

LazyForm first takes out your name, email, phone, street address, links, birth date, family details and the References section. It finds these with rules, so it can miss one. Employers, schools and projects stay in, so you can still be recognised. **See everything it gets about you** shows the text before you send anything, and **See exactly what was sent last time** shows it afterwards.

**How a request is built**

```text
instructions   what counts as a fact, how to pick an example, how to sound, when to skip
background     your notes → resume → LinkedIn → GitHub → websites (same every time, so repeats can cost less)
company        what it says about itself, what the job asks for       (only for questions about them)
closest lines  what LazyForm's own network thinks fits best
questions      up to five, each with its length limit
```

If the text is too long for a model, LazyForm sends half as much and tries again, keeping your own notes and resume longest.

**What gets thrown away:** an answer with a number or name that isn't in your background, one that claims a skill only the job post mentions, or one full of stock AI phrases. It gets one more try, then you keep the offline draft. The check was tuned on 33 hand-written answers and on what two small models wrote from real job posts, so it will miss things. It can't tell when a true fact has been bent, such as "under 1 second" becoming "just over 1 second". Read every answer, and write your own if you don't like it.

**Not sent at all:** questions about pay, visas, health, religion or criminal records, and any question that says not to use AI.

**How well does the matching work?** On four made-up people, it found the right line for 19 of 27 job requirements they could meet, missed 8, and never picked a wrong one. It claimed none of the 20 they couldn't meet. So it's careful, and some things under "aren't in your story" may be there in other words.

**Not tried yet:** writing with a real key. The tests use stand-ins for OpenRouter, OpenAI, Claude and a local model, built from their documentation. Only OpenRouter's model list and wrong-key error were checked against the real service. How good the answers are hasn't been measured.
