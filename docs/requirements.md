# Fallback: product requirements

Version 1.9, 2026-12-23. Status: design approved, wording still a draft. Versions 1.3 to 1.7 answer five hostile reviews from the judges' side, and version 1.7 adds what the organisers said in their two published Q&As (section 10.2). Version 1.8 makes live challenges free for everyone: the site now provides the model, and nobody needs a key. Version 1.9 closes a gap found while building the rules (BR-7). The main changes since 1.2: a clear verdict when a supplier is contradicted, a second backup to switch to, a challenge that questions two companies, use before any supplier joins, less mandatory scope, a measured answer to "what if nobody answers?", and a "not known" that says what it depends on

This document says what Fallback must do and how we will prove it. The design choices behind it are listed in section 12, the [specification](specification.md) says what it is built with, and the [architecture](architecture.md) shows how the parts work together. The [problem statement](problem-statement.md) has the wording for the submission.

**How to read it.** Each requirement has a permanent ID, a priority and a check.
- **Must:** we don't submit without it. **Should:** built once every Must passes. **Could:** only if time is left.
- Checks: **auto** (a script or test), **manual** (a written walkthrough), **review** (someone reads it).
- **Needed company:** an outside company that a supplier's service can't run without, such as its telecom company.
- The structure follows ISO/IEC/IEEE 29148 (requirements) and ISO/IEC 25010 (quality areas), scaled down to a 19-day project.

## 1. Product in brief

**Problem.** Companies pay for a backup supplier in case the main one fails, but they don't know which failures would take down both at once.

**Product.** Fallback is a website where a firm picks a failure and asks its main supplier and its backup the same question: "If this fails, do you still work?" Each supplier answers from its own website. Fallback then asks the companies those suppliers need the same question. It compares the answers and says whether the backup holds, and why. If a company has no drill answers yet, the user can enter what they already know about it, and the result is marked as their own reading.

**What it is not.** It is a rehearsal on paper, based on what suppliers say. It is not a test of their systems, and not proof of compliance with any law.

## 2. Users

| User | Goal | Today |
|---|---|---|
| **Resilience lead** at a mid-sized bank or insurer (main user) | Find failures that would take down both suppliers, before they happen | Sends each supplier a separate questionnaire and compares the answers by hand |
| **Supplier's assurance team** | Answer once, in one format, and stay in control of what is shared | Answers "multiple requests in varying formats" |
| **Site builder** | Make a supplier's site able to answer drills | No shared format found |
| **Challenge judge** | Understand and try the product in a few minutes, possibly without a model key | Not applicable |

We have not interviewed these users. The first two rows come from the published sources below.

## 3. Evidence

There will be no field studies or interviews. The case rests on public documents, all opened and checked on 23 December 2026.

