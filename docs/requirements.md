# Fallback: product requirements

Version 1.2, 2026-12-23. Status: draft for approval. Version 1.1 added the six design decisions. Version 1.2 tightens the verdict rules and the challenge after a review of the [architecture](architecture.md).

This document says what Fallback must do and how we will prove it. The design choices behind it are listed in section 12, the [specification](specification.md) says what it is built with, and the [architecture](architecture.md) shows how the parts work together. The [problem statement](problem-statement.md) has the wording for the submission.

**How to read it.** Each requirement has a permanent ID, a priority and a check.
- **Must:** we don't submit without it. **Should:** built once every Must passes. **Could:** only if time is left.
- Checks: **auto** (a script or test), **manual** (a written walkthrough), **review** (someone reads it).
- **Needed company:** an outside company that a supplier's service can't run without, such as its telecom company.
- The structure follows ISO/IEC/IEEE 29148 (requirements) and ISO/IEC 25010 (quality areas), scaled down to a 19-day project.

## 1. Product in brief

**Problem.** Companies pay for a backup supplier in case the main one fails, but they don't know which failures would take down both at once.

**Product.** Fallback is a website where a firm picks a failure and asks its main supplier and its backup the same question: "If this fails, do you still work?" Each supplier answers from its own website. Fallback then asks the companies those suppliers need the same question. It compares the answers and says whether the backup holds, and why.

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
| 29% of the 3,383 major incidents reported by EU financial firms in 2025 came from a failure at an outside party | [EU supervisors' report](https://eba.europa.eu/sites/default/files/2026-06/29b60c21-4ff3-4e1e-9308-7c8225d5cc01/ESAs%202025%20report%20on%20major%20ICT-related%20incidents.pdf) | Outside failures are common. It does not count shared backups |
| 38 of the largest UK banks and market operators rehearsed a global cloud outage on 8 October 2026 | [Bank of England](https://www.bankofengland.co.uk/news/2026/october/cmorg-holds-sector-wide-cloud-outage-simulation-exercise) | Rehearsing a named failure is accepted practice |
| "Third parties have historically been reluctant to divulge details of their resilience capabilities" | [SIFMA, 2026 update](https://www.sifma.org/wp-content/uploads/2025/04/Third-Party-Resilience_Increasing-Transparency-2026-Update.pdf) | Refusal must be a normal answer |
| Suppliers face "multiple requests in varying formats". Without detail, firms "may be forced to adopt a precautionary approach" | [CMORG guide, 2024 (PDF)](https://cmorg.org.uk/sites/default/files/2024-09/CMORG%20Collaborative%20Scenario%20Testing%20of%20Third%20Parties%20-%20Effective%20Practices%20-%20TLP%20CLEAR%20-%20September%202024_1.pdf) | One format, and "not known" never counts as safe |
| A company with several providers in place was still hit by a dependency on Amazon: "Regrettably, we hadn't noticed it either" | [incident.io, October 2025](https://incident.io/blog/service-disruption-october-20th-2025) | Hidden dependencies catch capable teams |

**What we can't claim**
- That any bank or supplier has asked for this, or would use it.
- That nobody simulates supplier outages. [Fusion](https://www.fusionrm.com/platform/scenario-testing/) does, on the client's own data.
- That we know of a named case where a main and a backup supplier failed together.
- That we discovered the problem. [Risk Ledger](https://riskledger.com/resources/are-our-backup-suppliers-actually-independent) has written about it.
- That checking a claim with a third party, or an agent that can only add doubt, is a new idea. Others already do both.

## 4. Goals and measures

| Goal | Measure | Target |
|---|---|---|
| The verdict can be trusted (**main measure**) | Correct verdicts on the known-answer set (QR-01) | 100%, with no false "holds" |
| A newcomer understands it fast | Steps from opening the site to the first verdict, without a key | 3 or fewer, not counting consent cards |
| Others can join without us | Time to add a new supplier in a clean folder, using only the kit's README | 30 minutes or less |
| It meets the challenge's Stage 1 rules | `check_site.mjs` result on every site we publish | PASS on all |

The targets are ours. None is an industry benchmark.

## 5. Scope

**In:** one main supplier, one backup, one failure at a time; made-up companies; five websites (Fallback, main supplier, backup supplier, and two telecom companies the backup can use); an open answer format; a kit for suppliers; a checker.

**Out:** accounts and logins, private answers for known customers, monitoring, trust scores, signed receipts, asking more than one step behind a supplier, real companies' data, and any agent that speaks for a real company.

## 6. Limits we must design within

Checked in the challenge repo on 23 December 2026: the spec, the linking guide, the conformance guide and the runtime's code.

| ID | Limit | Effect on Fallback |
|---|---|---|
| C-01 | One visitor message allows 4 partner calls, 1 per partner network, shared by the whole chain | Only the challenger makes partner calls, and it makes one. The page runs drills, so they don't count |
| C-02 | A message has 90 seconds. Time spent on the runtime's own consent cards is not counted | Starting a drill must return at once, because time on our own approval card would count. The challenger runs in its own message |
| C-03 | The runtime sets no timeout on fetching a partner's files | The page sets its own 20-second limit in drills. The challenger only calls a supplier that has just answered |
| C-04 | The consent card shows only the first 140 characters of a request | The whole question must fit |
| C-05 | Sites on the same origin get no consent card. Two projects under one `name.github.io` share an origin | Each of the five sites needs its own host name |
| C-06 | An address that isn't in `allowed_peers` is refused, unless `peer_policy` is open or the site published the link itself | "Paste any supplier" needs an open policy, so consent and safe handling matter more |
| C-07 | A supplier's text answer passes through a model | The page reads drill answers directly from each supplier's bridge. Chat replies never count towards a verdict |
| C-08 | A supplier's shared reads check the site the visitor is on, not the site that asked | Open joining needs reads shared with everyone (`"*"`), so shared answers must be safe to publish |
| C-09 | Agent instructions are public files | No private rules or secrets in them |
| C-10 | The checker calls our actions with made-up values, and never contacts partner sites | Actions must reject bad input cleanly. Cross-site drills need our own tests |
| C-11 | The rules apply the spec as it stood on 11 November 2026 | The one edit since then only fixed links and typos, so the current text is safe to follow |
| C-12 | The runtime keeps a linked supplier's address in memory and in the browser's storage, and reuses it | The page must reset both before every challenge |
| C-13 | The spec calls cross-site actions an extension. Its minimum way to link sites is loading a partner's network after approval | The challenger must use that minimum way, on the live sites |
| C-14 | Once loaded, a partner's network can fetch any address with no consent card, and runs on the visitor's key | The page must limit what it can reach and how many model calls it makes |

## 7. Functional requirements

### 7.1 Set up a drill

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-01 | On first visit, the site shall offer a ready-made drill that starts with one action | Must | manual |
| FR-02 | The user shall be able to choose the main supplier, the backup, the failure, how long it lasts, and the longest downtime they can accept | Must | auto |
| FR-03 | The site shall offer at least three failures. At least one takes down both sample suppliers and at least one does not | Must | auto |
| FR-04 | The user shall be able to describe a failure in their own words. The site shall show how it understood the failure before it asks any supplier | Must | manual |
| FR-05 | If a described failure doesn't match one the format supports, the site shall say so and offer the nearest ones. It shall not guess | Must | auto |
| FR-06 | Everything the assistant can do to a drill, the user shall also be able to do with the page's own controls. Both shall show the same state, and the assistant shall be able to read the finished result | Must | auto |

### 7.2 Ask the suppliers and the companies they need

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-10 | The site shall ask every company in a drill the same question, with the same failure and duration | Must | auto |
| FR-11 | Each company shall answer from its own origin, using its own published files | Must | auto |
| FR-12 | Before it contacts a company, the site shall show the company's name if known and its host, show the full question and wait for approval. One card may list several companies if the user can untick each one | Must | auto |
| FR-13 | If the user declines a company, the site shall not contact it, shall record "not asked", and shall finish the drill with what it has | Must | auto |
| FR-14 | A supplier shall be able to answer: keeps working, stops, stops then recovers after a stated time, doesn't know, or won't say | Must | auto |
| FR-15 | Each answer shall say which service and plan it covers, what it is based on (a statement or a dated test), when it was last reviewed, and, for a supplier, which companies the service needs | Must | auto |
| FR-16 | If a company doesn't answer within 20 seconds of approval, the site shall mark it "no answer" and continue | Must | auto |
| FR-17 | When a supplier says it will be up in time, the site shall ask every company it needs, once per drill, one step deep and six at most. In a what-if, it shall also ask any company the verdict then depends on. Any it doesn't ask shall count as not confirmed | Must | auto |

### 7.3 Give the verdict

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-20 | The site shall give exactly one verdict per drill, following the rules in section 8 | Must | auto |
| FR-21 | The same answers shall always give the same verdict, whichever model is used | Must | auto |
| FR-22 | The verdict shall name the failure it applies to. It shall never call a backup "safe" in general | Must | review |
| FR-23 | The verdict shall give its reason, and show every answer used with its source address, basis and date | Must | manual |
| FR-24 | If a supplier's answer doesn't add up, the site shall name the company that disagrees. If both suppliers need the same company, the site shall say so | Must | manual |
| FR-25 | If the assistant's words conflict with the verdict, the user shall be able to see that the verdict is the result that counts | Must | manual |
| FR-26 | Every result shall say that it is based on suppliers' statements and is not a test | Must | review |
| FR-27 | Every "holds" and "not needed" shall name the companies it is based on, and say that the list came from the supplier | Must | auto |
| FR-28 | The site shall show no verdict until every approved company has answered or run out of time | Must | auto |

### 7.4 Change it and run it again

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-30 | The user shall be able to change the failure or the accepted downtime and run the drill again without re-entering the rest | Must | auto |
| FR-31 | The user shall be able to change the companies a sample supplier needs, such as its telecom company. The site shall ask the new company and the verdict shall follow | Must | auto |
| FR-32 | A changed setup shall be marked as the user's own "what if", never as the supplier's answer, and its verdict shall read "would hold", "would fail" or "would not be needed". "Not known" stays, marked as a what-if. Every "would hold" shall say that it assumes the supplier fails only because of the companies it lists | Must | manual |
| FR-33 | The user shall be able to swap the backup for another supplier and compare the two verdicts | Should | manual |
| FR-34 | The user shall be able to copy or print a short report: verdict, reasons, who answered, who refused, what to ask next | Should | manual |

### 7.5 Use without a model key

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-40 | A visitor without a key shall be able to run a drill, change it, run it again and get a verdict | Must | auto |
| FR-41 | The site shall say which steps ran without a model. Anything recorded shall be labelled as recorded | Must | review |
| FR-42 | A visitor shall be able to choose a model provider, model and key, and delete a saved key | Must | manual |
| FR-43 | If a key is missing, refused or out of credit, the site shall say what happened, how to fix it, and that drills still work without one | Must | auto |

### 7.6 Let other suppliers join

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-50 | The answer format shall be published as a versioned, machine-readable schema with a written guide and an example of each answer in FR-14 | Must | auto |
| FR-51 | The kit shall let a builder add drill answers to a site by editing supplier facts only, with no change to the kit's code | Must | manual |
| FR-52 | The user shall be able to paste the address of any supplier and use it in a drill, after giving consent | Must | auto |
| FR-53 | If a pasted site doesn't support the format, the site shall say "this site doesn't answer drills yet" and treat the answer as "not known". It shall tell this apart from a site that didn't reply | Must | auto |
| FR-54 | The checker shall tell a builder which answers are invalid, why, and how to fix them. It shall fail a review date that moves when the clock moves | Should | auto |
| FR-55 | A supplier shall be able to run the built-in failures against its own site and see its own gaps, without a customer | Could | manual |
| FR-56 | The site shall answer other agentic sites that ask it to explain the format or list the failures it supports | Could | auto |
| FR-57 | The sites shall be listed where agents can find them: the challenge's site list, then the NANDA Index if its process allows | Could | review |

### 7.7 Challenge the verdict

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-60 | After a verdict, the user shall be able to start the challenger with one action. It shall pick the biggest gap the verdict doesn't cover, using the result and what the user has said about their setup, and show its question | Must | manual |
| FR-61 | The challenger shall put its question to that supplier's own agent, on the supplier's own site, after approval | Must | auto |
| FR-62 | The reply shall appear beside the verdict, name who said it, and be marked "said in chat, not counted". If it leaves a doubt, the site shall show it as unresolved and add it to what to ask next | Must | manual |
| FR-63 | Nothing said in chat shall change a verdict. A drill or change the assistant proposes shall apply only after the user's click | Must | auto |
| FR-64 | The challenger shall work with every supplier in the current drill, pasted ones included, and shall never contact one from an earlier drill | Must | auto |
| FR-65 | Without a key, the site shall say that the challenger needs one, and still list what to ask next | Must | auto |

## 8. Verdict rules

These are product rules. The code must follow them. The reasons are in [section 15 of the architecture](architecture.md#15-decisions-and-reasons).

**Terms**
- **Usable answer:** follows the format, answers this drill's question, is in date, and is not "doesn't know" or "won't say". A company that is itself the failed one can't usably claim to be up.
- **In time:** within the downtime the user can accept, counted from the start of the failure.
- **Confirmed:** each group in the supplier's `needs` is met in time, in the worst case. Whichever company in the group was in use, the supplier waits for it or switches to another, whichever is quicker. A company that gave no usable answer counts as down.
- **Restart time:** how much longer a supplier takes to recover than the companies it needs. It is known only when something on its list goes down and the supplier and every company on that list gave a time.

| A supplier is... | When |
|---|---|
| **Fine** | Its usable answer says it keeps working or recovers in time, and everything it needs is confirmed |
| **Down** | Its usable answer says it stops, or recovers too late. In a what-if, BR-9 decides |
| **Unclear** | Anything else, including an answer that doesn't add up |

Use the first row that matches.

| Order | Situation | Verdict |
|---|---|---|
| 1 | The main supplier is unclear | **Not known** |
| 2 | The main supplier is fine | **Backup not needed** for this failure |
| 3 | The backup is unclear | **Not known** |
| 4 | The backup is down | **Backup fails too** |
| 5 | The backup is fine | **Backup holds** for this failure |

- **BR-1.** A wrong "holds" is the worst mistake the product can make. When in doubt, the verdict is "not known".
- **BR-2.** If a needed company's name is like the failed company's but its web host differs, its answer can't confirm anything.
- **BR-3.** "Not known" shall always say what is missing and who to ask.
- **BR-4.** Row 2 shall still warn the user if the backup is down or unclear.
- **BR-5.** If the needed companies' answers mean a supplier can't be up in time, or can't be up as early as it says, that supplier's answer doesn't add up, and the supplier is unclear.
- **BR-6.** If a needed company lists its own needs, they are checked against the answers already received. If those answers contradict it, can't confirm it, or show it can't be back as early as it says, it confirms nothing. A company nobody asked isn't held against it.
- **BR-7.** Companies that only vouch for each other confirm nothing. A supplier that lists itself, or that says it is up but lists no needed company, is unclear.
- **BR-8.** The failed company counts as down until the failure ends.
- **BR-9.** A what-if uses the changed list of needed companies. The supplier's own answer must still be usable, and its own downtime still counts unless its original list explains it. If something on the changed list won't be up in time, the supplier is down. Its restart time is added. If that isn't known and something on the changed list goes down, the supplier is unclear. So is one that says "stops" with no time while everything on its original list comes back, one that needs the other supplier after that supplier's list was changed, and one whose changed list is empty. The [architecture](architecture.md) gives the exact order in section 4.4.
- **BR-10.** If the failure, its length or the accepted downtime is missing or invalid, the drill shall not start.

**Known limits.** A supplier that leaves out a company it needs, or is wrong about how fast it recovers, can still get "holds". No rule can always detect that, which is why FR-27 exists. A what-if can also be wrong if a supplier has its own reason to fail that its list doesn't show.

"Backup not needed" is new. The first plan had three verdicts, and would have said "backup holds" when the main supplier never failed.

## 9. Quality requirements

### Correctness and reliability

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-01 | A published set of at least 50 made-up cases with known answers shall cover every row and rule in section 8 and every area listed in [section 16 of the architecture](architecture.md#16-cases-the-tests-must-include). All shall pass, with no false "holds". At least 100,000 random drills shall also be compared with a simulation that knows the real outcome. The known limits shall be in the set, marked as such | Must | auto |
| QR-02 | In 20 runs in a row with the default model, each a drill started through the assistant and then challenged, at least 19 shall finish, and none shall show a wrong verdict | Must | auto |
| QR-03 | If the assistant fails to load, the page's own controls, sample drill and explanations shall still work | Must | auto |
| QR-04 | All sites shall stay up and free to use until 19 January 2027, 06:30 IST, with an uptime check at least every 15 minutes | Must | auto |

### Speed

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-10 | On a mid-range phone profile, the main page shall load its largest content within 2.5 seconds, respond to input within 200 ms and keep layout shift under 0.1 | Must | auto |
| QR-11 | When every company answers, the verdict shall appear within 5 seconds of the last approval, with or without a key | Must | auto |
| QR-12 | With the default model, half of challenges shall finish within 45 seconds and none shall pass the 90-second limit, not counting consent time | Must | auto |
| QR-13 | During a drill, the page shall show who is being asked and what has come back | Must | manual |

### Design, responsiveness and accessibility

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-20 | Every task shall work at widths from 320 to 1920 px, by touch, mouse and keyboard, with no sideways scrolling of the page | Must | auto |
| QR-21 | All five sites shall meet WCAG 2.2 level AA: no serious automated findings, plus a manual keyboard and screen-reader pass of the main drill | Must | auto + manual |
| QR-22 | Verdicts shall never rely on colour alone, and shall be announced to screen readers | Must | manual |
| QR-23 | The verdict shall be the most prominent thing on the page once a drill ends, and visible without scrolling at 360 x 740 px | Must | manual |
| QR-24 | The page shall work in current Chrome, Edge and Firefox, and in Playwright's WebKit build | Must | auto |
| QR-25 | Fallback and each supplier shall look like separate organisations, so that it is clear who is speaking | Must | review |
| QR-26 | Text shall be plain English, with no unexplained industry terms | Must | review |

### Security and privacy

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-30 | A visitor's key shall go only to the model provider they chose, never to a supplier, a URL or a log | Must | auto |
| QR-31 | Everything a supplier sends shall be treated as untrusted: checked against the format, size-limited and shown as plain text | Must | auto |
| QR-32 | A hostile test supplier that sends instructions in its answer shall not change the verdict of another supplier's answer, trigger a contact the user didn't approve, or run code. The same shall hold for its agent network during a challenge | Must | auto |
| QR-33 | The site shall tell users that each company can see which site is asking. It shall not send the firm's name or its other supplier's name, or tell a needed company which supplier relies on it | Must | auto |
| QR-34 | The site shall need no account, collect no personal data and load no third-party scripts or trackers | Must | auto |
| QR-35 | Each site shall send a restrictive Content-Security-Policy that still allows the model provider and supplier sites it needs | Must | auto |
| QR-36 | The kit's guide shall tell suppliers to publish what stops, for how long, and the few companies they can't run without. It shall tell them to leave out which company they normally use, locations, versions, contacts and other details an attacker could use | Must | review |

### Maintainability

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-40 | Code, format, kit and test cases shall be public under an open-source licence, with third-party licences kept | Must | review |
| QR-41 | Every push shall run the tests, the known-answer set and the file checks | Must | auto |
| QR-42 | A new developer shall be able to run all five sites locally from the README within 15 minutes | Should | manual |

## 10. Challenge requirements

| ID | Requirement | Priority | Check |
|---|---|---|---|
| CR-01 | Each of the five sites shall publish an agent manifest and network file that pass the challenge's checker, including one real model request on the final version | Must | auto |
| CR-02 | Fallback's network shall have two agents with different jobs, the lead and the challenger, and use at least one of the page's own actions | Must | auto |
| CR-03 | The live site shall behave as the video and description show | Must | manual |
| CR-04 | The video shall be under 2 minutes, public on YouTube, show the site in a browser and be explained by the entrant in their own voice. It shall have no third-party trademarks or unlicensed music | Must | review |
| CR-05 | The video shall show the verdict within 30 seconds, then a change, a second verdict, and the challenger asking a supplier's own agent | Must | review |
| CR-06 | The submission shall include the site URL, English description, at least one screenshot, and links to the format, kit and checker as shared tools | Must | review |
| CR-07 | The submission shall say that all companies are made up, and keep to the limits in "What we can't claim" | Must | review |
| CR-08 | If Otari is used, the submission shall include the account email and a short note on a problem met and how to improve it | Must | review |
| CR-09 | The entry shall be submitted by 11 January 2027, 12:00 IST, which leaves over 9 hours before the 21:30 IST deadline | Must | review |

**How the requirements serve the judging criteria** (equal weight; ties are broken in this order)

| Criterion | Carried mainly by |
|---|---|
| Technological Implementation | FR-10 to FR-17, FR-52, FR-60 to FR-64, QR-01, QR-32, CR-01, CR-02 |
| Design | FR-01, FR-30, FR-40, QR-20 to QR-26 |
| Potential Impact | Section 3, FR-50 to FR-55, CR-06 |
| Quality of the Idea | FR-14 (refusal is an answer), FR-17 and FR-24 (a backup's own supplier can contradict it), FR-22, section 8 |

Consent cards, working without a key, and "code decides, the model explains" already appear in several listed sites. We need them, but they won't set us apart. What does: each company answers for itself, and the backup's own supplier can contradict it.

## 11. How we prove it without users

| Question | Proof | Limit to state openly |
|---|---|---|
| Is the problem real? | Section 3 | Shows a duty and a pattern, not demand |
| Is the verdict right? | Known-answer set (QR-01), published with the code | The cases are ours. A supplier can still leave a company out |
| Is the demo rigged? | The judge changes the setup (FR-31) or pastes another site (FR-52) | Sample suppliers are made up |
| Can others join? | A new supplier added in a clean folder using only the README, timed and recorded in the repo | Done by us, not by an outsider |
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
| D-5 | What do agents do that plain code can't? | They put a worry into the format's terms, and ask suppliers about gaps the format can't hold | [D-5](architecture.md#d-5-what-agents-do-that-plain-code-cant) |
| D-6 | Who asks the companies behind a supplier? | Fallback asks every company that a supplier which says it's fine needs | [D-6](architecture.md#d-6-who-asks-the-companies-behind-a-supplier) |

## 13. Order of work

| By | Gate | If it fails |
|---|---|---|
| 26 Dec | **Feasibility.** Rough build on real, separate hosts: the page gets exact answers from two suppliers and a telecom company, and the challenger gets a reply from the backup's agent with a real model | If the bridge fails, read each supplier's facts from a public file. If the challenger fails, rethink what the agents do |
| 1 Jan | **Core.** Sections 7.1 to 7.5, section 7.7 and QR-01 pass | Cut FR-33 and FR-34. Keep three failures |
| 5 Jan | **Open.** Musts in 7.6 pass and a new supplier has joined | Keep the format and kit. Reduce the checker to format errors |
| 8 Jan | **Quality.** Section 9 and CR-01 pass on the live sites | Fix. No new features after this date |
| 10 Jan | **Submission** saved as a draft, with the video uploaded | Use 11 January morning |

**Main risks**

| Risk | Response |
|---|---|
| 19 days is tight for the number of Musts | The gates above. FR-55 to FR-57 are already down to Could. Cut features before quality |
| Judges ask why this needs agents | The challenger (section 7.7) must find something real in the demo and the video |
| Judges mark down drills that use cross-site actions, which the spec calls an extension | The challenger uses the spec's basic way of linking sites (C-13) |
| Real suppliers may never answer | Say so. A refusal is a useful result, and the kit gives suppliers control |
| A reader takes "holds" as a guarantee | FR-22, FR-26, BR-1 |

## 14. Definition of done

- Every Must has passed its check, with the result recorded in the repo.
- The checker gives PASS on all five live sites.
- The known-answer set passes on the version that is live.
- Every claim in the video and description matches something the live site does.
