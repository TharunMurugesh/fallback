# The proof, on one page

Each claim we make for a judging criterion, where to check it, and what it doesn't show. Last changed on 1 January 2027.

The fastest check is the site itself: open [fallback-drill.pages.dev](https://fallback-drill.pages.dev), choose "Run this drill" and approve both cards. No account or key is needed.

## Technological Implementation

| Claim | Check it | What it doesn't show |
| --- | --- | --- |
| The verdict comes from fixed rules, never from a model | [The rules](../sites/fallback/core/) have no network, clock or model. `npm test` runs them on cases with known answers, and against a second, simpler version on over 200,000 random drills | The answers can still be untrue. A supplier that hides a company gets a better verdict than it should |
| Six separate sites work together through the challenge's own tools | A drill asks each company on its own address, after you approve it. All six pass the challenge's `check_site.mjs`, last run on 31 December 2026 | That check looks at one site at a time. It can't see which sites ask each other, but the drill's "Who said what" can |
| A challenge follows a doubt to the company behind a supplier | Watch the recorded challenge on the site, or start one with the free model | The free AI has daily limits that everyone shares, at three companies, so it can be used up |
| We measured the agents, and published every run | [The trials](../trials/README.md), with two simpler designs beside ours | **That several agents are more accurate than one.** They weren't: 90 of 104 needs right, against 95 for one model that reads all the public facts. The numbers are below |

**What the trials gave.** On 30 sealed cases, run twice:
- Ours got 90 of 104 needs right, with no false "yes" by the key. On 30 December we found that the key had added two amounts that may be one, so [2 of them were too hopeful](../trials/README.md#sealed-results-28-december-2026). That is fixed.
- One model that reads all the public facts got 95, with 2 false ones, for an eighth of the cost. With our page's check it has none either.
- On a smaller model it was clearly better: 91 against our 77.
- What agents add is asking: a company can say what it hasn't published.

**About "yes" in a challenge:** code accepts it only for an amount, a wait or a time that it can compare, in a sentence of the company that it has read word by word. For everything else, such as "data must stay in India", the page shows the sentence and says "Read it yourself". A company can still say something false. A challenge can lower the answer to "Will this backup work for you?", and never raise it. It can't change whether the drill says that the backup stays up. Another model can find other things, so the page says which model it used.

## Design

| Claim | Check it | What it doesn't show |
| --- | --- | --- |
| The first result takes three clicks | "Run this drill" and two approvals | We measured clicks, not how well newcomers understand it. Nobody outside the project has tested it |
| Every answer shows who said it, on what basis and when | "Who said what" under any result | Whether the company was right |
| It works by keyboard, on a phone, and in light and dark | An automatic accessibility check runs in `npm test`. On 1 January 2027 a script also ran the main drill at 360 x 740 and without a mouse: the verdict shows without scrolling, and the focus was visible at all 28 stops | The screen reader was last tried on 26 December 2026, before the page changed, and not by someone who uses one every day |
| "Not known" is a useful result | It names the one company to ask, and gives you the message to send | That the company will reply |

## Potential Impact

| Claim | Check it | What it doesn't show |
| --- | --- | --- |
| The duty is real | EU and Indian banks must weigh the risk of depending on the same few companies, and record who is behind their suppliers. [Each duty, beside what Fallback gives](requirements.md#33-what-a-bank-must-do-and-what-this-gives-it) | That a bank would choose this over its own spreadsheet. **No bank has tried it.** India's rules leave out text-message suppliers, our own example |
| One company behind can take the backup down too | [Interac](https://www.interac.ca/en/content/news/interac-statement-on-rogers-outage/), Canada's payment network, July 2022: one carrier's outage stopped it, despite "redundant networks" | Two separate suppliers failing. These were backup links |
| Two suppliers can share a weak point, and it can be found first | A UK testing programme found that its two suppliers "both relied on the same fourth party", and one of them changed provider ([Risk Ledger](https://riskledger.com/resources/fourth-party-vendor-risk-management), which sells a product in this area) | A failure. The two never failed together, and only the vendor tells the story |
| We met the problem ourselves | We tried four backup AI providers. [OpenRouter's free Gemma](https://openrouter.ai/google/gemma-4-26b-a4b-it:free) has one provider behind it, Google AI Studio, and Google itself was another of the four. Run at the same time, they finished 0 of 5 and 1 of 5 challenges, so we dropped both. The Proof tab shows what would stop our AI now | That Fallback found it. Our own tests did, and the two were busy, not down. Our two backups may still share a weak point: [Groq](https://trust.groq.com/subprocessors) and [DeepInfra](https://trust.deepinfra.com/subprocessors), which [runs Vaaya's models](https://vaaya.ai/free-llm-api), both list Google's cloud |
| A cloud outage can hit the main supplier of login codes, and then the firm has to judge its backup | [Stytch's status page](https://status.stytch.com/cmgzdh3ty05sszejad6bwsml3), 20 October 2025. Codes by text failed because of its "primary messaging provider (related to AWS outage)", and it was "assessing whether it makes sense to switch to a backup provider" | That the backup would have been hit too. The report doesn't say |
| Many suppliers share the companies behind them | [Risk Ledger](https://www.riskledger.com/communities/financial-services-insurance) reports 776 companies behind 98 direct suppliers of 8 financial firms, and 92 possible concentration risks, 62 of them beyond the direct suppliers. On 20 October 2025, [Connect Rocket](https://status.connectrocket.com/upcoming/202510) said that "several of our key telephony partners" were disrupted by one Amazon outage | How often a backup shares one with the main supplier. That is the next row. Risk Ledger sells a product in this area, and "possible" is its word. Connect Rocket doesn't say which partner was a backup |
| A backup often has the same host as the main supplier | Our own count, 1 January 2027, because we found none. Of 15 suppliers of text messages and login codes whose public lists we could read, 8 name Amazon Web Services as a host of that service. **Of the 105 pairs that the 15 can form, 37 (35%) name the same host.** In 4 pairs, one supplier also carries messages through the other, which makes 40 pairs that share something. Every list, its date and its words are in [`shared-hosts.json`](../trials/shared-hosts.json), and `node trials/shared-hosts.js` counts them | That both would stop: a supplier can run in several regions or clouds, and have servers of its own. That real firms choose such pairs: nobody publishes that. It isn't a random sample, and a supplier that publishes no list isn't in it |
| An outage is expensive | 57% of the data centre operators asked said that their last major outage cost more than $100,000 ([Uptime Institute, May 2026](https://uptimeinstitute.com/about-ui/press-releases/uptime-announces-annual-outage-analysis-report-2026)) | What a failed backup costs. It is a survey of data centre operators, not of banks |
| A main and a backup supplier do fail together | [Okta's status page](https://status.okta.com/), incident I-11899 of 28 October 2026. Many phones in China got no login code. A phone network behind the main text supplier had begun to block its messages, and in the same days the backup had trouble with a company behind it. The switch didn't start by itself, because the main supplier had accepted each message | A shared cause. Okta gave a different one for each supplier, and Fallback would have said "not known" |
| One firm can use it before any supplier joins | Choose "Compare two suppliers' public lists" and paste both: five steps, or two clicks with made-up lists. Or choose "Compare contracts", for two in a bank's register | It finds companies that both name. Whether one of them would stop both is still a question to ask. We tried three pairs of real suppliers' public lists, and each ended in a shared cloud company that nobody typed. A model on our computer read them, not the live one, and a script chose what to tick |
| A supplier can join without us | [The kit](../kit/README.md), which a test adds to an ordinary website as its guide says, [a check](https://fallback-drill.pages.dev/format/#check) that needs nothing installed, and [the open format](https://fallback-drill.pages.dev/format/) for a site built any other way. One was written from the guide alone, and it works | No real supplier has joined. An AI coding agent wrote that site, so we don't know how long a person needs |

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

| Claim | Check it | What it doesn't show |
| --- | --- | --- |
| The company behind a supplier can overturn the supplier's own claim | The first drill: the backup says it works, and its telecom says it won't | How often that happens with real companies |
| A backup can stay up and still be unable to take you on | Choose Quillping as the backup. It keeps working without Cloud X, but [its own facts](https://quillping.pages.dev/facts.json) say that the sign-in of the console for new customers runs on Cloud X. In an outage it takes them on by phone, on working days from 09:00 to 18:00. That is published. Its two-hour wait in a large outage isn't in its published answers, and our agents get it by asking | That real suppliers have such a gap. We made this one up |
| Refusing is an answer | A company can say "won't say", and the result is then "not known", never "holds" | |
| It's different from what exists | [A dated comparison](requirements.md#31-the-closest-work-and-what-is-different) with the closest products and entries, and what each does better | We may have missed one. We read their pages, and didn't use every product |

**Who it is for, and why now.** The main user is the person who answers for resilience at a bank or an insurer. EU law tells that person's firm to weigh the risk of depending on the same or closely connected providers, and to record who is behind its critical suppliers. India's rules ask for the same inventory, but leave out text-message suppliers, our own example. No bank has tried Fallback yet.

## What isn't proven yet

- **A gain in accuracy from several agents.** The [sealed trial](../trials/README.md) found none against one model that reads everything. New rules on 1 January 2027 helped on the cases we had already opened, and [not on a new run of the unread ones](../trials/README.md#the-rules-of-1-january-2027-on-the-same-cases). One of its four pass marks was missed too: in 3 of 60 runs, a need was left out of the question. That is fixed: on 30 new sealed cases, no finished run left one out. But those ran on a smaller model, where our agents got only 74% of needs right and missed the 80% mark.
- **The same finding from every AI provider.** On "We must be switched on within an hour", our agents should find the two-hour wait each time. Our mark is 4 of 5 runs at each provider, and we haven't met it on the current version. On 31 December 2026 it was 5 of 5 at Cloudflare, 5 of 5 at Vaaya and 3 of 4 at Groq. On 1 January 2027, on the live site, Cloudflare missed it in 1 of 2. After a fix it found it in 2 of 2. Groq missed it once, Vaaya was down, and neither has run again since.
- **Good answers when Cloudflare's AI fails.** Vaaya runs the same model, and Groq another one. Each [finished five real challenges](../trials/README.md#backup-providers-30-december-2026), but neither ran the scored cases, so we don't know how accurate they are. The last resort, GLM, gave no false "yes" on 12 practice cases, but got only 7 of 20 needs right. Drills use no model, so this doesn't touch them.
- **That most drills give a clear answer.** Expect "not known" often. In our simulated drills it was about one verdict in six when every company that answered told the truth, and one in three when each company knew only its own list ([method](architecture.md#12-what-has-been-tried-and-what-hasnt)).
- **Help where nobody can be asked.** AI agents can't help when a supplier has no assistant to ask, and they can't find a company that nobody listed.
- **Use by a real company.** No outside company uses Fallback yet, and all five companies in the demo are made up.
- **Life after the contest.** [One person looks after it](../README.md#who-looks-after-it).