| Finding | Source | What it supports |
|---|---|---|
| EU law tells financial firms to consider whether a contract for a critical service would leave them with several contracts with the same provider "or with closely connected" providers. It also tells them to assess how long subcontracting chains affect their oversight | [DORA, Article 29](https://www.digital-operational-resilience-act.com/Article_29.html) | The problem is a legal duty, not our opinion |
| For critical services, firms must "identify alternative solutions" and have exit strategies that cover a provider's failure | [DORA, Article 28(8)](https://www.digital-operational-resilience-act.com/Article_28.html) | Firms need a real alternative, which is only useful if it holds |
| 29% of the 3,383 major incidents reported by EU financial firms in 2025 came from a failure at an outside party | [EU supervisors' report](https://eba.europa.eu/sites/default/files/2026-06/29b60c21-4ff3-4e1e-9308-7c8225d5cc01/ESAs%202025%20report%20on%20major%20ICT-related%20incidents.pdf) | Outside failures are common. The report doesn't count shared backups, and it says two thirds of these incidents caused "no or minor disruption" to clients and transactions |
| 38 of the largest UK banks and market operators rehearsed a global cloud outage on 8 October 2026 | [Bank of England](https://www.bankofengland.co.uk/news/2026/october/cmorg-holds-sector-wide-cloud-outage-simulation-exercise) | Rehearsing a named failure is accepted practice |
| "Third parties have historically been reluctant to divulge details of their resilience capabilities" | [SIFMA, 2026 update](https://www.sifma.org/wp-content/uploads/2025/04/Third-Party-Resilience_Increasing-Transparency-2026-Update.pdf) | Refusal must be a normal answer |
| Suppliers face "multiple requests in varying formats". The guide asks them to give clients a resilience statement and a summary of their test plans, with "non-disclosure agreements and need to know mechanisms" where detail is sensitive. Without it, firms "may be forced to adopt a precautionary approach" | [CMORG guide, 2024 (PDF)](https://cmorg.org.uk/sites/default/files/2024-09/CMORG%20Collaborative%20Scenario%20Testing%20of%20Third%20Parties%20-%20Effective%20Practices%20-%20TLP%20CLEAR%20-%20September%202024_1.pdf) | One format, and "not known" never counts as safe. The guide doesn't ask for public answers. That is our choice (section 3.2) |
| A national payment network had "redundant networks, including circuit diversity". One carrier's outage took its services down on 8 July 2022, and it then added a second carrier | [Interac, July 2022, updated 2023](https://www.interac.ca/en/content/news/interac-statement-on-rogers-outage/) | A backup that shares a company with the main one fails with it. These were backup links, not a second supplier |
| Two rival text-message suppliers each name Amazon Web Services as a host: Twilio for "All Services & Products", Sinch for "Messaging". Twilio adds that the telecom companies it uses are not on its list | [Twilio](https://www.twilio.com/en-us/legal/sub-processors) and [Sinch](https://sinch.com/legal/data-protection-agreement-sub-processors/) lists, December 2026 | Suppliers already publish some of what we ask for. The lists don't say what would stop, for how long, or which telecom is behind them, so someone still has to ask |
| A UK public testing programme bought a critical item from two separate suppliers. Mapping showed that "both relied on the same fourth party", and the fix was a change of provider | [Risk Ledger](https://riskledger.com/resources/fourth-party-vendor-risk-management) (sells a product in this area) | This exact problem, with two separate suppliers. The two did not fail together. The weak point was found first |
| An engineering team's build system stopped in an Amazon outage because of a base image it hadn't noticed: "Regrettably, we hadn't noticed it either" | [incident.io, October 2025](https://incident.io/blog/service-disruption-october-20th-2025) | Hidden dependencies catch capable teams. This was a build tool, not a backup supplier |
| When a backup shares a company with the main supplier, "you can switch to a different backup, or ask the backup to change its own provider" | [Risk Ledger](https://riskledger.com/resources/fourth-party-vendor-risk-management) (sells a product in this area) | What a user does with a bad verdict: compare another backup (FR-33) |

**What we can't claim**
- That any bank or supplier has asked for this, or would use it.
- That nobody simulates supplier outages. [Fusion](https://www.fusionrm.com/platform/scenario-testing/) does, on the client's own data.
- That we know of a named case where a main and a separate backup supplier failed together. Interac did fail, but those were backup links. The testing programme had two separate suppliers, but its shared weak point was found before it failed, and only the vendor tells that story.
- That an outage at Amazon would stop Twilio or Sinch. Their lists show use, not what would happen.
- That we discovered the problem. [Risk Ledger](https://riskledger.com/resources/are-our-backup-suppliers-actually-independent) has written about it.
- That checking a claim with a third party, or an agent that can only add doubt, is a new idea. Others already do both.

### 3.1 The closest work, and what is different

**Entries on the challenge's list** (273 entries on 260 hosts, searched on 23 December 2026)

| Entry | What it already does | What we add |
|---|---|---|
| Lot Trace Chain | Asks three supplier tiers on separate sites, each after a card, and traces a bad lot back | It follows records. It doesn't compare two suppliers or test a claim against the company behind it |
| Flight Rights Desk and Second Opinion Lab | Asks other people's sites the same question with no key, and compares the answers. Ships one reusable file | It checks answers against rule text. There is no rule text for "will you still work?" |
| OpenRFQ, Guild Street | Ask several suppliers. Code decides, not the model | They choose the best offer. We look for a shared weak point |
| Memory Court | Counts the independent sources behind reports: "Hearing a claim three times is not three sources". Has what-ifs, and asks other sites | The same worry about false independence, for claims. We apply it to suppliers in a failure, and the company behind one can answer back |
| Upstream | Says whether a provider is down now. Code decides, the model explains | It reports an outage that has started. We ask about one that hasn't |
| CommonTable | Asks four parties on separate sites, code decides, and a recorded run plays without a key | It checks quotes against published terms |
| Sketch Desk | Reviews a drawing of a system "for single points of failure" | It works from what the user draws. No company in the drawing is asked |

**Products**

| Product | What it already does | What it leaves open |
|---|---|---|
| [Bitsight](https://www.bitsight.com/guides/fourth-party-concentration-risk-mapping-2026) | Finds shared companies behind suppliers "without relying on vendor self-reporting" | Its own guide says discovery "is not a substitute for confirming operational regions, failover arrangements, or business impact with your vendors" |
| [Risk Ledger](https://riskledger.com/resources/concentration-risk-101) | Suppliers declare their own suppliers on a shared map. Its guide tells firms to ask "What keeps running if it fails, and for how long?" and to record what they can't confirm "as unknown rather than treating it as safe" | That is our question and our caution, as advice for a person to follow. We found no step where the companies behind a supplier answer it |
| [BCM.Center](https://bcm.center/tools/dependency-concentration-risk-analyzer) | A free tool that scores hidden shared dependencies, inside the browser | The user scores their own firm. Nobody else is asked |
| [Botminds](https://botminds.ai/solutions/operational-resilience-management) (closest) | An agent "flags when a backup shares a failure with the primary", from the firm's own documents | "The agent does not contact a supplier on its own". Nobody behind the supplier is asked |
| Fusion | Simulates outages on the client's own data | We found no step where suppliers answer |
| [Drata](https://drata.com/products/risk/agentic-tprm-assessment) and [Crest](https://crest.digital/blog/agentic-vendor-risk-assessment/) | Agents that review a supplier's documents and write "targeted follow-up questions" about the gaps | The questions go to the supplier. We found no step that takes its reply to the company behind it |

So these are **not** new: asking several sites, consent cards, code that decides, use without a key, finding shared companies, spotting that a backup shares a failure with the main supplier, and an agent that asks a supplier a follow-up question. **What we claim is one thing:** a verdict for one named failure and one accepted downtime, in which the company behind a supplier can overturn that supplier's own claim. We found no listed entry or product that does this. We read public pages only.

### 3.2 What a supplier would publish

Our sources pull two ways: suppliers want one format, but won't publish sensitive detail. So the format asks for the least that still gives a verdict.

**Why would any supplier go first?** We have no proof that one would. The best case is a smaller supplier that wants to be chosen as someone's backup:
- **It gains by answering.** A firm comparing two backups sees one that says "holds" with its telecom's word behind it, and one that says nothing.
- **It risks little.** It publishes an outcome, a time and a few company names, not locations, versions or contacts (QR-36). It can say "won't say" to any failure.
- **It works alone.** One willing supplier is enough. The firm enters its own reading of the others (FR-58). If the supplier's telecom hasn't joined, the firm enters that too, and the result is marked.

Large suppliers have less reason to join, and we don't assume they will.

**Doesn't honesty cost a supplier?** It can. A supplier that lists its cloud company gets "not known" while that company is silent, and one that leaves it out gets "holds". Two rules narrow the gap, and neither closes it:
- **Listing it isn't a dead end.** The honest supplier's result reads "Not known. Holds if Cloud Y stays up", not a bare "not known" (BR-15).
- **Leaving it out must be said out loud.** Every supplier states whether it runs on its own servers or on a company in its list. If it says neither, every "holds" carries the warning "This supplier doesn't say where it runs" (BR-16). A supplier can still lie, but then the false statement is on its own site with a date.

**What if almost nobody answers?** That is the likely start, so we measured it. This is the share of drills that end in something better than "not known", in invented worlds where every answer is true ([method and limits](architecture.md#14-what-has-been-tried-and-what-hasnt)):

| Who answers for themselves | The firm enters nothing | It knows half of the rest | It knows all of the rest |
|---|---|---|---|
| Nobody | 0% | 35% | 92% |
| Both suppliers, but no company behind them | 46% | 66% | 92% |
| Both suppliers, and half the companies behind them | 66% | 79% | 92% |

Three things follow:
- **With nobody on board, the product is only as useful as what the firm already knows.** So the first real user is one firm that fills in its own readings, and FR-58 can't be cut.
- **Two willing suppliers and silent telecoms rarely give a clean "holds".** It was under 2% of those drills. But every "not known" there came with a condition that code can work out, such as "holds if Cloud Y stays up" (FR-29). That turns a dead end into one named company to call.
- **Each company that answers saves the firm a phone call and removes the "own reading" mark.** That is the reason to grow, not a condition for starting.

| Level | What it holds | Who sees it | Status |
|---|---|---|---|
| **Public answer** | Works, stops, or back after a time; the few companies it can't run without; the date checked | Anyone | Built |
| **Facts for its agent** (optional) | Terms a customer would ask about, such as how much extra load can be added and how fast. The guide says to publish only what a sales page would | Anyone. Agent instructions are public files (C-09) | Built. This is more than the answer itself needs. A supplier that adds none still gets a verdict, but its agent can only say "I don't know" |
| **"Won't say"** | Nothing more | Anyone | Built. The verdict becomes "not known" |
| **The user's own reading** | What the firm already knows from a contract, a call or a public list | The user only. It stays in the browser | Built (FR-58) |
| **Private answer** | The same format, given only to signed-in customers under an NDA | Known customers | Not built. It needs the supplier's own server and login |

Limiting a shared action to named sites (`callerOrigins`) is **not** a private level. The facts of a static site are public files, whoever is allowed to ask.

## 4. Goals and measures

| Goal | Measure | Target |
|---|---|---|
| The verdict can be trusted (**main measure**) | Correct verdicts on the known-answer set (QR-01) | 100%, with no false "holds" |
| A newcomer understands it fast | Clicks from opening the site to the first verdict, without a key | 3, counting both approval cards |
| Others can join without us | Time to add a new supplier in a clean folder, using only the kit's README | 30 minutes or less |
| It meets the challenge's Stage 1 rules | `check_site.mjs` result on every site we publish | PASS on all |

The targets are ours. None is an industry benchmark.

## 5. Scope

**In:** one main supplier, one backup, one failure at a time; made-up companies; six websites (Fallback, a main supplier, two backup suppliers and two telecom companies); an open answer format; a kit for suppliers; a checker.

**Out:** accounts and logins, private answers for known customers (section 3.2), monitoring, trust scores, signed receipts, asking more than one step behind a supplier, publishing data about real companies, and any agent that speaks for a real company. A user may enter a real company for their own use (FR-58). It never leaves their browser.

## 6. Limits we must design within

Checked in the challenge repo on 23 December 2026: the spec, the linking guide, the conformance guide and the runtime's code.

| ID | Limit | Effect on Fallback |
|---|---|---|
| C-01 | One visitor message allows 4 partner calls, 1 per partner network, shared by the whole chain | Only the challenger makes partner calls, and it makes two at most: a supplier, then a company that supplier needs. The page runs drills, so they don't count |
| C-02 | A message has 90 seconds. Time spent on the runtime's own consent cards is not counted | Starting a drill must return at once, because time on our own approval card would count. The challenger runs in its own message |
| C-03 | The runtime sets no timeout on fetching a partner's files | The page sets its own 20-second limit in drills. The challenger only calls a supplier that has just answered |
| C-04 | The consent card shows only the first 140 characters of a request | The whole question must fit |
| C-05 | Sites on the same origin get no consent card. Two projects under one `name.github.io` share an origin | Each of the six sites needs its own host name |
| C-06 | An address that isn't in `allowed_peers` is refused, unless `peer_policy` is open or the site published the link itself | "Paste any supplier" needs an open policy and two empty link slots. The linking guide advises against both, because an empty slot makes the chat ask the visitor for an address. We need them because the partner isn't known in advance, and the page fills the slots itself. The build will print a warning about each. The checker accepts both |
| C-07 | A supplier's text answer passes through a model | The page reads drill answers directly from each supplier's bridge. Chat replies never count towards a verdict |
| C-08 | A supplier's shared reads check the site the visitor is on, not the site that asked | Open joining needs reads shared with everyone (`"*"`), so shared answers must be safe to publish |
| C-09 | Agent instructions are public files | No private rules or secrets in them |
| C-10 | The checker calls our actions with made-up values, and never contacts partner sites | Actions must reject bad input cleanly. Cross-site drills need our own tests |
| C-11 | The rules apply the spec as it stood on 11 November 2026 | The one edit since then only fixed links and typos, so the current text is safe to follow |
| C-12 | The runtime keeps a linked supplier's address in memory and in the browser's storage, and reuses it | The page must reset both before every challenge |
| C-13 | The spec calls cross-site actions an extension. Its minimum way to link sites is loading a partner's network after approval | The challenger must use that minimum way, on the live sites |
| C-14 | Once loaded, a partner's network can fetch any address with no consent card, and its model calls are paid by whoever pays for ours: the site's free allowance or the visitor's key | The page must limit what it can reach and how many model calls it makes |

## 7. Functional requirements

### 7.1 Set up a drill

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-01 | On first visit, the site shall offer a ready-made drill that starts with one action: Cloud X fails for 4 hours, and 60 minutes of downtime is acceptable. The backup says it works, and its own telecom says it will be down | Must | manual |
| FR-02 | The user shall be able to choose the main supplier, the backup, the failure, how long it lasts (30 minutes, 4 hours or 24 hours), and the longest downtime they can accept (15 minutes, 1 hour or 4 hours) | Must | auto |
| FR-03 | The site shall offer at least three failures. At least one takes down both sample suppliers and at least one does not | Must | auto |
| FR-04 | The user shall be able to describe a failure in their own words. The site shall show how it understood the failure before it asks any supplier | Should | manual |
| FR-05 | If a described failure doesn't match one the format supports, the site shall say so and offer the nearest ones. It shall not guess | Should | auto |
| FR-06 | The assistant shall be able to read the finished result and explain it. It shall never be able to do something the user can't do with the page's own controls, and both shall show the same state | Must | auto |
| FR-07 | The assistant shall also be able to propose a drill or a change to one, which applies after a click. With FR-04 and FR-05, this is the first Should to build, because typing a worry is the first thing many visitors will try | Should | auto |
| FR-08 | The user shall be able to give their plan with each supplier, and an answer for another plan shall not count for them (BR-12). Until this is built, the page shows the plan each answer covers | Should | auto |

### 7.2 Ask the suppliers and the companies they need

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-10 | The site shall ask every company in a drill the same question, with the same failure and duration | Must | auto |
| FR-11 | Each company shall answer from its own origin, using its own published files | Must | auto |
| FR-12 | Before it contacts a company, the site shall show the company's name if known and its host, show the full question and wait for approval. One card may list several companies if the user can untick each one | Must | auto |
| FR-13 | If the user declines a company, the site shall not contact it, shall record "not asked", and shall finish the drill with what it has | Must | auto |
| FR-14 | A supplier shall be able to answer: keeps working, stops, stops then recovers after a stated time, doesn't know, or won't say | Must | auto |
| FR-15 | Each answer shall say which service and plan it covers, what it is based on (a statement or a dated test), when it was last reviewed, and, for a supplier, which companies the service needs and whether it runs on its own servers or on one of those companies | Must | auto |
| FR-16 | If a company doesn't answer within 20 seconds of approval, the site shall mark it "no answer" and continue | Must | auto |
| FR-17 | When a supplier says it will be up in time, the site shall ask every company it needs, once per drill, one step deep and six at most. Any it doesn't ask shall count as not confirmed. If one of those companies names another that gave no usable answer, the verdict shall say so by name | Must | auto |

### 7.3 Give the verdict

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-20 | The site shall give exactly one verdict per drill, following the rules in section 8 | Must | auto |
| FR-21 | The same answers shall always give the same verdict, whichever model is used | Must | auto |
| FR-22 | The verdict shall name the failure it applies to. It shall never call a backup "safe" in general. Under every "holds" the page shall say: "This means it stays up. It doesn't cover how much load it can take, or how long you take to switch" | Must | review |
| FR-23 | The verdict shall give its reason, and show every answer used with its source address, basis and date | Must | manual |
| FR-24 | If a supplier's answer doesn't add up, the site shall name the company that disagrees and give its answer as it gave it, such as "down for 4 h 10 min". It shall not say "stops" for a company that gave a time. If both suppliers need the same company, the site shall say so | Must | manual |
| FR-25 | If the assistant's words conflict with the verdict, the user shall be able to see that the verdict is the result that counts | Must | manual |
| FR-26 | Every result shall say that it is based on suppliers' statements and is not a test | Must | review |
| FR-27 | Every "holds" and "not needed" shall name the companies it is based on, and say that the list came from the supplier | Must | auto |
| FR-28 | The site shall show no verdict until every approved company has answered or run out of time | Must | auto |
| FR-29 | When the verdict is "not known" only because some needed companies gave no usable answer, the site shall say what the result would be if they stay up, and name them: "Not known. Holds if Cloud Y stays up" | Must | auto |

### 7.4 Change it and compare

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-30 | The user shall be able to change the failure or the accepted downtime and run the drill again without re-entering the rest | Must | auto |
| FR-31 | The user shall be able to try a what-if: change the companies the sample backup needs, such as its telecom. The site shall ask the new company and the verdict shall follow. The page shall call it "what to ask this supplier for", because only the supplier can make the change | Should | auto |
| FR-32 | A changed setup shall be marked as the user's own "what if", never as the supplier's answer, and its verdict shall read "would hold", "would fail too" or "would not be needed". "Not known" and "don't count on this backup" stay, marked as a what-if. Every "would hold" shall say that it assumes the supplier fails only because of the companies it lists | Should | manual |
| FR-33 | The user shall be able to run the same drill with another backup and see both verdicts side by side. Answers already given to the same question shall be kept, so only new companies are asked | Must | auto |
| FR-34 | The user shall be able to copy or print a short report: verdict, reasons, who answered, who refused, what to ask next | Should | manual |
| FR-35 | The user shall be able to change the companies the main supplier needs in the same way | Could | auto |

### 7.5 Use without a model key

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-40 | A visitor without a key shall be able to run a drill, change it, run it again and get a verdict | Must | auto |
| FR-41 | The site shall say which steps ran without a model. Anything recorded shall be labelled as recorded | Must | review |
| FR-42 | A visitor shall be able to choose a model provider, model and key, and delete a saved key. Signing in to a provider shall bring them back to the same finished drill, note and readings | Must | auto |
| FR-43 | If a key is missing, refused or out of credit, the site shall say what happened, how to fix it, and that drills still work without one | Must | auto |

### 7.6 Let other suppliers join

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-50 | The answer format shall be published as a versioned, machine-readable schema with a written guide and an example of each answer in FR-14 | Must | auto |
| FR-51 | The kit shall let a builder add drill answers to a site by editing supplier facts only, with no change to the kit's code | Must | manual |
| FR-52 | The user shall be able to paste the address of a supplier built from our kit and use it in a drill, after giving consent | Must | auto |
| FR-53 | If a pasted site doesn't support the format, the site shall say "this site doesn't answer drills yet" and treat the answer as "not known". It shall tell this apart from a site that didn't reply | Must | auto |
| FR-54 | A checker shall tell a builder which answers are invalid, why, and how to fix them. It shares the page's own checking code | Must | auto |
| FR-55 | A supplier shall be able to run the built-in failures against its own site and see its own gaps, without a customer | Could | manual |
| FR-56 | The site shall offer other agentic sites two read-only actions: list the failures it supports, and explain the answer format. This is the second Should to build | Should | auto |
| FR-57 | The sites shall be listed where agents can find them: the challenge's site list, then the NANDA Index if its process allows | Could | review |
| FR-58 | For any company without a usable answer, the user shall be able to enter their own reading: works, stops or back after a time, the companies it needs, where they read it, and the date. They shall also be able to name a failed company of their own. A real answer from the company always wins. The result shall be marked "on your own reading", shall read "would hold" and never plain "holds", and shall stay in the browser | Must | auto |
| FR-59 | Pasting shall also be tested with a supplier that wrote its own code for the format. The checker shall fail a review date that moves when the clock moves | Should | auto |

### 7.7 Challenge the verdict

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-60 | After a verdict, the user shall be able to start the challenger with one action. It shall pick the biggest gap the verdict doesn't cover, using the result and what the user has said about how they use the supplier, and show its question. It shall not ask about something a field of the format already answers | Must | manual |
| FR-61 | The challenger shall put its question to that supplier's own agent, on the supplier's own site, after approval. If the reply depends on a company the supplier needs, it shall write a second question from that reply and put it to that company's own agent, after a second approval. It shall then say what the two replies mean together for this user | Must | auto |
| FR-62 | Each reply shall appear beside the verdict, name who said it, and be marked "said in chat, not counted". While any reply is open, the page's own code shall add it to the headline, such as "Backup holds. 1 open doubt", with the question under it and in what to ask next. The user, and nobody else, can mark a doubt "settled" or "rules it out for us". The second changes the headline to "It stays up, but you ruled it out", with the doubt as the reason. The verdict itself doesn't change | Must | manual |
| FR-63 | Nothing said in chat shall change a verdict. A drill or change the assistant proposes shall apply only after the user's click | Must | auto |
| FR-64 | The challenger shall work with any company in the current drill that answered for itself, pasted ones included, and shall never contact one from an earlier drill. If ordinary chat reaches it outside a challenge, it shall contact nobody and point to the button | Must | auto |
| FR-65 | When no live challenge can run, because the free allowance is used up and there is no key, the site shall say when the allowance returns and how to use a key, and still list what to ask next | Must | auto |
| FR-66 | The visitor shall always be able to play a recording of a real challenge from the live sites, with every agent's words, from any verdict. It opens in its own panel, which first names the drill and verdict it belongs to. It shall be labelled "Recorded, not live", with the date and the model. The build shall fail if either company's facts have changed since it was recorded | Must | auto |
| FR-67 | A visitor with no key and no account shall be able to run a live challenge, on a model the site provides through a small proxy. It shall cost the visitor and us nothing, and have a daily limit for the site and for each visitor. A challenge shall start only if enough is left to finish it. When the limit is reached, the site shall say so and offer the recording, and shall never show that message as a company's reply | Must | manual |

## 8. Verdict rules

These are product rules. The code must follow them. The reasons are in [section 15 of the architecture](architecture.md#15-decisions-and-reasons).

**Terms**
- **Usable answer:** follows the format, answers this drill's question, covers the user's plan if they gave one (FR-08), is in date, and is not "doesn't know" or "won't say". A company that is itself the failed one can't usably claim to be up.
- **In time:** within the downtime the user can accept, counted from the start of the failure.
- **Confirmed:** each group in the supplier's `needs` is met in time, in the worst case. Whichever company in the group was in use, the supplier waits for it or switches to another, whichever is quicker. A company that gave no usable answer counts as down.
- **Contradicted:** its usable answer says it will be up in time, but in at least one group it needs, every company says it won't be. The failed company counts as saying so for as long as the failure lasts. Silence, a slow switch or a name that only looks alike is not a contradiction.
- **Restart time:** how much longer a supplier takes to recover than the companies it needs. It is known only when something on its list goes down and the supplier and every company on that list gave a time.

| A supplier is... | When |
|---|---|
| **Fine** | Its usable answer says it keeps working or recovers in time, and everything it needs is confirmed |
| **Down** | Its usable answer says it stops, or recovers too late. In a what-if, BR-9 decides |
| **Unclear** | Anything else, including an answer that doesn't add up |

Use the first row that matches.

| Order | Situation | Verdict |
|---|---|---|
| 1 | The main supplier is fine | **Backup not needed** for this failure |
| 2 | The backup is fine | **Backup holds** for this failure |
| 3 | The backup is down, and so is the main supplier | **Backup fails too** |
| 4 | The backup is down, and the main supplier is unclear | **Don't count on this backup** |
| 5 | The backup is contradicted, and its list wasn't changed by the user | **Don't count on this backup** |
| 6 | Anything else | **Not known** |

In row 2 the main supplier may be unclear. The page then adds: "We couldn't confirm whether the main supplier fails. Either way, the backup says it works, and so do the companies it needs." In row 5 the headline names who disagrees: "Don't count on this backup. Telecom T, which it needs, says it will be down for 4 h 10 min."

- **BR-1.** A wrong "holds" is the worst mistake the product can make. When in doubt, the verdict is "not known".
- **BR-2.** If a needed company's name is like the failed company's but its web host differs, its answer can't confirm anything.
- **BR-3.** "Not known" shall always say what is missing and who to ask.
- **BR-4.** Row 1 shall still warn the user if the backup is down or unclear.
- **BR-5.** If the needed companies' answers mean a supplier can't be up in time, or can't be up as early as it says, that supplier's answer doesn't add up, and the supplier is unclear.
- **BR-6.** If a needed company lists its own needs, they are checked against the usable answers already received. If those contradict it, or show it can't be back as early as it says, it confirms nothing. A company with no usable answer isn't held against it, whether nobody asked it, it stayed silent or it has no site. The verdict then says "Telecom T also needs Cloud X, which we couldn't confirm".
- **BR-14.** As long as the companies tell the truth, asking less never earns a "holds" or a "not needed". A company the user chose not to ask counts as down wherever it is listed. Unticking one can still hide bad news: "don't count on this backup" becomes "not known" when the company that disagrees isn't asked. So the page names every company the user chose not to ask, beside the verdict.
- **BR-7.** Companies that only vouch for each other confirm nothing. So the two suppliers never get the allowance for silence in BR-6, even when another company needs them. Otherwise a backup could confirm its telecom, and the telecom could then confirm the backup. A supplier that lists itself, or that says it is up but lists no needed company, is unclear.
- **BR-8.** The failed company counts as down until the failure ends.
- **BR-9.** (Applies only if FR-31 is built.) A what-if uses the changed list of needed companies. The supplier's own answer must still be usable, and its own downtime still counts unless its original list explains it. If something on the changed list won't be up in time, the supplier is down. Its restart time is added. If that isn't known and something on the changed list goes down, the supplier is unclear. So is one that says "stops" with no time while everything on its original list comes back, one that needs the other supplier after that supplier's list was changed, and one whose changed list is empty. The [architecture](architecture.md) gives the exact order in section 4.4.
- **BR-10.** If the failure, its length or the accepted downtime is missing or invalid, the drill shall not start.
- **BR-11.** "Don't count on this backup" means someone said something that rules it out. It is never used for silence alone. It is advice based on statements, not proof that the backup would fail.
- **BR-12.** (Applies only if FR-08 is built.) If the user gave their plan and the answer covers a different one, the answer isn't usable for them. The page says which plan it covers.
- **BR-15.** The condition in FR-29 is worked out by the same rules, run again as if every needed company without a usable answer said it works. If that gives "holds" or "not needed", the page names the companies the result depends on, and leaves out any that make no difference. The verdict stays "not known". There is no condition when a company has said something that rules the backup out, or for a company whose name is like the failed one's.
- **BR-16.** If a supplier doesn't say whether it runs on its own servers, every "holds" or "not needed" that rests on it carries a warning. The warning doesn't change the verdict.
- **BR-13.** A user's own reading follows the same rules as a supplier's answer. If a verdict rests on one, the page says so in the headline.

**Known limits.** "Holds" is about staying up. It doesn't check how much load the backup can take, or how long the firm needs to move over. The page says so under every "holds" (FR-22), and the challenge is there to ask. A supplier that leaves out a company it needs, or is wrong about how fast it recovers, can still get "holds". No rule can always detect that, which is why FR-27 exists. A what-if can also be wrong if a supplier has its own reason to fail that its list doesn't show.

**Why five verdicts.** The first plan had three. "Backup not needed" was added because the plan would have said "backup holds" when the main supplier never failed. "Don't count on this backup" was added because "not known" hid the most useful result: the company behind the backup had already said it would stop.

## 9. Quality requirements

### Correctness and reliability

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-01 | A published set of at least 50 made-up cases with known answers shall cover every row and rule in section 8 and every area listed in [section 16 of the architecture](architecture.md#16-cases-the-tests-must-include). All shall pass, with no false "holds". At least 100,000 random drills shall also be compared with a simulation that knows the real outcome. The known limits shall be in the set, marked as such | Must | auto |
| QR-02 | In 20 challenges in a row with the default model, at least 19 shall finish, and none shall show a wrong verdict. They shall use four set-up notes, five times each: load, weekend switching, sender names, and one that no company's facts cover. In the first three the right answer needs the second company, which makes 15 runs. The challenger shall ask about the right gap in at least 16 of the 20, and use the second company in at least 12 of the 15. An agent shall say it doesn't know when it doesn't | Must | manual |
| QR-03 | If the assistant fails to load, the page's own controls, sample drill and explanations shall still work | Must | auto |
| QR-04 | All sites shall stay up and free to use until 31 January 2027, with an uptime check at least every 15 minutes. Judging ends on 19 January, 06:30 IST, and winners are announced on or around the same day, 21:30 IST | Must | auto |
| QR-05 | Five challenges shall also be run on one small open model (about 4B) and one larger model that a free key can run. The results are published as they are, with no pass mark | Should | manual |

### Speed

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-10 | On a mid-range phone profile, the main page shall load its largest content within 2.5 seconds, respond to input within 200 ms and keep layout shift under 0.1 | Must | auto |
| QR-11 | When every company answers, the verdict shall appear within 5 seconds of the last approval, with or without a key | Must | auto |
| QR-12 | With the default model, half of challenges shall finish within 60 seconds. The page shall stop any challenge at 90 seconds, not counting consent time | Should | manual |
| QR-13 | During a drill, the page shall show who is being asked and what has come back | Must | manual |

### Design, responsiveness and accessibility

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-20 | Every task shall work at widths from 320 to 1440 px, by touch, mouse and keyboard, with no sideways scrolling of the page | Must | auto |
| QR-21 | Fallback shall meet WCAG 2.2 level AA: no serious automated findings, plus a manual keyboard and screen-reader pass of the main drill. The five company sites shall have no serious automated findings | Must | auto + manual |
| QR-22 | Verdicts shall never rely on colour alone, and shall be announced to screen readers | Must | manual |
| QR-23 | The verdict shall be the most prominent thing on the page once a drill ends, and visible without scrolling at 360 x 740 px | Must | manual |
| QR-24 | The page shall work in current Chrome, Edge and Firefox | Must | auto |
| QR-25 | Fallback and each supplier shall look like separate organisations, so that it is clear who is speaking | Must | review |
| QR-26 | Text shall be plain English, with no unexplained industry terms | Must | review |
| QR-27 | The page shall work in Playwright's WebKit build | Should | auto |
| QR-28 | The layout shall also use widths up to 1920 px well | Should | auto |

### Security and privacy

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-30 | A visitor's key shall go only to the model provider they chose, never to a supplier, a URL or a log | Must | auto |
| QR-31 | Everything a supplier sends shall be treated as untrusted: checked against the format, size-limited and shown as plain text | Must | auto |
| QR-32 | A hostile test supplier that sends instructions in its answer shall not change the verdict of another supplier's answer, trigger a contact the user didn't approve, or run code. The same shall hold for its agent network during a challenge | Must | auto |
| QR-33 | The site shall tell users that each company can see which site is asking. It shall not send the firm's name or its other supplier's name, or tell a needed company which supplier relies on it | Must | auto |
| QR-34 | The site shall need no account, collect no personal data and load no third-party scripts or trackers. The model proxy (FR-67) keeps one count for each visitor's scrambled address for a day, and the site says so | Must | auto |
| QR-35 | Each site shall send a restrictive Content-Security-Policy that still allows the model provider and supplier sites it needs | Must | auto |
| QR-36 | The kit's guide shall tell suppliers to publish what stops, for how long, and the few companies they can't run without. It shall tell them to leave out which company they normally use, locations, versions, contacts and other details an attacker could use, such as spare capacity and maintenance times | Must | review |

### Maintainability

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-40 | Code, format, kit and test cases shall be public under an open-source licence, with third-party licences kept | Must | review |
| QR-41 | Every push shall run the tests, the known-answer set and the file checks | Must | auto |
| QR-42 | A new developer shall be able to run all six sites locally from the README within 15 minutes | Should | manual |

## 10. Challenge requirements

| ID | Requirement | Priority | Check |
|---|---|---|---|
| CR-01 | Each of the six sites shall publish an agent manifest and network file that pass the challenge's checker, including one real model request on the final version. Fallback's manifest shall list the five company sites as peers, although its policy is open | Must | auto |
| CR-02 | Fallback's network shall have two agents with different jobs, the lead and the challenger, and use at least one of the page's own actions. A challenge shall involve the agents of up to three sites: ours, the supplier's and its telecom's | Must | auto |
| CR-03 | The live site shall behave as the video and description show | Must | manual |
| CR-04 | The video shall be under 2 minutes, public on YouTube, show the site in a browser and be explained by the entrant in their own voice. It shall have no third-party trademarks or unlicensed music | Must | review |
| CR-05 | The video shall follow the script in section 10.1, with the first verdict on screen within 30 seconds | Must | review |
| CR-06 | The submission shall include the site URL, English description, at least one screenshot, and links to the format, kit and checker as shared tools. The description shall take the four criteria one by one, and say what each partner site does, how we keep a hostile supplier out, which models we tested, and which are too small | Must | review |
| CR-07 | The submission shall say that all companies are made up, and keep to the limits in "What we can't claim" | Must | review |
| CR-08 | If Otari is used, the submission shall include the account email and a short note on a problem met and how to improve it | Must | review |
| CR-09 | The entry shall be submitted by 11 January 2027, 12:00 IST, which leaves over 9 hours before the 21:30 IST deadline | Must | review |

### 10.1 The two-minute video

| Time | On screen | Point made |
|---|---|---|
| 0:00 | A bank has two text-message suppliers. One runs on Cloud X, the other on its own servers. One line on screen shows what the bank doesn't see: Cloud X, then Telecom T, then its backup. "Will your backup fail too?" | The problem, in one sentence and one picture |
| 0:12 | The ready-made drill: Cloud X is down for 4 hours. Two suppliers approved. The backup answers "we keep working". The page asks the telecom behind it, on the telecom's own site: "down for 4 h 10 min" | Each company speaks from its own site |
| 0:28 | **Don't count on this backup. Telecom T, which it needs, says it will be down for 4 h 10 min** | The result nobody would have got by asking the backup alone |
| 0:40 | "Try another backup." The second backup uses a different telecom. Both verdicts side by side: **Backup holds** | What the bank can do about it, today |
| 0:48 | **Challenge.** The narrator says: "Code got us this far. The next question can't be written in advance, because it depends on you." The user types "we send about 60,000 codes an hour". The second backup's agent: "10,000 now, and more within the hour *if our telecom has room*". The telecom's agent: "20,000 at once". One sum on screen: 10,000 + 20,000 against 60,000. **Backup holds. 1 open doubt.** The user presses "This rules it out for us" | What agents add: the first reply says yes, and the company behind it turns that into no |
| 1:20 | A different note: "our busiest time is Saturday night". The backup can switch traffic on at any hour, if its telecom's desk is open. The telecom's agent says the desk is closed until Monday | A new note leads to new questions, on both sites |
| 1:36 | A supplier that hasn't joined. The firm fills in what it knows, and the page answers: "On your own reading, don't count on this backup" | One firm can use it alone, today |
| 1:46 | The second backup was built from the kit, by editing one file of facts. "All companies are made up. This is what suppliers say, not a test." Links to the format, kit and checker | Others can join. Honest limits |
| 1:55 | End. Waiting is cut, with a "sped up" label where it is | |

A judge who opens the site sees the same first four steps without a key: 3 clicks to the first verdict, 3 more to compare the second backup, counting every approval. They can then run a live challenge with no key (FR-67). The recorded one (FR-66) is one click from either verdict.

### 10.2 What the organisers have said

From their published Q&As of [24 November](https://cognizant-agenticweb.devpost.com/updates/47965-office-hour-nov-24-9am-pt-q-a-summary) and [17 December](https://cognizant-agenticweb.devpost.com/updates/48335-office-hour-dec-17-summary-faq) 2026. Where these differ from the rules, the rules apply.

| They said | What we do |
|---|---|
| "Show a problem agents solve that the plain site can't" | The challenge starts at 0:48 of the video, with that sentence in plain words |
| Judges read the submission form first, then watch the video, then try the site | CR-06 sets what the description must cover |
| Unique entries earn extra points, and entries are grouped by use case | Section 3.1 says what is different, in one sentence we can reuse |
| Your own partner sites and synthetic data are fine, if labelled | Six sites of ours, labelled as made up (CR-07) |
| List partner sites in the manifest, and say what each one does | CR-01, CR-06 |
| Security and resistance to injected instructions "matter a lot" | QR-30 to QR-36, and a paragraph in the description |
| Sending a visitor's key to your own server disqualifies an entry | QR-30. Our proxy never receives one, and a test checks it |
| Judges bring their own key, from Otari or another provider | They don't need one here (FR-67), but FR-42 accepts any provider with an OpenAI-compatible address |
| Test on small and large models, and say if a small one isn't enough | QR-05, CR-06 |
| In November: a site "shouldn't supply tokens at all". In December: "You can offer a default model for a smoother experience, but bots may use it too" | We follow the newer answer. FR-67 has daily limits against bots, and the recording and visitors' own keys behind it |

**How the requirements serve the judging criteria** (equal weight; ties are broken in this order)

| Criterion | Carried mainly by |
|---|---|
| Technological Implementation | FR-10 to FR-17, FR-52, FR-60 to FR-66, QR-01, QR-32, CR-01, CR-02 |
| Design | FR-01, FR-30, FR-40, QR-20 to QR-26 |
| Potential Impact | Section 3, FR-50 to FR-55, FR-58, CR-06 |
| Quality of the Idea | FR-14 (refusal is an answer), FR-17 and FR-24 (a backup's own supplier can contradict it), FR-22, section 8 |

Consent cards, working without a key, asking several sites and "code decides, the model explains" already appear in several listed sites. We need them, but they won't set us apart. Section 3.1 says what does.

## 11. How we prove it without users

| Question | Proof | Limit to state openly |
|---|---|---|
| Is the problem real? | Section 3 | Shows a duty and a pattern, not demand |
| Is the verdict right? | Known-answer set (QR-01), published with the code | The cases are ours. A supplier can still leave a company out |
| Is the demo rigged? | The judge changes the failure or the backup (FR-30, FR-33), or pastes another site (FR-52). Each backup fails in at least one of the three failures | Sample suppliers are made up |
| Can others join? | The second backup, added in a clean folder using only the kit's README, timed and recorded in the repo | Done by us, not by an outsider |
| Is it useful before any supplier joins? | The table in section 3.2, whose code goes into the repo with the simulator. Also three real suppliers' public lists of the companies they use, entered through FR-58. We record in the repo what the form could and couldn't hold, and leave company names out of the site and the video | The table comes from invented worlds, so it shows the pattern, not real rates. We already read two such lists (Twilio and Sinch). Both name the same cloud and neither says what would stop, so on their own they give "not known" and one question to ask each |
| Do the agents do more than print a planted fact? | The answer needs two facts from two sites, and the second question depends on the first reply. That holds for three different topics, and a fourth has no answer on file (QR-02). A visitor can type their own | We still wrote every company's facts |
| Does it cope with sites we don't control? | Paste a site from the challenge's public list and get the FR-53 message | Shows safe handling, not adoption |

If someone from the challenge community adds a supplier, that is a bonus. The plan doesn't depend on it.

## 12. Design decisions

Settled on 23 December 2026. Section 15 of the [architecture](architecture.md) gives the reasons and the options we turned down.

| ID | Question | Decision in short | Reasons |
|---|---|---|---|
| D-1 | What fields does an answer need? | One of five answers, what it covers, its basis and date, and the companies the service needs | [D-1](architecture.md#d-1-what-an-answer-contains) |
| D-2 | Where is the verdict worked out? | In one plain function in the page. The page runs every drill, with or without a key | [D-2](architecture.md#d-2-where-the-verdict-is-worked-out) |
| D-3 | How do we know two names mean the same company? | By web host. Names are only labels | [D-3](architecture.md#d-3-when-two-names-mean-one-company) |
| D-4 | When is an answer too old? | 365 days after its review date, for everyone | [D-4](architecture.md#d-4-when-an-answer-is-too-old) |
| D-5 | What do agents do that plain code can't? | They follow a doubt from the supplier to the company behind it, about things the format has no field for | [D-5](architecture.md#d-5-what-agents-do-that-plain-code-cant) |
| D-6 | Who asks the companies behind a supplier? | Fallback asks every company that a supplier which says it's fine needs | [D-6](architecture.md#d-6-who-asks-the-companies-behind-a-supplier) |

## 13. Order of work

The [implementation plan](implementation-plan.md) has the tasks and tests of each phase.

| By | Gate | If it fails |
|---|---|---|
| 27 Dec | **Feasibility.** Rough build on real, separate hosts: the page gets exact answers from two suppliers and a telecom, and the challenger gets replies from a supplier's agent and then its telecom's agent. Five runs with the default model, through our proxy on the free plan, from a bare page | If the bridge fails, read each supplier's facts from a public file. If the second question fails, ask one (cut 1). If the first fails too, rethink what the agents do |
| 2 Jan | **Core.** The Musts in sections 7.1 to 7.5, section 7.7, QR-01 and QR-02 pass | Cut 2 below |
| 5 Jan | **Open.** The Musts in section 7.6 pass | Cut 3 below |
| 8 Jan | **Quality.** Section 9 and CR-01 pass on the live sites | Take out any unfinished Should, then fix. No new features after this date |
| 10 Jan | **Submission** saved as a draft, with the video uploaded | Use 11 January morning |

**What we cut, in this order.** A cut turns a Must into a Should, with the date and reason written here. All the Shoulds go before the first cut. Already cut on 23 December:
- Starting a drill from plain words (FR-04, FR-05, FR-07) is now the first Should. **Built on 26 December,** and so is the second, the actions for other sites (FR-56).
- What-ifs (FR-31, FR-32) are a Should. Comparing two backups replaces them in the demo, and needs less code.
- Widths above 1440 px (QR-28) are a Should.
- The recording is exported by hand from a real run, with no script to make it.
- Comparing the user's plan with the answer's (FR-08) is a Should.
- Pasting is a Must only for sites built from our kit. Testing it with anyone else's code (FR-59) is a Should.

Two pieces moved the other way:
- A small checker (FR-54) is now a Must, because the submission and the video name it as a shared tool.
- The model the site provides (FR-67) is now a Must, because it is the only way to test and judge the challenge without anyone paying. We guess it adds half a day.

| Cut | What goes | What the visitor still has | Days saved (our guess) |
|---|---|---|---|
| 1 | The challenger's second question (part of FR-61) | One question to one supplier's agent | 1 |
| 2 | Challenging any company other than the backup (part of FR-64) | A challenge to the backup and its telecom | 0.5 |
| 3 | The checker (FR-54), also taken out of CR-06 and the video | The format, its schema and the kit | 0.5 |

**Never cut:** the ready-made drill, the second backup, the verdict rules and their tests, the challenge and its recording, the user's own reading with its list of needed companies (without that list, no reading of a supplier could lead to "holds"), the security rules, and section 10. If the 27 December gate fails and its fallback fails too, we stop and choose again. We don't carry on.

**Time.** The plan has 16 building days (24 December to 8 January), then two days for the video and submission. It assumes a full day's work each day. With less than that, cuts 2 and 3 are made on 27 December, without waiting for their gates, and no Should is started. Even with full days, no Should starts until the 2 January gate has passed and the Musts due on 5 January are done. All three cuts together save about 2 days, so they absorb a small slip, not a large one. The real slack is that every Should can go. Of the Musts, 13 are wording or submission rules that someone checks by reading, and the key panel (FR-42) comes with the challenge's runtime.

**Main risks**

| Risk | Response |
|---|---|
| 19 days is tight for the number of Musts | The cut order above. Cut features before quality |
| Judges ask why this needs agents | The challenger (section 7.7) must find something real in the demo and the video |
| Judges mark down drills that use cross-site actions, which the spec calls an extension | The challenger uses the spec's basic way of linking sites (C-13), across three sites |
| Real suppliers may never answer | Say so, with the numbers in section 3.2. One firm can still use its own readings (FR-58), and the public answer asks for little |
| The free model allowance is drained by bots or a busy day | Daily limits, no paid plan behind it so no bill, then the visitor's own key or the recording (FR-67) |
| The free model is retired or moved to a paid plan before judging ends | A second free model that the proxy switches to by itself, and a check of the provider's notices on 2, 8 and 15 January |
| A reader takes "holds" as a guarantee | FR-22, FR-26, BR-1 |

## 14. Definition of done

- Every Must has passed its check, with the result recorded in the repo. A Must that was cut is listed in section 13 with its date and reason.
- The checker gives PASS on all six live sites.
- The known-answer set passes on the version that is live.
- Every claim in the video and description matches something the live site does.
