# Fallback: product requirements

Version 2.0, 2026-12-27. Status: design approved, wording still a draft. Earlier versions answered five hostile reviews of the documents and the organisers' two published Q&As (section 10.2). Version 2.0 answers the first full review of the **working build**, on 26 December. That review found that:
- outsiders couldn't get the kit, the checker or the code
- the agents could drop part of what the user said, and still say that the need was met
- a backup could bring its own false telecom and earn a "holds"
- a firm whose suppliers haven't joined got back little more than it typed in
- nothing measured whether the agents do better than a simpler design

The new and changed requirements are listed in [section 15](#15-what-version-20-changed).

This document says what Fallback must do and how we will prove it. The design choices behind it are listed in section 12, the [specification](specification.md) says what it is built with, and the [architecture](architecture.md) shows how the parts work together. The [problem statement](problem-statement.md) has the wording for the submission.

**How to read it.** Each requirement has a permanent ID, a priority and a check.
- **Must:** we don't submit without it. **Should:** built once every Must passes. **Could:** only if time is left.
- Checks: **auto** (a script or test), **manual** (a written walkthrough), **review** (someone reads it).
- **Needed company:** an outside company that a supplier's service can't run without, such as its telecom company.
- The structure follows ISO/IEC/IEEE 29148 (requirements) and ISO/IEC 25010 (quality areas), scaled down to a 19-day project.

## 1. Product in brief

**Problem.** Companies pay for a backup supplier in case the main one fails, but they don't know which failures would take down both at once.

**Product.** Fallback is a website where a firm picks a failure and asks its main supplier and its backup the same question: "If this fails, do you still work?" Each supplier answers from its own website. Fallback then asks the companies those suppliers need the same question. It compares the answers and says whether the backup holds, and why. If a company has no drill answers yet, the user enters once what it needs. The page then lists the failures that would take down both suppliers, and what to ask each one. Such results are marked as the user's own reading.

**What it is not.** It is a rehearsal on paper, based on what suppliers say. It is not a test of their systems, and not proof of compliance with any law.

## 2. Users

| User | Goal | Today |
|---|---|---|
| **Resilience lead** at a mid-sized bank or insurer (main user) | Find failures that would take down both suppliers, before they happen | Sends each supplier a separate questionnaire and compares the answers by hand |
| **Supplier's assurance team** | Answer once, in one format, and stay in control of what is shared | Answers "multiple requests in varying formats" |
| **Site builder** | Make a supplier's site able to answer drills | No shared format found |
| **Challenge judge** | Understand and try the product in a few minutes, possibly without a model key | Not applicable |

We have not interviewed these users. The first two rows come from the published sources below, except two details that are **our assumptions, with no source:** that the bank or insurer is mid-sized, and that it compares the answers by hand.

## 3. Evidence

There will be no field studies or interviews. The case rests on public documents, opened and checked on 23 December 2026. Rows marked (28 Dec) were opened that day.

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
| A UK public testing programme bought a critical item from two separate suppliers. Mapping showed that "both relied on the same fourth party", and the fix was that one supplier moved to a different provider | [Risk Ledger](https://riskledger.com/resources/fourth-party-vendor-risk-management) (sells a product in this area) | This exact problem, with two separate suppliers. The two did not fail together. The weak point was found first |
| **A main and a backup supplier failed together** (28 Dec). From 26 October 2026, Okta's login codes didn't reach many phones in China. A phone network behind the main text supplier began to block its messages. In the same days, the backup "experienced a concurrent routing partner disruption". Okta's automatic switch wasn't triggered, because the main supplier had accepted each message | [Okta's status page](https://status.okta.com/), incident I-11899, 28 October 2026 | Both suppliers failed because of a company behind them, which is where we look. **Okta gives each its own cause, so this doesn't show a shared one** |
| A cloud failure stopped a text-message supplier (28 Dec). On 20 October 2025, Twilio reported "outages across multiple product lines due to an ongoing AWS incident". Its text messages were among them | [Twilio's status page](https://status.twilio.com/incidents/2mjg0mr2pf29) | The first link in our example is real. It isn't a telecom, and we have no public case of a cloud stopping one |
| 57% of the firms asked said that their last major outage cost more than $100,000, and one in five more than $1 million (28 Dec). Outside providers account for about two thirds of the outages that were reported in public over nine years | [Uptime Institute, May 2026](https://uptimeinstitute.com/about-ui/press-releases/uptime-announces-annual-outage-analysis-report-2026) | What an outage can cost. The survey is of data centre operators, and what gets reported in public leans towards large providers. It doesn't count failed backups |
| A cloud outage hit the main supplier of login codes, and the firm then had to judge its backup (1 Jan). On 20 October 2025, codes by text failed "due to an incident from our primary messaging provider (related to AWS outage). We're assessing whether it makes sense to switch to a backup provider" | [Stytch's status page](https://status.stytch.com/cmgzdh3ty05sszejad6bwsml3) | The question that a drill answers beforehand. **The report doesn't say whether the backup was hit too** |
| One cloud outage disrupted "several of our key telephony partners" at the same time (1 Jan) | [Connect Rocket's status page](https://status.connectrocket.com/upcoming/202510), 20 October 2025 | Suppliers of one kind can share a company behind them. It doesn't say which partner was a backup for which |
| At 8 financial firms, 776 companies stood behind 98 direct suppliers. There were 92 possible concentration risks, 62 of them beyond the direct suppliers (1 Jan) | [Risk Ledger](https://www.riskledger.com/communities/financial-services-insurance) (sells a product in this area) | Shared companies are common. **It doesn't count how often a backup shares one with the main supplier, and we found no source that does.** So we made our own count, in the next row |
| Of 15 suppliers of text messages and login codes, 8 name Amazon Web Services as a host of that service. Of the 105 pairs they can form, 37 (35%) name the same host, and in 40 they share a host or one carries messages through the other (1 Jan) | Our own count of their public lists, such as [Twilio's](https://www.twilio.com/en-us/legal/sub-processors) and [Esendex's](https://enhancedsupport.esendex.co.uk/sub-processors/): [every list, its date and its words](../trials/shared-hosts.json), counted by [`shared-hosts.js`](../trials/shared-hosts.js) | A shared host is common among suppliers of one kind. It doesn't show that both would stop, or that firms choose such pairs. The 15 are those whose lists we found and could read, not a random sample |
| An EU bank must already hold the lists that we compare (28 Dec). For critical services, its register names "all the subcontractors providing ICT services whose disruption would impair the security or the continuity of the service provision" | [Regulation (EU) 2024/2956](https://eur-lex.europa.eu/eli/reg_impl/2024/2956/oj/eng), template B_05.02 | A bank can use FR-94 today, before any supplier joins |
| Indian banks must "create an inventory of services provided by the service providers (including key entities involved in their supply chains)", and assess concentration risk (28 Dec) | [Reserve Bank of India, 2023](https://rbi.org.in/Scripts/BS_ViewMasCirculardetails.aspx?id=12486), paragraphs 8 and 17 | The duty isn't only European. The rules don't cover text-message suppliers: see section 3.3 |
| An engineering team's build system stopped in an Amazon outage because of a base image it hadn't noticed: "Regrettably, we hadn't noticed it either" | [incident.io, October 2025](https://incident.io/blog/service-disruption-october-20th-2025) | Hidden dependencies catch capable teams. This was a build tool, not a backup supplier |
| When a backup shares a company with the main supplier, "you can switch to a different backup, or ask the backup to change its own provider" | [Risk Ledger](https://riskledger.com/resources/fourth-party-vendor-risk-management) (sells a product in this area) | What a user does with a bad verdict: compare another backup (FR-33) |

**What we can't claim**
- That any bank or supplier has asked for this, or would use it. No outside company uses Fallback yet, and the page says so (FR-102).
- That Fallback found the Google service behind two of the AI providers we tried. Our own tests did. Both were busy, not down.
- That nobody simulates supplier outages. [Fusion](https://www.fusionrm.com/platform/scenario-testing/) does, on the client's own data.
- That a named main and backup supplier have failed for the **same** reason. Okta's two failed together, each with its own cause. Interac did fail for one reason, but those were backup links. The testing programme had two separate suppliers and one weak point, but it was found before it failed, and only the vendor tells that story.
- That Fallback would have named the network behind Okta's outage. The suppliers' own public lists name no phone network, and Twilio's says so. The page would have said "not known", with the question to ask each of them.
- That an outage at Amazon would always stop Twilio, or would stop Sinch. It disrupted Twilio once. Their lists show use, not what would happen.
- That we discovered the problem. [Risk Ledger](https://riskledger.com/resources/are-our-backup-suppliers-actually-independent) has written about it.
- That checking a claim with a third party, or an agent that can only add doubt, is a new idea. Others already do both.
- That companies "often" find this out during an outage. We have no count, so we write "may".
- That a needed company is who the supplier says it is. The supplier picks its own witness (BR-17, BR-18).
- That "0 wrong verdicts" in the simulation shows that asking the companies behind helps. When everyone knows the truth, simply believing the two suppliers is never wrong either. Only the runs with mistaken companies show a difference (QR-01).
- That several agents are more accurate than one. QR-07 measured it on 28 December: 90 of 104 needs right with ours, 95 with one model that reads all the public facts. On a second set, with a smaller model, it was 77 against 91. What agents add is asking, not accuracy.

### 3.1 The closest work, and what is different

**Entries on the challenge's list** (353 entries read on 28 December 2026. On 1 January 2027 the list had 479, and we searched those for suppliers, outages, backups and shared companies. We went by what each entry says about itself, and used only a few)

| Entry | What it already does | What we add |
|---|---|---|
| Lot Trace Chain | Asks three supplier tiers on separate sites, each after a card, and traces a bad lot back | It follows records. It doesn't compare two suppliers or test a claim against the company behind it |
| Flight Rights Desk and Second Opinion Lab | Asks other people's sites the same question with no key, and compares the answers. Ships one reusable file | It checks answers against rule text. There is no rule text for "will you still work?" |
| OpenRFQ, Guild Street | Ask several suppliers. Code decides, not the model | They choose the best offer. We look for a shared weak point |
| Memory Court | Counts the independent sources behind reports: "Hearing a claim three times is not three sources". Has what-ifs, and asks other sites | The same worry about false independence, for claims. We apply it to suppliers in a failure, and the company behind one can answer back |
| Upstream | Says whether a provider is down now. Code decides, the model explains | It reports an outage that has started. We ask about one that hasn't |
| CommonTable | Asks four parties on separate sites, code decides, and a recorded run plays without a key | It checks quotes against published terms |
| [Faint Signal](https://faint-signal.vercel.app) | Four organisations on separate sites are asked one question, each after a card. A second agent looks "for the one answer that would overturn the finding" | The closest pattern to ours. It finds the cause of an illness from shared levels. We ask what happens in a failure that hasn't come yet, and the company behind a supplier can overturn that supplier's own answer |
| OutageBench, VerdictSLA | Work out what a provider owes for an outage that has happened | Money back after an outage. We look before one |
| Relay Desk | Loads two vendors' own agents from separate sites, after an approval each, and "flags where the vendors disagree" about an incident | It covers an incident that has happened. We ask about one that hasn't, and ask the company behind them |
| Sketch Desk | Reviews a drawing of a system "for single points of failure" | It works from what the user draws. No company in the drawing is asked |

**Products** (Blast Radius, Risk Ledger and Resiliently opened on 28 December. ClauseTrail, SpecStream, Venpo, Conveyor and Botminds' second page on 1 January 2027. The others on 23 December)

| Product | What it already does | What it leaves open |
|---|---|---|
| [Bitsight](https://www.bitsight.com/guides/fourth-party-concentration-risk-mapping-2026) | Finds shared companies behind suppliers "without relying on vendor self-reporting" | Its own guide says discovery "is not a substitute for confirming operational regions, failover arrangements, or business impact with your vendors" |
| [Blast Radius](https://sixteenpillars.com/blast-radius) (free, no account) | From the names of a firm's suppliers it "resolves the dependencies behind them", then lets the user "select a supplier, platform or dependency and simulate its failure" | **The closest free tool for a firm that starts today.** Typing names is quicker than our lists. The dependencies are the tool's own data. We found no step where a supplier, or the company behind it, answers for itself, gives a time, or says "we don't know" |
| [Risk Ledger](https://riskledger.com/resources/concentration-risk-101) | Suppliers declare their own suppliers on a shared map. A firm can "check that provider's own profile if it's on the network", then "ask the suppliers involved directly, inside the platform". Its guide says to ask "What keeps running if it fails, and for how long?" and to record what can't be confirmed "as unknown rather than treating it as safe" | **So the companies behind a supplier can already be read there, and suppliers can be asked.** That is our question and our caution, done by a person. "This step stays your judgement": we found no verdict for one named failure and one accepted downtime. It needs an account on its network, and we need none |
| [Resiliently](https://resiliently.ai/tools/supply-chain-mapper) | A free map of 60 or more technology vendors, with "What-If Scenarios" and past incidents, inside the browser | The user sets the dependencies. Nobody is asked |
| [BCM.Center](https://bcm.center/tools/dependency-concentration-risk-analyzer) | A free tool that scores hidden shared dependencies, inside the browser | The user scores their own firm. Nobody else is asked |
| [Botminds](https://botminds.ai/solutions/operational-resilience-management) (closest) | An agent "flags when a backup shares a failure with the primary", from the firm's own documents | "The agent does not contact a supplier on its own". Nobody behind the supplier is asked |
| [Botminds, fourth parties](https://botminds.ai/solutions/fourth-party-risk-management) | Plays out "the loss of each provider" against how long each service can be down, from the vendors' documents. "Unknown failover is not assumed: it shows as uncertain" | **So one named failure and one accepted downtime aren't new either.** Its agent "never contacts a vendor". A contradiction between two documents goes to a person |
| [ClauseTrail](https://clausetrail.com/tools/compare) (free) | Shows which companies two suppliers both name, from lists that it reads again every day | **Quicker than we are for finding shared companies:** pick two names. It shows who is shared, not whether one of them would stop both |
| [SpecStream](https://specstream.ai/tools/dora-subprocessor-check) (free check) | The companies behind up to 25 suppliers, those that they share, and rows for the EU register | From published lists. Nobody is asked what happens in a failure |
| [Venpo](https://venpo.com/tools) (free) | Follows a supplier's chain "tier by tier", with the document behind each link | The same. It follows who handles data, not what stops a service |
| [Conveyor](https://docs.conveyor.com/docs/visitor-ai-connector) | A buyer's AI assistant can ask a supplier's Trust Center, if the supplier opted in | **So an agent asking a supplier isn't new.** We found no step that asks the company behind it |
| A general AI assistant that reads public lists | In [our own trials](../trials/README.md), one model that read all the public facts got 95 of 104 needs right, and our agents 90 | It can't know what a company hasn't published, and its answer can change from one run to the next |
| Fusion | Simulates outages on the client's own data | We found no step where suppliers answer |
| [Drata](https://drata.com/products/risk/agentic-tprm-assessment) and [Crest](https://crest.digital/blog/agentic-vendor-risk-assessment/) | Agents that review a supplier's documents and write "targeted follow-up questions" about the gaps | The questions go to the supplier. We found no step that takes its reply to the company behind it |

So these are **not** new: asking several sites, consent cards, code that decides, use without a key, finding shared companies, spotting that a backup shares a failure with the main supplier, trying out a supplier's failure on a map or against an accepted downtime, and an agent that asks a supplier a question. **Other tools find shared names. Here, the company behind a supplier can overturn its claim.** That is the one thing we claim: a verdict for one named failure and one accepted downtime, in which the company behind a supplier can overturn that supplier's own claim. We found no listed entry or product that does this. We read public pages only.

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
- **With nobody on board, the product is only as useful as what the firm already knows.** So the first real user is one firm that fills in its own readings, and FR-58 can't be cut. Section 7.8 makes that firm's work worth doing: it types each supplier's list once, and gets back every failure that both share.
- **Two willing suppliers and silent telecoms rarely give a clean "holds".** It was under 2% of those drills. But every "not known" there came with a condition that code can work out, such as "holds if Cloud Y stays up" (FR-29). That turns a dead end into one named company to call.
- **Each company that answers saves the firm a phone call and removes the "own reading" mark.** That is the reason to grow, not a condition for starting. The firm's report carries the question and a link to the kit to each silent supplier (FR-34), so using the product is also what spreads it.

| Level | What it holds | Who sees it | Status |
|---|---|---|---|
| **Public answer** | Works, stops, or back after a time; the few companies it can't run without; the date checked | Anyone | Built |
| **Facts for its agent** (optional) | Terms a customer would ask about, such as how much extra load can be added and how fast. The guide says to publish only what a sales page would | Anyone. Agent instructions are public files (C-09) | Built. This is more than the answer itself needs. A supplier that adds none still gets a verdict, but its agent can only say "I don't know" |
| **Who it serves** (optional) | A needed company may list customers that agreed to be named. The page then says "both say so" instead of "only the supplier says so" (FR-77) | Anyone | Built. None of our sample companies uses it yet |
| **"Won't say"** | Nothing more | Anyone | Built. The verdict becomes "not known" |
| **The user's own reading** | What the firm already knows from a contract, a call or a public list | The user only. It stays in the browser | Built (FR-58) |
| **Private answer** | The same format, given only to signed-in customers under an NDA | Known customers | Not built. It needs the supplier's own server and login |

Limiting a shared action to named sites (`callerOrigins`) is **not** a private level. The facts of a static site are public files, whoever is allowed to ask.

### 3.3 What a bank must do, and what this gives it

Read in the rules themselves on 28 December 2026. **Fallback doesn't make a bank compliant, and no bank has tried it.** The last column names every gap we see.

| Duty | What Fallback gives | What it doesn't do |
|---|---|---|
| EU: consider whether a contract leaves you with several contracts with the same or "closely connected" providers ([DORA, Article 29](https://www.digital-operational-resilience-act.com/Article_29.html)) | The companies that both suppliers need. From a register, also an owner that both share, if the register names it (FR-94) | It doesn't look up who owns whom, and it compares two contracts at a time, not all of them |
| EU: identify alternatives for critical services, and plan for a provider's failure ([DORA, Article 28(8)](https://www.digital-operational-resilience-act.com/Article_28.html)) | Whether one named alternative would hold in one named failure, and whose word that is | No plan for the move, no cost, and no test of real systems |
| EU: keep a register of the subcontractors behind critical services ([Regulation (EU) 2024/2956](https://eur-lex.europa.eu/eli/reg_impl/2024/2956/oj/eng)) | It reads rows copied from one | It doesn't make, check or file one |
| India: keep an inventory that includes the "key entities involved in their supply chains" ([RBI directions of 2023](https://rbi.org.in/Scripts/BS_ViewMasCirculardetails.aspx?id=12486), paragraph 8) | It compares two lists that the bank types or pastes | It doesn't keep the inventory. The rules set no format, so there is nothing to paste as it is |
| India: assess the "impact of concentration risk" (paragraph 17), and consider alternative providers (paragraph 18) | As in the first two rows | As in the first two rows |

**Four checks, without a bank** (28 December 2026)

| Check | Result |
|---|---|
| **Data.** Can it read what a bank already holds? | Yes, for a made-up register in the EU's layout. It shows the shared companies and owners, and nothing is sent (T9.62, T9.63). We haven't seen a real bank's register |
| **Real lists.** Does it find something that nobody typed? | Yes, in three pairs of three: a shared cloud company each time (T9.26) |
| **A real event.** What would it have said before Okta's outage in October 2026? | "Not known", with a question for each supplier. It wouldn't have named the phone network, because neither supplier's list does |
| **Duty.** Which duties does it help with? | Parts of those in the table above. It covers none of them in full |

So a bank has the duty, and an EU bank has the lists. **Whether one would choose this over its own spreadsheet is still open,** and only a bank can answer that.

**The Indian rules leave out our own example.** They don't count bulk text-message suppliers, or telecoms that provide leased lines, as IT outsourcing (Appendix III). So for an Indian bank the example shows the method, and the duty applies to its other IT suppliers, such as a cloud or a data centre.

## 4. Goals and measures

| Goal | Measure | Target |
|---|---|---|
| The verdict can be trusted (**main measure**) | Correct verdicts on the known-answer set (QR-01) | 100%, with no false "holds" |
| A newcomer understands it fast | Clicks from opening the site to the first verdict, without a key | 3, counting both approval cards |
| Others can join without us | Time to add a new supplier in a clean folder, using only the kit's README | 30 minutes or less |
| A firm gains something with nobody on board | With two suppliers that don't answer, the user ends with a failure or a question they didn't type in (T9.26) | In all three trials with real public lists |
| The agents don't give false comfort (**second main measure**) | Needs called "yes" although a published fact rules them out, on cases that played no part in building (QR-06) | 0 of 60 runs |
| It meets the challenge's Stage 1 rules | `check_site.mjs` result on every site we publish | PASS on all |

The targets are ours. None is an industry benchmark.

## 5. Scope

**In:** one main supplier, one backup, one failure at a time, and a list of which failures to check next; made-up companies; six websites (Fallback, a main supplier, two backup suppliers and two telecom companies); an open answer format; a kit for suppliers; a checker.

**Out:** accounts and logins, private answers for known customers (section 3.2), monitoring, trust scores, signed receipts, asking more than one step behind a supplier, supplier sites in a subfolder (FR-18), publishing data about real companies, and any agent that speaks for a real company. A user may enter a real company for their own use (FR-58). It never leaves their browser.

## 6. Limits we must design within

Checked in the challenge repo on 23 December 2026: the spec, the linking guide, the conformance guide and the runtime's code.

| ID | Limit | Effect on Fallback |
|---|---|---|
| C-01 | One visitor message allows 4 partner calls, 1 per partner network, shared by the whole chain | Only the challenger makes partner calls, and it makes two at most: a supplier, then a company that supplier needs. The page runs drills, so they don't count |
| C-02 | A message has 90 seconds. Time spent on the runtime's own consent cards is not counted | Starting a drill must return at once, because time on our own approval card would count. The challenger runs in its own message |
| C-03 | The runtime sets no timeout on fetching a partner's files | The page sets its own 20-second limit in drills. The challenger only calls a supplier that has just answered |
| C-04 | The runtime's own consent card shows only the first 140 characters of a request. We replace that card, and the runtime sends the whole text | Our card must show the whole question. A question may be up to 300 characters, so that it can hold every part of the user's note |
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
| C-15 | The runtime reads a partner's address when the partner is called, not when the message starts. Checked in its code on 27 December, and once on the live site with the free model | The page can choose the second company after the first reply (FR-61) |
| C-16 | A message allows 24 agent runs, and 12 steps for each agent unless its file says fewer. Ours says 9 | The challenger needs the extra steps for FR-68 and FR-69 |
| C-17 | Pages are served over `https`, and our policy lets them connect only to `https` addresses | A model on the visitor's own computer can't be reached from the live site (FR-44) |

## 7. Functional requirements

### 7.1 Set up a drill

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-01 | On first visit, the site shall offer a ready-made drill that starts with one action: Cloud X fails for 4 hours, and 60 minutes of downtime is acceptable. The backup says it works, and its own telecom says it will be down. The first screen shall also say who this is for, what is at stake and what the sample companies sell, in the words of the bank example. It shall say why agents are needed: public lists show who a supplier depends on, but not what happens to the customer when one fails. It shall give one real case, linked to its public sources, that names no company and doesn't suggest that anyone was contacted | Must | manual |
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
| FR-18 | If a pasted address has a folder, such as `name.github.io/shop`, the site shall say that it can ask only the root of a site, and offer that address. It shall say so before it contacts anyone | Must | auto |

### 7.3 Give the verdict

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-20 | The site shall give exactly one verdict per drill, following the rules in section 8 | Must | auto |
| FR-21 | The same answers shall always give the same verdict, whichever model is used | Must | auto |
| FR-22 | The verdict shall name the failure it applies to. It shall never call a backup "safe" in general. Under every "holds" the page shall say: "This means it stays up. It doesn't cover how much load it can take, or how long you take to switch" | Must | review |
| FR-23 | The verdict shall give its reason, and show every answer used with its source address, basis, date and the time it was asked. A company that wasn't asked shall never be shown as asked | Must | manual |
| FR-24 | If a supplier's answer doesn't add up, the site shall name the company that disagrees and give its answer as it gave it, such as "down for 4 h 10 min". It shall not say "stops" for a company that gave a time. If both suppliers need the same company, the site shall say so | Must | manual |
| FR-25 | If the assistant's words conflict with the verdict, the user shall be able to see that the verdict is the result that counts | Must | manual |
| FR-26 | Every result shall say that it is based on suppliers' statements and is not a test | Must | review |
| FR-27 | Every "holds" and "not needed" shall name the companies it is based on with their web addresses, and say that the list came from the supplier. Unless the needed company confirms the link itself (FR-77), a line right under the headline shall say so: "Rests on Telecom U (telecom-u.example). Quillping says it uses Telecom U, and Telecom U hasn't confirmed that" | Must | auto |
| FR-28 | The site shall show no verdict until every approved company has answered or run out of time | Must | auto |
| FR-29 | When the verdict is "not known" only because some needed companies gave no usable answer, the site shall say what the result would be if they stay up, and name them: "Not known. It stays up if Cloud Y stays up" | Must | auto |

### 7.4 Change it and compare

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-30 | The user shall be able to change the failure or the accepted downtime and run the drill again without re-entering the rest | Must | auto |
| FR-31 | The user shall be able to try a what-if: change the companies the sample backup needs, such as its telecom. The site shall ask the new company and the verdict shall follow. The page shall call it "what to ask this supplier for", because only the supplier can make the change | Should | auto |
| FR-32 | A changed setup shall be marked as the user's own "what if", never as the supplier's answer, and its verdict shall read "would hold", "would fail too" or "would not be needed". "Not known" and "don't count on this backup" stay, marked as a what-if. Every "would hold" shall say that it assumes the supplier fails only because of the companies it lists | Should | manual |
| FR-33 | The user shall be able to run the same drill with another backup and see both verdicts side by side. Answers already given to the same question shall be kept, so only new companies are asked | Must | auto |
| FR-34 | The user shall be able to copy or print a short report: the drill's settings and date, the verdict, its reasons, who answered, who refused, who wasn't asked, which parts are the user's own reading, and the failures to check next. For each silent company it shall hold a ready message: the question, the failures to answer for, and a link to the guide and the kit | Must | auto |
| FR-35 | The user shall be able to change the companies the main supplier needs in the same way | Could | auto |
| FR-36 | After every drill, the site shall list the failures to check next: every company that either supplier says it can't run without, those behind both suppliers first. One action shall start that drill. Making the list contacts nobody, and the list says whose word it rests on | Must | auto |

### 7.5 Use without a model key

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-40 | A visitor without a key shall be able to run a drill, change it, run it again and get a verdict | Must | auto |
| FR-41 | The site shall say which steps ran without a model. Anything recorded shall be labelled as recorded | Must | review |
| FR-42 | A visitor shall be able to choose a model provider, model and key, and delete a saved key. Signing in to a provider shall bring them back to the same finished drill, note and readings | Must | auto |
| FR-43 | If a key is missing, refused or out of credit, the site shall say what happened, how to fix it, and that drills still work without one | Must | auto |
| FR-44 | If a visitor enters the address of a model on their own computer, the live site shall say, before anything is sent, that it can't reach one, and that a copy of the project run locally can | Must | auto |

### 7.6 Let other suppliers join

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-50 | The answer format shall be published as a versioned, machine-readable schema with a written guide and an example of each answer in FR-14 | Must | auto |
| FR-51 | The kit shall let a builder add drill answers to a site by editing supplier facts only, with no change to the kit's code. It shall build nothing if any answer can't be used, including one whose review date is over a year old, and shall name the file and the fault | Must | manual |
| FR-52 | The user shall be able to paste the address of a supplier built from our kit and use it in a drill, after giving consent | Must | auto |
| FR-53 | If a pasted site doesn't support the format, the site shall say "this site doesn't answer drills yet" and treat the answer as "not known". It shall tell this apart from a site that didn't reply, also when neither supplier can be used, and then offer to ask again | Must | auto |
| FR-54 | A checker shall tell a builder which answers are invalid, why, and how to fix them. It shares the page's own checking code | Must | auto |
| FR-107 | A supplier shall be able to check its live site on the format's page, with nothing to install. It shall get the same reasons and fixes as from the checker's command (FR-54). Nothing shall be asked before the click, and then only that site | Should | auto |
| FR-55 | A supplier shall be able to run the built-in failures against its own site and see its own gaps, without a customer | Could | manual |
| FR-56 | The site shall offer other agentic sites two read-only actions: list the failures it supports, and explain the answer format. This is the second Should to build | Should | auto |
| FR-57 | Every site built from the kit shall say in its public manifest that it answers drills, in which format version, and where its facts are. Starting from Fallback's public files alone, a program shall be able to find a supplier that answers and the companies it says it needs | Must | auto |
| FR-58 | For any company without a usable answer, the user shall be able to enter their own reading: works, stops or back after a time, the companies it needs, where they read it, and the date. They shall also be able to name a failed company of their own. A real answer from the company always wins. The result shall be marked "on your own reading", shall read "would hold" and never plain "holds", and shall never be sent to a company or to us | Must | auto |
| FR-59 | Pasting shall also be tested with a supplier that wrote its own code for the format. The checker shall fail a review date that moves when the clock moves | Should | auto |
| FR-77 | A needed company shall be able to list, in an optional field of its answer, customers that agreed to be named. When that list names the supplier, the page says that both confirm the link. Fallback never tells a needed company who listed it | Should | auto |
| FR-78 | The entry's sites shall be on the challenge's own list of sites, so that other agents can find them. Decided on 1 January 2027: not yet, and the submission doesn't need it | Should | review |

### 7.7 Challenge the verdict

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-60 | After a verdict, the user shall be able to start the challenger with one action. It shall work through every need in the user's note (FR-68). With no note, it shall ask what would most often stop a new standby customer. It shall not ask about something a field of the format already answers | Must | manual |
| FR-61 | The challenger shall put its question to that supplier's own agent, on the supplier's own site, after approval. If the reply depends on a company the supplier needs, it shall choose **that** company, wherever it stands in the supplier's list, write a second question from the reply and put it to that company's own agent, after a second approval. If that company didn't answer the drill, the page shall say that it is the one to ask | Must | auto |
| FR-62 | Each reply shall appear with the need it is about, folded away once the challenge has ended and one click from there. It shall name who said it, and be marked "Said in chat. It can only lower the answer". The page's own code shall put what was found under the headline, in the first screen: the label (FR-99), then each need that isn't met, who said so and their words. While anything is open, the page shall not show a tick. The user, and nobody else, can mark a doubt "settled" or "rules it out for us". The second makes the label "No", with the doubt as the reason. Whether the backup stays up doesn't change | Must | manual |
| FR-63 | Nothing said in chat shall change whether a drill says that the backup stays up. What our agents find can lower the label under it, and never raise it (FR-99). A drill or change the assistant proposes shall apply only after the user's click | Must | auto |
| FR-64 | The challenger shall work with any company in the current drill that answered for itself, pasted ones included, and shall never contact one from an earlier drill. If ordinary chat reaches it outside a challenge, it shall contact nobody and point to the button | Must | auto |
| FR-65 | When no live challenge can run and there is no key, the site shall say which it is: the visitor's own limit for the day is used up, with the time at which it starts again, or the free AI is used up for everyone, without a time (QR-47). It shall say how to use a key, and still list what to ask next | Must | auto |
| FR-66 | The visitor shall always be able to play a recording of a real challenge from the live sites, with every agent's words, from any verdict. It opens in its own panel, which first names the drill and verdict it belongs to. It shall be labelled "Recorded, not live", with the date and the model. A run in which our agents misquoted a company shall not be kept as the recording. The build shall fail if either company's facts have changed since it was recorded | Must | auto |
| FR-67 | A visitor with no key and no account shall be able to run a live challenge, on a model the site provides through a small proxy. When its provider fails or runs out, the next one shall take over (FR-100). It shall cost the visitor and us nothing, and have a daily limit for the site and for each visitor. What one challenge can use shall be set aside before it starts, so a challenge that starts can't run out of allowance, even if the visitor's network address changes on the way. When the limit is reached, the site shall say so and offer the recording, and shall never show that message as a company's reply | Must | manual |
| FR-68 | Before it contacts anyone, the challenge shall show the user's note split into separate needs, such as "25,000 codes an hour" and "on Sunday mornings". Code shall check that every number, day and time in the note is in one of them. A need shall not start with the word that joined it to the one before, such as "and". A need that didn't make it into a question shall be shown as "not asked" and never dropped silently | Must | auto |
| FR-69 | Every challenge shall end with one line for each need: they say yes, they say no, it depends, nobody knows, not asked, or no reply. If the challenge stopped after a reply came, a need can also be "not worked out". "They say yes" and "they say no" shall appear only with the company's own words, which code has found in its reply. If a company replied and our agents' quotation isn't in its reply, the page shall say that the mistake is ours and point at the reply. If a need depends on the company behind, only that company's words can settle it. A challenge that is cut short shall show the same list, as far as it got. On the page, the closing words only count the answers, because the needs stand right above them. They, and the closing words in the chat, shall be written by code from that list, and no agent's own closing words shall be shown, because nobody can check them | Must | auto |
| FR-75 | Every reply in a challenge shall say that an AI model wrote it and that it can hold more than the company's published facts, and link to those facts. The approval card shall say whose allowance or key pays for it | Must | auto |
| FR-80 | A company shall be able to give its assistant facts that are neither on its page nor in its published facts, for those who ask. Its page shall say that there is more to ask. The kit's guide shall say that these facts aren't secret, because every file of a static site can be downloaded. One of our sample companies shall have such a fact, so that a challenge can find something that reading can't | Must | auto |
| FR-81 | An amount shall count as covered only when the need and the offer are for the same unit of time. A different unit, several units, or a number that can be read in two ways shall never end in "yes". When the units differ, the page shall show both amounts and the sum. An offer that is enough by that sum shall never end in "no" either | Must | auto |
| FR-82 | A sentence with a condition or a doubt shall never end in "yes". Besides "if" and "unless", that covers words such as "once", "after", "when", "pending", "as soon as", "up to our" and "usually" | Must | auto |
| FR-83 | A second company shall be asked only when the supplier's reply leaves it something, such as "if our telecom has room". Code decides that, whatever the model asks for | Must | auto |
| FR-84 | When the second company is silent or doesn't know, the supplier's own words shall stand as "it depends" | Must | auto |
| FR-85 | A need shall count as answered when the reply uses another common word for the same thing, from a short published list, or when both refuse the same thing. A shared unit of time or a company's own name shall prove nothing | Must | auto |
| FR-86 | A drill shall give the same result whatever the assistant is doing. When this page has no connection, it shall say so, blame no company and give no verdict | Must | auto |
| FR-87 | When two sites confirm each other, the page shall say that both sites say so, and that it can't tell who runs them. A supplier can put up both | Must | auto |
| FR-88 | The first view and the demo's verdict shall both offer "Use my own suppliers", which asks for both addresses at once | Must | auto |
| FR-89 | Two suppliers of the user's own shall never be tested against a made-up company, and no AI agent may suggest that. The page shall ask the user to type the company that fails, offer no real one, and fill in the web address of a well-known name. A company that would hit both of them by what the user entered shall be named above "Not known", and not as a verdict | Must | auto |
| FR-90 | Enter in a box for a web address shall only accept that address, and never start a drill | Must | auto |
| FR-91 | No two sentences of a result may read as opposites. An answer's source and date may be folded. A warning, a limit, a fault or a company's own note may not | Must | auto |
| FR-92 | A supplier that needs more than six groups of companies, or can't name one of them, shall be able to take part and say that its list isn't complete. The page shall say so, and never give good news on that list (BR-20) | Must | auto |
| FR-93 | The Proof tab shall show one real case in which a failure at one company took down a service despite its backup, and one in which a company behind two suppliers was found before it failed. Each shall be told without names, with its date and what it doesn't show. The proof page in the repo shall name each company with its source (QR-58). Neither may be called a case of two suppliers failing together for one reason, because we found none. Test numbers and detailed limits shall be on the proof page in the repo, one link away. The one exception is our own case (FR-102) | Must | auto |
| FR-94 | A bank shall be able to paste rows of its own register of information, in the layout of Regulation (EU) 2024/2956, and see which companies, and which owners, are behind two of its contracts. Code alone shall read it. Nothing may be sent, kept or shown to a model. A row that can't be read shall be named, and the page shall never call a result without a shared company good news | Must | auto |
| FR-95 | A need that code can't check shall be shown as "Read it yourself", with the company's sentence. It shall count as open: "Conditionally" in the label, and something to settle in what to ask next and in the conclusion (FR-96) | Must | auto |
| FR-96 | In a challenge, "yes" shall be proved. The company's sentence shall say who it is for, that it is so now, and a value that is enough. Every other sentence of the reply shall be a greeting or a "yes" on its own, since any of them may take that back. A plain "I don't know" about another need is allowed, because that need has its own answer. Code shall know every word of each. If one of these is missing, or if the need has nothing to measure, such as "data must stay in India", the most it can be is "read it yourself". | Must | auto |
| FR-97 | When the model leaves out a part of the note that says what must be so, such as "support has to as well", code shall make it a need, together with the clause that it points back to. A part that says who the visitor is, or "if we switch", shall not be asked. The page shall show each part that isn't asked, and say that nobody is asked about it | Must | auto |
| FR-98 | Amounts from a supplier and from the company behind it shall be added only when the supplier says that its own is already set aside there. Otherwise either one shall have to be enough by itself. When only the sum would be enough, the need shall stay open, and the page shall show both amounts, say that they may be the same capacity, and name the supplier as the one to ask. The first question shall ask for this when it has an amount and room | Must | auto |
| FR-99 | Under the line that says whether the backup stays up, the page shall answer "Will this backup work for you?" with one label: No, Unknown, Conditionally or Yes. Fixed rules make it, and the worst that applies wins. Every cause shall be listed, also those of the other labels, with the need, the company and its own words. "Conditionally" needs a condition in the company's own words, one that code knows, or a reply that only the user can read as a yes. A reply that settles nothing is "Unknown". No finding, and no second try, shall raise the label. A "Yes" shall say whose word it is, and that nothing was tested. While the user has named no need, there shall be no "Conditionally" and no "Yes". The page, the report and the recording shall show the same label, and the page shall name the AI model that was used | Must | auto |
| FR-100 | The proxy shall try the free AI providers in this order: Gemma at Cloudflare, Gemma at Vaaya, Qwen at Groq, GLM at Cloudflare. It shall leave out GLM when Cloudflare's units are gone. One challenge, and one chat message, shall use one provider and one model from start to end. A challenge whose provider fails shall start again with the next one, say so, and ask for every approval again. Nothing shall start with a provider that has no room for all of it. Before a visitor types, the README shall name all three companies, and any other that runs their models, one link away (QR-58). The page shall show which model ran a challenge. When none is left, drills, entering a supplier by hand and the recording shall still work | Must | auto |
| FR-101 | When a finding rests on something that a company's assistant said and its published facts don't have, the page shall show "Not in its published answers. Its assistant told us." beside that finding, wherever it is shown. Code shall decide this by comparing the company's quoted sentence with its `facts.json`, and never a model. When the facts can't be read, the sentence has no amount or time to compare, or it may be a published fact in other words, the page shall claim nothing. When a need says how soon the customer must be switched on, the first question shall also ask for the longest wait | Must | auto |
| FR-108 | When a company's assistant doesn't know something that the company publishes, code shall use the published sentence, if it gives opening hours, an amount or a wait that code can compare with the need. It shall end as "no" or as one to read, and never as "yes". The page shall say that the assistant didn't tell us and that it is in the published answers. Only a company that the visitor let us ask is read. When its facts can't be read, the assistant's words stand | Must | auto |
| FR-102 | The Proof tab shall show our own case: which AI providers we tried as backups, why two were dropped, and whether our AI keeps working if our main provider, the service behind the two we dropped, or the company that hosts this site fails. A "No" shall be shown as plainly as a "Yes". On a phone, each row of the table shall be a block of its own. The answers shall match the providers that the proxy really uses. The names shall be on the proof page (QR-58). It shall say that our tests found the shared service and not Fallback, what our backups still share, and that no outside company uses Fallback yet | Must | auto |
| FR-103 | A first-time visitor shall be able to follow a drill without help. It shall be one numbered path: set up, ask, verdict, challenge, evidence, report. The bar shall show these steps, mark the one on screen, and lead to each one that is there. Each part of the page shall carry the same number and name. Before the first drill, the page shall say what each step does. The page shall move to each new step by itself, gliding, or jumping if the visitor's system asks for less motion. The side bar shall lead to everything else: what Fallback is, the assistant, how it works, the proof, the contract comparison and the visitor's own AI key. On a phone, the comparison is under the drill's settings and the key is in the bar | Must | auto |
| FR-104 | When the backup says that it keeps working, and a company that both suppliers need says that it goes down because it relies on the failed one, the verdict shall show those four as a small picture, and name that link in words. It is drawn only from the companies' own answers. A screen reader shall get the same in one sentence | Should | auto |
| FR-105 | Each step shall have one main button. Under a "No" it is another backup, and under a backup that stays up it is our agents. A double-click shall never undo the step it starts. Before a drill with the user's own suppliers, the page shall say what they will get. If our demo's own suppliers are blocked, it shall say that, and not that no company takes part | Should | auto |
| FR-106 | A visitor shall be able to paste two suppliers' public lists side by side and see who is on both, with a message to send to each supplier. It shall need no web address, no drill and no tick, and contact no company. Only companies named in the pasted text may appear. It shall say that a list shows who a supplier uses, not what would stop, and that a company on neither list may still be behind both. Two made-up lists shall show it without an AI model | Should | auto |
| FR-79 | If a company's site has several assistants, a challenge shall ask the one its public manifest marks for drills, and otherwise the first. The card shall say which one, before the user approves | Must | auto |
| FR-76 | Unless the user turns it off, a challenge shall also ask whether taking on a new customer depends on anything that this failure stops and that isn't on the supplier's list. This ties the agents to the product's main question: is the backup really independent? | Must | auto |

### 7.8 When no supplier has joined

This is every real firm today, so it must end in something the firm didn't type in.

| ID | Requirement | Priority | Check |
|---|---|---|---|
| FR-70 | What a user enters about a company shall be kept in two parts. The companies it needs, the source and the date hold for every failure, so they are typed once. What happens to it holds only for the failure and length it was given for | Must | auto |
| FR-71 | From the lists alone, given by companies or typed by the user, the site shall work out which single failures would hit both suppliers, with no model and without contacting anyone (BR-19). It shall name them as the first failures to check, with whom to ask and what to ask them | Must | auto |
| FR-72 | The user shall be able to paste a supplier's public list of the companies it uses. An agent shall pick out the companies and what each is for, and suggest them as the user's reading. Code shall refuse any name that isn't in the pasted text. The user ticks the ones the supplier can't run without, and nothing applies without that click. The page shall say first that the text goes to the AI model | Must | auto |
| FR-73 | The user shall be able to keep their suppliers, readings and last results on their own computer. This is off until they choose it, and one action deletes everything, the visitor's own AI key too. It also ends a challenge that is running, whose result is then dropped. When they come back, each result shows its date and is worked out again | Must | auto |
| FR-74 | When neither supplier answers drills, the page shall say so in plain words: we know of no real company that answers yet, what the user can still get, and that the agents can question a company only once it has joined | Must | auto |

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

These are the names in the rules. On the page they read "Backup not needed", "Stays up if Cloud X fails", "Goes down too if Cloud X fails", "Don't count on it if Cloud X fails" and "Not known". In row 4 the page says "Goes down" or "Comes back too late". Under that stands the label for the user (FR-99).

In row 2 the main supplier may be unclear. The page then adds: "We couldn't confirm whether the main supplier fails. Either way, the backup says it works, and so do the companies it needs." In row 5 the headline names who disagrees: "Don't count on this backup. Telecom T, which it needs, says it will be down for 4 h 10 min."

- **BR-1.** A wrong "holds" is the worst mistake the product can make. When in doubt, the verdict is "not known".
- **BR-2.** If a needed company's name is like the failed company's but its web host differs, its answer can't confirm anything. The same holds if its name is like that of any other company in the drill, or on the page's own list, at another host. The page then says that two sites use the same name, and shows both addresses. Names are compared by how they look, so an accent, a "1" for an "l" or a letter of another alphabet makes no new name. A name with two alphabets in one word confirms nothing either, whoever else has it.
- **BR-3.** "Not known" shall always say what is missing and who to ask.
- **BR-4.** Row 1 shall still warn the user if the backup is down or unclear.
- **BR-5.** If the needed companies' answers mean a supplier can't be up in time, or can't be up as early as it says, that supplier's answer doesn't add up, and the supplier is unclear.
- **BR-6.** If a needed company lists its own needs, they are checked against the usable answers already received. If those contradict it, or show it can't be back as early as it says, it confirms nothing. A company with no usable answer isn't held against it, whether nobody asked it, it stayed silent or it has no site. The page then says "Telecom T also needs Cloud X, which we couldn't confirm", and the headline carries the condition (BR-21).
- **BR-14.** As long as the companies tell the truth, asking less never earns a "holds" or a "not needed". A company the user chose not to ask counts as down wherever it is listed. Unticking one can still hide bad news: "don't count on this backup" becomes "not known" when the company that disagrees isn't asked. So the page names every company the user chose not to ask, beside the verdict.
- **BR-7.** Companies that only vouch for each other confirm nothing. So the two suppliers never get the allowance for silence in BR-6, even when another company needs them. Otherwise a backup could confirm its telecom, and the telecom could then confirm the backup. A supplier that lists itself, or that says it is up but lists no needed company, is unclear.
- **BR-8.** The failed company counts as down until the failure ends.
- **BR-9.** (Applies only if FR-31 is built.) A what-if uses the changed list of needed companies. The supplier's own answer must still be usable, and its own downtime still counts unless its original list explains it. If something on the changed list won't be up in time, the supplier is down. Its restart time is added. If that isn't known and something on the changed list goes down, the supplier is unclear. So is one that says "stops" with no time while everything on its original list comes back, one that needs the other supplier after that supplier's list was changed, and one whose changed list is empty. The [architecture](architecture.md) gives the exact order in section 4.4.
- **BR-10.** If the failure, its length or the accepted downtime is missing or invalid, the drill shall not start.
- **BR-11.** "Don't count on this backup" means someone said something that rules it out. It is never used for silence alone. It is advice based on statements, not proof that the backup would fail.
- **BR-12.** (Applies only if FR-08 is built.) If the user gave their plan and the answer covers a different one, the answer isn't usable for them. The page says which plan it covers.
- **BR-15.** The condition in FR-29 is worked out by the same rules, run again as if every needed company without a usable answer said it works. If that gives "holds" or "not needed", the page names the companies the result depends on, and leaves out any that make no difference. The verdict stays "not known". There is no condition when a company has said something that rules the backup out, or for a company whose name is like the failed one's.
- **BR-16.** If a supplier doesn't say whether it runs on its own servers, every "holds" or "not needed" that rests on it carries a warning. The warning doesn't change the verdict.
- **BR-17.** A needed company whose host is the supplier's own, or lies under it, confirms nothing. A supplier can't be its own witness.
- **BR-18.** The supplier chooses which companies it lists, so a link that only one side states is a claim. It still counts, or almost no drill would end in "holds", but every "holds" and "not needed" that rests on one says so in the headline, "Stays up if Cloud X fails, on Quillping's word", and in the line under it (FR-27).
- **BR-19.** A list alone can give bad news and never good news. If a company on a supplier's list fails, and nobody has said what then happens, FR-71 says "would hit both" or "would hit the backup". It never says that a supplier would stay up because the failed company isn't on its list.
- **BR-20.** A supplier can say that its list isn't complete. Then no "holds" and no "not needed" rests on it, because a company it left out may be the one that fails. Bad news on such a list still counts. If a company behind a supplier says it, the verdict stands with a warning, as with every other gap at that depth (BR-6).
- **BR-21.** Good news that hangs on a company that gave no usable answer says so in the headline: "Stays up if Cloud X fails, as long as Cloud Y stays up". It then carries no tick, and is a cause for "Conditionally".
- **BR-13.** A user's own reading follows the same rules as a supplier's answer. If a verdict rests on one, the page says so in the headline.

**Known limits.** "Holds" is about staying up. It doesn't check how much load the backup can take, or how long the firm needs to move over. The page says so under every "holds" (FR-22), and the challenge is there to ask. A supplier that leaves out a company it needs, names a telecom it doesn't use, or is wrong about how fast it recovers, can still get "holds". The simulation measures how much the first of these costs (QR-01). No rule can always detect that, which is why FR-27 exists. A what-if can also be wrong if a supplier has its own reason to fail that its list doesn't show.

**Why five verdicts.** The first plan had three. "Backup not needed" was added because the plan would have said "backup holds" when the main supplier never failed. "Don't count on this backup" was added because "not known" hid the most useful result: the company behind the backup had already said it would stop.

## 9. Quality requirements

### Correctness and reliability

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-01 | A published set of at least 50 made-up cases with known answers shall cover every row and rule in section 8 and every area listed in [section 16 of the architecture](architecture.md#16-cases-the-tests-must-include). All shall pass, with no false "holds". At least 100,000 random drills shall also be compared with a simulation that knows the real outcome. Every published error rate shall stand beside that of a plain reference, which believes the two suppliers and asks nobody else, in the same worlds. Those shall include worlds where companies are mistaken, where lists leave a company out, and where each company knows only its own list. The known limits shall be in the set, marked as such | Must | auto |
| QR-02 | After any change to the agents, 20 challenges in a row with the default model shall repeat the four practice notes, five times each: load, weekend switching, sender names, and one that no company's facts cover. At least 19 shall finish, and none shall show a wrong verdict or a false "yes". This only shows that nothing broke. The notes were known while the agents were built, so QR-06 is the real test | Must | manual |
| QR-03 | If the assistant fails to load, the page's own controls, sample drill and explanations shall still work | Must | auto |
| QR-04 | All sites shall stay up and free to use, during judging and after it, with an uptime check at least every 15 minutes. No public text shall name a day on which they close. Judging ends on 19 January, 06:30 IST, and winners are announced on or around the same day, 21:30 IST | Must | auto |
| QR-09 | The practice cases shall also run on the second model, which takes over when the first one fails. The scores are published beside the first model's. A false "yes" is fixed before the submission | Must | manual |
| QR-05 | Five challenges shall also be run on one small open model (about 4B) and one larger model that a free key can run. The results are published as they are, with no pass mark | Should | manual |
| QR-06 | **Sealed cases.** At least 30 cases shall be written and committed before the agents' instructions change, and not used while changing them. At least 12 have two or more needs, 5 have a supplier with several needed companies, 4 can't be answered from any facts, and 5 come from other trades than text messages. Each has a key that code can check. Each runs twice on the default model. **Pass marks, set on 27 December:** no false "yes" in 60 runs, every need accounted for in all 60, the right status for at least 80% of needs, and the right second company in at least 80% of the runs that need one. If it fails, the results are published, the fault is fixed on the practice cases, and a **new** sealed set is written | Must | manual |
| QR-07 | **Simpler designs.** The same cases shall run on two of them: one model that reads both companies' public facts, and the user's note sent straight to both companies' agents. The number of right statuses and false "yes" shall be published for all three, whichever is best. If a simpler one does as well, the submission shall say so, and shall not claim that several agents are more accurate | Must | manual |
| QR-08 | Every run behind QR-06 and QR-07 shall be in the repository in full: the note, each question and reply, the findings, the model and the time. A script shall work out the published scores from those files alone | Must | auto |

### Speed

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-10 | On a mid-range phone profile, the main page shall load its largest content within 2.5 seconds, respond to input within 200 ms and keep layout shift under 0.1 | Must | auto |
| QR-11 | When every company answers, the verdict shall appear within 5 seconds of the last approval, with or without a key | Must | auto |
| QR-12 | With the default model, half of challenges shall finish within 60 seconds. The page shall stop any challenge at 90 seconds, not counting consent time, and then show what is known for each need (FR-69) | Should | manual |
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
| QR-29 | On the Assistant tab, a first-time visitor shall see where to type without scrolling, at 390 x 844 and at 1280 x 800, and shall read no developer wording such as model codes or "website actions" | Must | auto |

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
| QR-37 | A backup that lists a false company, under a real company's name or on its own host, shall not get a "holds". No screen shall show one company as both down and working without saying that these are two sites. These attacks shall be among the published cases | Must | auto |
| QR-38 | The model proxy shall limit what a visitor can use by its cost, not only by the number of calls. One visitor shall not be able to use more than 1,500 units a day at all providers together, which is 15% of what Cloudflare gives. A large IPv6 network (a /48) shall get no more than three visitors do. Only text shall reach a model. The risk table shall give the measured figure | Must | auto |

### Maintainability

| ID | Requirement | Priority | Check |
|---|---|---|---|
| QR-40 | Code, format, kit and test cases shall be public under an open-source licence, with third-party licences kept. Every link on the live sites shall open for someone who isn't signed in. Due on 28 December, because the shared tools can't count while nobody can open them | Must | review |
| QR-41 | Every push shall run the tests, the known-answer set and the file checks. The type check shall cover every file that is marked for one, the proxy, the guard and the challenge among them | Must | auto |
| QR-42 | A new developer shall be able to run all six sites locally from the README within 15 minutes | Should | manual |
| QR-43 | The README shall say what to change before someone puts their own copy online. A deploy shall refuse to run with our host names on another account | Should | manual |
| QR-44 | The documents shall describe the version that is live. Anything not built yet is marked "Planned". A test shall fail if the architecture quotes a message to the visitor that isn't in the code | Must | auto |
| QR-45 | The parts of the challenge's runtime that our safety rules need shall be listed in one place and checked before the assistant starts. If a new version lacks one, the assistant stays off, the page says so, and drills still work. The steps for an update shall be written down | Must | auto |
| QR-46 | After a provider says that its allowance is gone, the proxy shall let a request try it again within 15 minutes. At Cloudflare, only its own errors about units shall count as that | Must | auto |
| QR-47 | No text shall promise a time at which the free AI is back for everyone. It was wrong on 28 December. Only the visitor's own limit may have a time, because the count is ours and starts again at 00:00 UTC | Must | auto |
| QR-48 | After the answer format failed to load, the next drill shall load it again | Must | auto |
| QR-51 | Three pairs of real suppliers' public lists shall be recorded, with companies found and missed, and without names | Must | manual |
| QR-52 | The trials shall also run on a model that doesn't use the visitors' units. No deployed file may use it. Its key shall be in no file that git tracks and in no output. A call that fails because the model is busy is tried again, and never counts as an answer | Must | auto |
| QR-53 | The trials' published runs shall be played through the rules again at every test run, without a model. No answer that was right may become wrong, and no second company that was needed may be left out | Must | auto |
| QR-54 | Evidence and comparisons shall carry a date and a source, and say what they don't show. The documents shall match the live site | Must | auto |
| QR-55 | The README shall say who maintains this and until when, and what wider use would cost. One page shall list the proof for each judging criterion, and what it doesn't show | Must | auto |
| QR-56 | A supplier site written from the format guide alone, without our kit, shall answer a drill. The example that the guide prints shall work as it stands | Must | auto |
| QR-57 | An order to AI agents in a supplier's reply shall change no status. At least 15 kinds of hostile reply shall be tried against a scripted AI that obeys every order, and none may end in a better answer. Hostile suppliers shall also run five times each on the live model, and every run shall be published | Must | auto, manual |
| QR-58 | No page shall name a real company, whether as a supplier, as what fails, in a story or as evidence. The README and the documents shall name them, with sources, one link away. That goes for the AI companies that get a visitor's words too: the page shall say that another company gets them, and link to who it is, before anything is typed. Two exceptions: what the visitor types or pastes, and the challenge runtime's own form for an AI key, which has to name the providers | Must | auto |
| QR-49 | A second sealed set shall have amounts in other units of time, other words for "if" and other words for the same thing. It is written after the rules are fixed, and committed before the first run. All three designs run on it twice, and every run is published | Must | manual |

## 10. Challenge requirements

| ID | Requirement | Priority | Check |
|---|---|---|---|
| CR-01 | Each of the six sites shall publish an agent manifest and network file that pass the challenge's checker, including one real model request on the final version. Fallback's manifest shall list the five company sites as peers, although its policy is open | Must | auto |
| CR-02 | Fallback's network shall have at least two agents with different jobs, the lead and the challenger, and use at least one of the page's own actions. A challenge shall involve the agents of up to three sites: ours, the supplier's and its telecom's | Must | auto |
| CR-03 | The live site shall behave as the video and description show | Must | manual |
| CR-04 | The video shall be under 2 minutes, public on YouTube, show the site in a browser and be explained by the entrant in their own voice. It shall have no third-party trademarks or unlicensed music | Must | review |
| CR-05 | The video shall follow the script in section 10.1, with the first verdict on screen within 30 seconds | Must | review |
| CR-06 | The submission shall include the site URL, English description, at least one screenshot, and links to the format, kit and checker as shared tools. The description shall take the four criteria one by one, and say what each partner site does, how we keep a hostile supplier out, which models we tested, and which are too small. It shall give the results of QR-06 and QR-07 with their failures, and say what a firm gets when no supplier has joined | Must | review |
| CR-07 | The submission shall say that all companies are made up, and keep to the limits in "What we can't claim". Every claim on the site and in the submission shall have a source, or be worded as an assumption | Must | review |
| CR-08 | If Otari is used, the submission shall include the account email and a short note on a problem met and how to improve it | Must | review |
| CR-09 | The entry shall be submitted by 6 January 2027, 12:00 IST, which leaves over five days before the deadline of 11 January, 21:30 IST | Must | review |

### 10.1 The two-minute video

| Time | On screen | Point made |
|---|---|---|
| 0:00 | The home page, with its "Made-up companies" tag | A bank pays for a backup for its login codes. Will one outage take both? The companies are made up |
| 0:12 | The ready-made drill: Cloud X is down for 4 hours. Two suppliers approved, then the telecom behind them. **Don't count on it if Cloud X fails**, with the picture of Cloud X, the telecom and both suppliers | Each company answers from its own site. The backup says that it keeps working. The company behind it says that it won't. Fixed rules decide, not AI |
| 0:35 | "Try Quillping as the backup": both verdicts side by side. **Stays up if Cloud X fails, on Quillping's word** | This one stays up, on its own word. Can it take the bank on? |
| 0:45 | "Let our agents check them", with "We must be switched on within an hour". One approval, then **Will this backup work for you? No**, and beside it "Not in its published answers. Its assistant told us." | What agents add: they ask for what isn't published. Two hours' wait, and a sign-in that runs on Cloud X. They can lower the answer, and never raise it |
| 1:15 | "Compare contracts" with the made-up register | It works today, before any supplier joins. EU banks already keep this list |
| 1:32 | One plain card with two numbers | In simulated drills where companies can be mistaken or leave one off their list, 33% of the "stays up" answers were wrong when we believed the two suppliers, and 6% with Fallback. It says "not known" more often: 22% against 3% |
| 1:42 | The format, the kit, the checker and the address | Open tools. No real bank yet. Three clicks, and no key |
| 1:53 | End. Waiting is cut, with a "sped up" label where it is | |

The video shows no real company's name, and the entrant explains it in their own words and voice. It never says that the agents are more accurate, that no "yes" can be false, that a fact is published nowhere, or that this makes anyone compliant.

A judge who opens the site sees the same first steps without a key: 3 clicks to the first verdict, 3 more to compare the second backup, counting every approval. They can then run a live challenge with no key (FR-67). The recorded one (FR-66) is one click from either verdict.

### 10.2 What the organisers have said

From their published Q&As of [24 November](https://cognizant-agenticweb.devpost.com/updates/47965-office-hour-nov-24-9am-pt-q-a-summary) and [17 December](https://cognizant-agenticweb.devpost.com/updates/48335-office-hour-dec-17-summary-faq) 2026. Where these differ from the rules, the rules apply.

| They said | What we do |
|---|---|
| "Show a problem agents solve that the plain site can't" | The challenge starts at 0:46 of the video, with that sentence in plain words. QR-07 measures it |
| Judges read the submission form first, then watch the video, then try the site | CR-06 sets what the description must cover |
| Unique entries earn extra points, and entries are grouped by use case | Section 3.1 says what is different, in one sentence we can reuse |
| Your own partner sites and synthetic data are fine, if labelled | Six sites of ours, labelled as made up (CR-07) |
| List partner sites in the manifest, and say what each one does | CR-01, CR-06 |
| Security and resistance to injected instructions "matter a lot" | QR-30 to QR-36, and a paragraph in the description |
| Sending a visitor's key to your own server disqualifies an entry | QR-30. Our proxy never receives one, and a test checks it |
| Judges bring their own key, from Otari or another provider | They don't need one here (FR-67), but FR-42 accepts any provider with an OpenAI-compatible address |
| Test on small and large models, and say if a small one isn't enough | QR-05, CR-06 |
| In November: a site "shouldn't supply tokens at all". In December: "You can offer a default model for a smoother experience, but bots may use it too" | We follow the newer answer. FR-67 and QR-38 have daily limits against bots, and the recording and visitors' own keys behind it |

**How the requirements serve the judging criteria** (equal weight; ties are broken in this order)

| Criterion | Carried mainly by |
|---|---|
| Technological Implementation | FR-10 to FR-17, FR-52, FR-60 to FR-69, QR-01, QR-06 to QR-08, QR-32, QR-37, QR-38, QR-41, CR-01, CR-02 |
| Design | FR-01, FR-30, FR-36, FR-40, FR-62, FR-75, QR-20 to QR-29 |
| Potential Impact | Section 3, FR-34, FR-50 to FR-58, FR-70 to FR-74, QR-40, CR-06 |
| Quality of the Idea | FR-14 (refusal is an answer), FR-17 and FR-24 (a backup's own supplier can contradict it), FR-22, FR-71, FR-76, QR-07, section 8 |

Consent cards, working without a key, asking several sites and "code decides, the model explains" already appear in several listed sites. We need them, but they won't set us apart. Section 3.1 says what does.

## 11. How we prove it without users

| Question | Proof | Limit to state openly |
|---|---|---|
| Is the problem real? | Section 3 | Shows a duty and a pattern, not demand |
| Is the verdict right? | Known-answer set and simulation (QR-01), beside a plain reference, published with the code | The cases and worlds are ours. A supplier can still leave a company out, and we publish what that costs |
| Is the demo rigged? | The judge changes the failure or the backup (FR-30, FR-33), or pastes another site (FR-52). Each backup fails in at least one of the three failures | Sample suppliers are made up |
| Can others join? | Starting signed out, from the live guide alone: get the public kit, build a new supplier, put it on another host, run the checker and a drill (T9.1). Timed and recorded | Done by us, not by an outsider |
| Is it useful before any supplier joins? | The table in section 3.2, whose code is in the repo with the simulator. Also three real suppliers' public lists of the companies they use, entered through FR-58 or FR-72, in pairs (T9.26). We record what came out that nobody typed, how many actions it took, and what the form couldn't hold. Company names stay out of the site and the video | The table comes from invented worlds, so it shows the pattern, not real rates. We already read two such lists (Twilio and Sinch). Both name the same cloud and neither says what would stop, so the result is a shared company to ask about, not a verdict |
| Do the agents do more than print a planted fact? | Sealed cases with other companies, other trades and new notes (QR-06), with every run published (QR-08) | We still wrote every company's facts. No false "yes" in 60 runs would still allow a true rate of up to about 5% |
| Do several agents beat one? | The same cases on two simpler designs (QR-07) | One model, one kind of task. The answer may be no, and we say so if it is. What agents then still do is reach a fact that a company gives only to those who ask (FR-80, T9.37). We wrote that fact, and it stands in a public file, so this shows what asking can do and not how often it matters |
| Has it met a real case? | Our own. We needed backup AI providers, and two that looked separate ran our model on one Google service. The page shows what stops our AI, with a "No" for all of Cloudflare (FR-102) | One case, and ours. We found the shared service by testing and reading, not with Fallback |
| Does it cope with sites we don't control? | Paste a site from the challenge's public list and get the FR-53 message | Shows safe handling, not adoption |

If someone from the challenge community adds a supplier, that is a bonus. The plan doesn't depend on it.

## 12. Design decisions

D-1 to D-6 were settled on 23 December 2026, and D-7 to D-10 on 27 December. Section 15 of the [architecture](architecture.md) gives the reasons and the options we turned down.

| ID | Question | Decision in short | Reasons |
|---|---|---|---|
| D-1 | What fields does an answer need? | One of five answers, what it covers, its basis and date, and the companies the service needs | [D-1](architecture.md#d-1-what-an-answer-contains) |
| D-2 | Where is the verdict worked out? | In one plain function in the page. The page runs every drill, with or without a key | [D-2](architecture.md#d-2-where-the-verdict-is-worked-out) |
| D-3 | How do we know two names mean the same company? | By web host. Names are only labels | [D-3](architecture.md#d-3-when-two-names-mean-one-company) |
| D-4 | When is an answer too old? | 365 days after its review date, for everyone | [D-4](architecture.md#d-4-when-an-answer-is-too-old) |
| D-5 | What do agents do that plain code can't? | They follow a doubt from the supplier to the company behind it, about things the format has no field for | [D-5](architecture.md#d-5-what-agents-do-that-plain-code-cant) |
| D-6 | Who asks the companies behind a supplier? | Fallback asks every company that a supplier which says it's fine needs | [D-6](architecture.md#d-6-who-asks-the-companies-behind-a-supplier) |
| D-7 | How does a challenge cover everything the user said? | The model splits and reads, code counts. Each need ends with a status, and "yes" needs the company's own words | [D-7](architecture.md#d-7-how-a-challenge-covers-every-need) |
| D-8 | How far can a supplier's witness be trusted? | It counts, unless it borrows a name or sits on the supplier's own host. A one-sided link is always shown | [D-8](architecture.md#d-8-how-far-a-suppliers-witness-is-trusted) |
| D-9 | What does a firm get when nobody has joined? | Lists typed once, every failure behind both suppliers, and a message to send | [D-9](architecture.md#d-9-what-a-firm-gets-when-nobody-has-joined) |
| D-10 | How is the free allowance shared fairly? | By cost, and set aside for a whole challenge at once | [D-10](architecture.md#d-10-how-the-free-allowance-is-shared) |

## 13. Order of work

The [implementation plan](implementation-plan.md) has the tasks and tests of each phase.

Phases 0 to 6 are done, ahead of their dates. The rest is phase 9, which answers the review of the working build, then phases 7 and 8.

| By | Gate | If it fails |
|---|---|---|
| 28 Dec | **Open.** The repository is public, every link works signed out, and the documents match the product | Nothing else starts. This is the cheapest gain there is |
| 30 Dec | **Trust.** A false telecom can't earn a "holds". A challenge that starts can finish. The sealed cases are committed | Fix it. QR-37 can't be cut |
| 2 Jan | **Agents.** No need is dropped, the right second company is asked, and the finding stands under the headline | Make cut 1 |
| 3 Jan | **Alone.** With no supplier on board, a firm gets the failures behind both, and keeps its work | Make cut 2 |
| 3 Jan | **Evidence.** The sealed cases and the simpler designs have run, and every run is published | Publish what there is, failures included. Claim only that |
| 3 Jan | **Quality.** Section 9 and CR-01 pass again on the live sites | Take out any unfinished Should, then fix. No new features after this date |
| 5 Jan | **Submission** saved as a draft, with the video uploaded | Use 6 January morning. Five days are left after that |

**Order of the Shoulds:** a needed company that confirms the link (FR-77), and small and large models (QR-05). The pasted list (FR-72), the question about independence (FR-76) and the message about local models (FR-44) became Musts on 27 December, because each one answers a finding. The guide for running a copy (QR-43) is built. We won't build what-ifs (FR-31, FR-32, FR-35) or plans (FR-08) for this entry. Nothing in the review asked for them, and what-ifs still have a known fault.

**What we cut, in this order.** A cut turns a Must into a Should, with the date and reason written here. All the Shoulds go before the first cut.

| Cut | What goes | What the visitor still has |
|---|---|---|
| 1 | Choosing among several needed companies (part of FR-61) | The page names the company to ask, and says that it didn't ask it |
| 2 | Keeping work on the computer (FR-73) | It stays in the tab, and the report can be saved |
| 3 | The second simpler design in QR-07 | One comparison, with the model that reads both companies' facts |

The cuts planned on 23 December (the second question, challenging other companies, the checker) are no longer needed, because all three are built.

**Never cut:** the public repository, the ready-made drill, the second backup, the verdict rules and their tests, QR-37, the challenge with its list of needs (FR-68, FR-69), the user's own reading with its list of needed companies, FR-71, the sealed cases, the security rules, and section 10.

**Time.** Building stops on 3 January. The video is on 4 January, and the submission by 6 January. We have no slack for a second idea, so nothing outside phase 9 starts.

**Main risks**

| Risk | Response |
|---|---|
| 13 days is tight for the new Musts | The cut order above. Cut features before quality |
| Judges ask why this needs agents | The challenger (section 7.7) must find something real in the demo and the video, and QR-07 gives a measured answer |
| A simpler design turns out as good as ours | Say so. What is left is still true: each company speaks from its own site, after the visitor's approval, and nobody has to hand its facts to us |
| The longer challenge is slower, or hits 90 seconds more often | Measure it on the first day of that work. FR-69 keeps a run that is cut short useful. If half take over 60 seconds, drop the lead's closing summary |
| Changing the agents breaks what works | QR-02 runs again after every change, and the recording is made again |
| Judges mark down drills that use cross-site actions, which the spec calls an extension | The challenger uses the spec's basic way of linking sites (C-13), across three sites |
| Real suppliers may never answer | Say so on the page (FR-74), with the numbers in section 3.2. One firm still gets the failures behind both suppliers from two lists (FR-71), and the public answer asks for little |
| The free model allowance is drained by bots or a busy day | Daily limits by cost (QR-38): at most 1,500 units for each visitor, or 15% of Cloudflare's 10,000, and the largest call holds 163. A challenge that asks two companies uses 100 to 145, so Cloudflare's day has room for 70 to 100. Seven IPv4 addresses or three large IPv6 networks could use that up. Then Vaaya and Groq have room for about 25 more (FR-100). No paid plan behind it so no bill, then the visitor's own key or the recording (FR-67) |
| The free model is retired or moved to a paid plan before judging ends | Three other ways to run a challenge that the proxy switches to by itself (FR-100), and a check of the provider's notices on 2, 8 and 15 January |
| Vaaya decides that a public demo isn't what its free allowance is for. Its terms don't allow "sharing" it | It is a backup only. Deleting one secret switches it off at once, and Groq is next |
| A reader takes "holds" as a guarantee | FR-22, FR-26, BR-1 |

## 14. Definition of done

- Every Must has passed its check, with the result recorded in the repo. A Must that was cut is listed in section 13 with its date and reason.
- The checker gives PASS on all six live sites.
- The known-answer set passes on the version that is live.
- Every claim in the video and description matches something the live site does.
- Someone who isn't signed in can open every link on the live sites.
- The results of QR-06 and QR-07 are published with every run, whatever they say.

## 15. What version 2.0 changed

| Finding of the 26 December review | What answers it | Step in the [plan](implementation-plan.md#phase-9-answers-to-the-review) |
|---|---|---|
| The repository, kit and checker can't be opened | QR-40, brought forward | A |
| The kit accepts out-of-date facts. Documents and product disagree | FR-51, QR-44 | A |
| The type check skips the riskiest files. No guide for running a copy | QR-41, QR-43 | A |
| Suppliers that answer can't be found from public files | FR-57, FR-78 | A |
| A supplier can bring a false telecom and get "holds" | BR-2, BR-17, BR-18, FR-27, FR-77, QR-37 | B |
| The simulation has no reference, and incomplete lists aren't measured | QR-01 | B |
| A challenge can start and then run out of allowance. The limit ignores cost | FR-67, QR-38 | B |
| The company behind both suppliers is played down | FR-36 | B |
| A pasted address with a folder asks the wrong site. A company that wasn't asked is shown as asked | FR-18, FR-23 | B |
| Part of a note is dropped, and the need is called met | FR-68, FR-69 | C |
| The second question can go to the wrong company | FR-61 | C |
| The finding isn't on the main card, and the tick stays | FR-62 | C |
| A challenge that is cut short ends with nothing | FR-69 | C |
| AI-written replies look like a company's own words. The card doesn't say who pays | FR-75 | C |
| The agents don't touch the main idea | FR-76 | D |
| With no supplier on board, a firm gets back what it typed, and loses it when the failure changes | FR-34, FR-70 to FR-74 | D |
| The live tests are narrow, and nobody can score them again | QR-06, QR-08 | E |
| No simpler design was compared | QR-07 | E |
| The first screen doesn't say who it's for. The Assistant tab reads like a test tool | FR-01, QR-29 | D |
| Local models are blocked without saying so | FR-44 | D |
| Our agents' own closing words can say that a need is met when the list says it isn't | FR-69 | F |
| The second model, which takes over when the first fails, was never tried again | QR-09 | F |
| We use private parts of the runtime, with no plan for an update | QR-45 | F |
| The simulator has no world where each company knows only its own list, which is where asking further pays off most | QR-01 | F |
| When a site has several assistants, one is asked without saying which | FR-79 | F |
| A challenge's replies show no address or time | FR-23, FR-62 | F |

The last six were missed when this table was first written on 27 December, and were added after all five evaluations were read again the same day.

**What we don't answer.** Nobody outside the project has used it, and all five companies are ours. We ruled out field work, so we say this openly instead (section 11).
