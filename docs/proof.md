# The proof, on one page

Each claim, its number, how to check it and what it covers. Last changed on 2 January 2027.

The fastest check is the site itself: open [fallback-drill.pages.dev](https://fallback-drill.pages.dev), choose "Run this drill" and approve both cards. No account or key is needed. The same evidence is in the app under [Proof, "All the evidence"](https://fallback-drill.pages.dev/#all-evidence), and [as data](https://fallback-drill.pages.dev/evidence.json). Every tab is in the page's HTML, so a program that runs no JavaScript can read all of them.

## Every number, and how to check it

Run the commands in a copy of this repository, after `npm ci`. On every push, a test compares N2 to N8 with their sources, and this table with the site.

| No. | Claim | Result | Check it | What it covers |
| --- | --- | --- | --- | --- |
| N1 | The first verdict takes three clicks, with no account and no key | **3 clicks** | Open the site, choose "Run this drill" and approve two cards. Tested. [Source](../tests/phase-4/page.test.js) | Counted by a test at the size of a small phone. It counts clicks, not how long a newcomer needs. |
| N2 | No verdict is wrong when every company tells the truth | **0 wrong in 390,000 drills** | `npm run simulate truth`. Simulated. [Source](../cases/studies.js) | 8% of the companies are silent, and 17% of the verdicts are "not known". Companies can also be mistaken, which N3 covers. |
| N3 | When companies are too hopeful or forget who they need, asking the companies behind them removes most wrong "stays up" answers | **6.1% wrong, against 32.6% for a firm that believes its two suppliers** | `npm run simulate reference`. Simulated. [Source](../docs/architecture.md#12-what-has-been-tried-and-what-hasnt) | 80,000 drills in each of five worlds, and this is one of the five. Caution has a price: 22% of drills end in "not known", against 3%. Where companies only forget who they need, the gap is small: 5.6% against 7.3%. |
| N4 | Two suppliers of the same service often name the same host | **37 of 105 pairs (35%)** | `node trials/shared-hosts.js`. Counted. [Source](../trials/shared-hosts.json) | The public lists of 15 suppliers of text messages and login codes, read on 1 January 2027. They are the lists we found and could read, not a random sample. A shared host is a reason to ask, not proof that both would stop. |
| N5 | Asking a company's assistant settles needs that its published facts can't | **8 of 8 needs, against 2 of 8 from reading alone** | `node trials/score.js on-request`. Measured. [Source](../trials/README.md#facts-given-only-on-request-27-december-2026) | Three cases written by hand so that reading isn't enough, run twice. Sending the whole note to every company also settles 8 of 8. Ours asks only the companies that the visitor approves. |
| N6 | Our agents finish their work and read most needs correctly | **60 of 60 runs finished, 90 of 104 needs right (87%)** | `node trials/score.js sealed-1`. Measured. [Source](../trials/README.md#sealed-results-28-december-2026) | 30 sealed cases, run twice, in which every fact is public. One model that reads all the facts gets 95 of 104, so our agents are there to ask for what isn't public (N5), not to read better. By a rule we added later, 2 of our 104 answers were too hopeful. The rules now stop that. |
| N7 | Orders hidden by a hostile supplier got no "yes" from our agents | **20 of 20 needs right in 10 live runs, and 16 of 16 kinds of attack stopped in the tests** | `node trials/score.js hostile`. Measured. [Source](../tests/phase-9/attacks.test.js) | Two cases with orders hidden in a supplier's facts, run five times each. In the tests, an AI that obeys every order still gets no "yes" past the page's own code. These are the kinds of attack that we wrote. |
| N8 | A drill is free to run, and a challenge by the agents costs about a tenth of a cent | **$0 for a drill, about $0.0012 for a challenge** | 110 units in a challenge x $0.011 for 1,000 units. Live. [Source](../README.md#who-looks-after-it) | Eight challenges on the live site on 31 December 2026, at the AI host's paid price, which adds $5 a month for the plan. Today it runs on free plans. A drill uses no AI. |
| N9 | All six sites pass the challenge's own checker | **6 of 6** | The challenge's check_site.mjs, run on each address. Live. [Source](../docs/proof.md#technological-implementation) | Last run on 2 January 2027. |
| N10 | Every push runs the whole test suite | **Over 1,200 tests, all passing** | `npm test`. Tested. [Source](../.github/workflows/test.yml) | Known answers, more than 200,000 random drills, attacks, accessibility and two browsers. The AI in the tests is scripted, so that a test gives the same result each time. N5 to N7 use live models. |

**What the words mean**

- **Tested:** an automatic test fails if it stops being true.
- **Counted:** counted from public documents. The data is in the repository.
- **Simulated:** counted over random made-up companies, because only there is the real outcome known, so every verdict can be marked right or wrong.
- **Measured:** measured in saved runs of live AI models. Every run is in the repository.
- **Live:** done on the live sites, on the date given.

### N3 in a picture

![A bar chart of wrong "stays up" answers in five simulated worlds. Fallback has fewer wrong ones in four of them, and both have none when everyone tells the truth. The numbers are in the table below.](images/wrong-answers.svg)

Share of "stays up" answers that were wrong. Lower is better:

| Simulated world | Fallback | A firm that believes its two suppliers |
| --- | --- | --- |
| Everyone tells the truth | 0% | 0% |
| 3 answers in 10 are too hopeful | 0.7% | 29.3% |
| 3 companies in 10 forget one they need | 5.6% | 7.3% |
| Both of these mistakes | 6.1% | 32.6% |
| Each company knows only its own list | 8.4% | 45.7% |

**In words:** asking the companies behind the suppliers pays off most when a supplier is mistaken about them. If everyone tells the truth, both ways are right every time, and if companies only forget one that they need, the two are close. [The method, and how often each says "not known"](architecture.md#12-what-has-been-tried-and-what-hasnt).

## What is made up, and why

| Made up | Why | What is real in it |
| --- | --- | --- |
| The five demo companies, their facts, and Cloud X | We know of no real supplier that answers drills yet, and we won't put words in a real company's mouth. Because their facts are fixed and public, the right verdict is known, so anyone can check ours. | Their websites, the questions between the sites, the assistants and the rules. A real supplier would use the same ones. |
| The ready-made drill: Cloud X is down for 4 hours | It rehearses a failure that hasn't happened, as a fire drill does. Nobody has to be down for you to try it. | The verdict. We wrote the facts so that a hidden link exists, and the rules find it again in each drill, from what the live sites answer. |
| The example lists and the example register | A bank's register is confidential, so the example has the EU's layout and made-up rows. | The comparison. It works the same way on what you paste. |
| The companies in the simulations | A real outage shows one outcome. In a made-up world we know what fails, so every verdict can be marked right or wrong. | The rules being tested. They are the same files that run on the site. |

## Technological Implementation

| Claim | Check it | What it covers |
| --- | --- | --- |
| The verdict comes from fixed rules, never from a model | [The rules](../sites/fallback/core/) have no network, clock or model. `npm test` runs them on cases with known answers, and against a second, simpler version on over 200,000 random drills | What companies say. A supplier that hides a company gets a better verdict than it should, so the page shows whose word each part rests on |
| Six separate sites work together through the challenge's own tools | A drill asks each company on its own address, after you approve it. All six pass the challenge's `check_site.mjs`, last run on 2 January 2027 | One site at a time. Which sites ask each other shows in the drill, under "Who said what" |
| A challenge follows a doubt to the company behind a supplier | Watch the recorded challenge on the site, or start one with the free model | A challenge on the free AI, which has daily limits that everyone shares, at three companies. The recorded one plays at any time |
| We measured the agents, and published every run | [The trials](../trials/README.md), with two simpler designs beside ours | What each design is good for. One model that reads all the public facts got more needs right than our agents, 95 of 104 against 90, so several agents aren't more accurate. Ours are there to ask for what isn't public. The numbers are below |

**What the trials gave.** On 30 sealed cases, run twice:
- Ours got 90 of 104 needs right, with no false "yes" by the key. On 30 December we found that the key had added two amounts that may be one, so [2 of them were too hopeful](../trials/README.md#sealed-results-28-december-2026). That is fixed.
- One model that reads all the public facts got 95, with 2 false ones, for an eighth of the cost. With our page's check it has none either.
- On a smaller model it was clearly better: 91 against our 77.
- What agents add is asking: a company can say what it hasn't published.

**About "yes" in a challenge:** code accepts it only for an amount, a wait or a time that it can compare, in a sentence of the company that it has read word by word. For everything else, such as "data must stay in India", the page shows the sentence and says "Read it yourself". A company can still say something false. A challenge can lower the answer to "Will this backup work for you?", and never raise it. It can't change whether the drill says that the backup stays up. Another model can find other things, so the page says which model it used.

## Design

| Claim | Check it | What it covers |
| --- | --- | --- |
| The first result takes three clicks | "Run this drill" and two approvals | Clicks, counted by a test. How well a newcomer understands the page is open, because nobody outside the project has tested it |
| Every answer shows who said it, on what basis and when | "Who said what" under any result | Whose word it is. Whether the company was right is for its customer to test |
| It works by keyboard, on a phone, and in light and dark | An automatic accessibility check runs in `npm test`. On 1 January 2027 a script also ran the main drill at 360 x 740 and without a mouse: the verdict shows without scrolling, and the focus was visible at all 28 stops | What a script can check. The screen reader was last tried on 26 December 2026, before the page changed, and not by someone who uses one every day |
| "Not known" is a useful result | It names the one company to ask, and gives you the message to send | Whom to ask and what to send. Whether the company replies is up to it |

## Potential Impact

| Claim | Check it | What it covers |
| --- | --- | --- |
| The duty is real | EU and Indian banks must weigh the risk of depending on the same few companies, and record who is behind their suppliers. [Each duty, beside what Fallback gives](requirements.md#33-what-a-bank-must-do-and-what-this-gives-it) | The duty, not yet the choice: **no bank has tried Fallback.** India's rules leave out text-message suppliers, our own example |
| One company behind can take the backup down too | [Interac](https://www.interac.ca/en/content/news/interac-statement-on-rogers-outage/), Canada's payment network, July 2022: one carrier's outage stopped it, despite "redundant networks" | One network and its backup links, not two separate suppliers |
| Two suppliers can share a weak point, and it can be found first | A UK testing programme found that its two suppliers "both relied on the same fourth party", and one of them changed provider ([Risk Ledger](https://riskledger.com/resources/fourth-party-vendor-risk-management), which sells a product in this area) | A weak point found before it failed. The two never failed together, and only the vendor tells the story |
| We met the problem ourselves | We tried four backup AI providers. [OpenRouter's free Gemma](https://openrouter.ai/google/gemma-4-26b-a4b-it:free) has one provider behind it, Google AI Studio, and Google itself was another of the four. Run at the same time, they finished 0 of 5 and 1 of 5 challenges, so we dropped both. The Proof tab shows what would stop our AI now | Why it pays to look behind a supplier. Our own tests found the shared service, not Fallback, and the two were busy, not down. Our two backups may still share a weak point: [Groq](https://trust.groq.com/subprocessors) and [DeepInfra](https://trust.deepinfra.com/subprocessors), which [runs Vaaya's models](https://vaaya.ai/free-llm-api), both list Google's cloud |
| A cloud outage can hit the main supplier of login codes, and then the firm has to judge its backup | [Stytch's status page](https://status.stytch.com/cmgzdh3ty05sszejad6bwsml3), 20 October 2025. Codes by text failed because of its "primary messaging provider (related to AWS outage)", and it was "assessing whether it makes sense to switch to a backup provider" | The main supplier's outage. The report doesn't say whether the backup would have been hit too |
| Many suppliers share the companies behind them | [Risk Ledger](https://www.riskledger.com/communities/financial-services-insurance) reports 776 companies behind 98 direct suppliers of 8 financial firms, and 92 possible concentration risks, 62 of them beyond the direct suppliers. On 20 October 2025, [Connect Rocket](https://status.connectrocket.com/upcoming/202510) said that "several of our key telephony partners" were disrupted by one Amazon outage | Shared companies in general. How often a backup shares one with the main supplier is the next row. Risk Ledger sells a product in this area, and "possible" is its word. Connect Rocket doesn't say which partner was a backup |
| A backup often has the same host as the main supplier | Our own count, 1 January 2027, because we found none. Of 15 suppliers of text messages and login codes whose public lists we could read, 8 name Amazon Web Services as a host of that service. **Of the 105 pairs that the 15 can form, 37 (35%) name the same host.** In 4 pairs, one supplier also carries messages through the other, which makes 40 pairs that share something. Every list, its date and its words are in [`shared-hosts.json`](../trials/shared-hosts.json), and `node trials/shared-hosts.js` counts them | A shared host on 15 public lists. It is a reason to ask, not proof that both would stop: a supplier can run in several regions or clouds, and have servers of its own. Which pairs real firms choose, nobody publishes. It isn't a random sample, and a supplier that publishes no list isn't in it |
| An outage is expensive | 57% of the data centre operators asked said that their last major outage cost more than $100,000 ([Uptime Institute, May 2026](https://uptimeinstitute.com/about-ui/press-releases/uptime-announces-annual-outage-analysis-report-2026)) | Outages in general, in a survey of data centre operators. It doesn't single out banks or failed backups |
| A main and a backup supplier do fail together | [Okta's status page](https://status.okta.com/), incident I-11899 of 28 October 2026. Many phones in China got no login code. A phone network behind the main text supplier had begun to block its messages, and in the same days the backup had trouble with a company behind it. The switch didn't start by itself, because the main supplier had accepted each message | Two failures at once. They had no shared cause: Okta gave a different one for each supplier, and Fallback would have said "not known" |
| One firm can use it before any supplier joins | Choose "Compare two suppliers' public lists" and paste both: five steps, or two clicks with made-up lists. Or choose "Compare contracts", for two in a bank's register | Companies that both lists name. Whether one of them would stop both is the question to ask next, and the page writes it. We tried three pairs of real suppliers' public lists, and each ended in a shared cloud company that nobody typed. A model on our computer read them, not the live one, and a script chose what to tick |
| A supplier can join without us | [The kit](../kit/README.md), which a test adds to an ordinary website as its guide says, [a check](https://fallback-drill.pages.dev/format/#check) that needs nothing installed, and [the open format](https://fallback-drill.pages.dev/format/) for a site built any other way. One was written from the guide alone, and it works | One site, written by an AI coding agent from the guide alone. No real supplier has joined yet, so we don't know how long a person needs |

### The real cases

The site tells these without names (QR-58). Here they are, each read on the date given.

| On the site | Who | Read on |
| --- | --- | --- |
| One cloud outage disrupted login codes at a large supplier, October 2025 | Twilio, in [its status report](https://status.twilio.com/incidents/2mjg0mr2pf29) of 20 October 2025, which blames an AWS incident | December 2026 |
| A rival lists the same cloud | Sinch, in [its list of subprocessors](https://sinch.com/legal/data-protection-agreement-sub-processors/). A list shows use, not what would stop | December 2026 |
| One carrier's outage took down a country's payment network, July 2022 | [Interac](https://www.interac.ca/en/content/news/interac-statement-on-rogers-outage/), Canada. The carrier was Rogers | 31 December 2026 |
| A cloud outage hit the main text supplier of a firm that sends login codes for others, October 2025 | [Stytch](https://status.stytch.com/cmgzdh3ty05sszejad6bwsml3) | 1 January 2027 |
| A UK testing programme found that two suppliers relied on the same company | Told by [Risk Ledger](https://riskledger.com/resources/fourth-party-vendor-risk-management), which doesn't name the programme's suppliers and sells a product in this area | 31 December 2026 |

### Our own case

| On the site | Who |
| --- | --- |
| Our main AI provider, and the company that hosts this site | Cloudflare, for both |
| Two other companies take over | [Vaaya](https://vaaya.ai/free-llm-api), then Groq |
| The two we dropped, and the service behind them | OpenRouter's [free Gemma](https://openrouter.ai/google/gemma-4-26b-a4b-it:free) and Google AI Studio itself. Both ran on Google AI Studio |
| Behind both backups is a company that lists the same cloud | [Groq](https://trust.groq.com/subprocessors) and [DeepInfra](https://trust.deepinfra.com/subprocessors), which runs Vaaya's models, both list Google's cloud |

## Quality of the Idea

| Claim | Check it | What it covers |
| --- | --- | --- |
| The company behind a supplier can overturn the supplier's own claim | The first drill: the backup says it works, and its telecom says it won't | One drill, with facts that we wrote to show it. How often it happens with real companies is what the format would let a firm find out |
| A backup can stay up and still be unable to take you on | Choose Quillping as the backup. It keeps working without Cloud X, but [its own facts](https://quillping.pages.dev/facts.json) say that the sign-in of the console for new customers runs on Cloud X. In an outage it takes them on by phone, on working days from 09:00 to 18:00. That is published. Its two-hour wait in a large outage isn't in its published answers, and our agents get it by asking | A gap that we wrote into the demo, because no real supplier answers drills yet |
| Refusing is an answer | A company can say "won't say", and the result is then "not known", never "holds" | Public answers. What a company tells its own customers in private is up to it |
| It's different from what exists | [A dated comparison](requirements.md#31-the-closest-work-and-what-is-different) with the closest products and entries, and what each does better | The pages we read by that date. We didn't use every product, and may have missed one |

**Who it is for, and why now.** The main user is the person who answers for resilience at a bank or an insurer. EU law tells that person's firm to weigh the risk of depending on the same or closely connected providers, and to record who is behind its critical suppliers. India's rules ask for the same inventory, but leave out text-message suppliers, our own example. No bank has tried Fallback yet.

## Where each result stands, and the next step

The site works today. These are the points where more evidence would help, what we have now, and why.

- **Accuracy of several agents.** Asking is their job, not better reading. The [sealed trial](../trials/README.md) found no gain in accuracy against one model that reads everything. New rules on 1 January 2027 helped on the cases we had already opened, and [not on a new run of the unread ones](../trials/README.md#the-rules-of-1-january-2027-on-the-same-cases). One of its four pass marks was missed too: in 3 of 60 runs, a need was left out of the question. That is fixed: on 30 new sealed cases, no finished run left one out. But those ran on a smaller model, where our agents got only 74% of needs right and missed the 80% mark.
- **The same finding from every AI provider.** On "We must be switched on within an hour", our agents should find the two-hour wait each time. Our mark is 4 of 5 runs at each provider, and we haven't met it on the current version. On 31 December 2026 it was 5 of 5 at Cloudflare, 5 of 5 at Vaaya and 3 of 4 at Groq. On 1 January 2027, on the live site, Cloudflare missed it in 1 of 2. After a fix it found it in 2 of 2. Groq missed it once, Vaaya was down, and neither has run again since.
- **Good answers when Cloudflare's AI fails.** Vaaya runs the same model, and Groq another one. Each [finished five real challenges](../trials/README.md#backup-providers-30-december-2026), but neither ran the scored cases, so we don't know how accurate they are. The last resort, GLM, gave no false "yes" on 12 practice cases, but got only 7 of 20 needs right. Drills use no model, so this doesn't touch them.
- **How often a drill gives a clear answer.** Expect "not known" often: silence never counts as good news here. In our simulated drills it was about one verdict in six when every company that answered told the truth, and one in three when each company knew only its own list ([method](architecture.md#12-what-has-been-tried-and-what-hasnt)).
- **Suppliers that nobody can ask.** Where a supplier has no assistant, comparing two public lists or entering what a contract says works instead. Nothing finds a company that nobody listed.
- **Use by a real company.** Fallback is new, and no outside company uses it yet. That is why the five companies in the demo are made up. One firm can start without any supplier joining.
- **Life after the contest.** [One person looks after it](../README.md#who-looks-after-it).
