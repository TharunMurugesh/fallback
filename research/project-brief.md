# Fallback: project brief

*Will your backup fail too?*

Date: 2026-12-23. This document stands on its own. Nothing is built yet.

Labels: **(vendor)** means the source sells a product in this area. **(proposed)** means our idea, not yet designed or tested.

## 1. Summary
- **Problem:** companies pay for a backup supplier without knowing which failures would take down both suppliers at once.
- **Product:** a site where a firm picks a failure, asks its main supplier and its backup the same "what if", and sees whether the backup holds. Each supplier answers from its own website.
- **Ecosystem:** an open answer format and a kit that let any supplier join, so the network can grow without us.
- **Closest competitor:** Risk Ledger. It maps shared suppliers and has already written about backups that aren't independent.
- **Biggest unknown:** whether real suppliers would let a site answer these questions.
- **Deadline:** 11 January 2027, 16:00 UTC (21:30 IST).

## 2. Problem
> Companies pay for a backup supplier in case the main one fails, but they don't know which failures would take down both at once. They often find out during a real outage, when it's too late to fix.

**Example (made up).** A bank sends login OTPs through Supplier A and keeps Supplier B as a backup. They use different clouds but the same telecom company.

| What goes down | Supplier A (Cloud X, Telecom T) | Supplier B (Cloud Y, Telecom T) | Does the backup hold? |
|---|---|---|---|
| Cloud X | Stops | Keeps working | Yes |
| Telecom T | Stops | Stops | No |

A backup is never simply safe. It is safe against a particular failure. That is why the site asks about one scenario at a time.

**Who it is for**
- **Main user:** the head of operational resilience at a mid-sized bank or insurer.
- **Second user:** the supplier's team that answers customers' resilience questions.
- **Later:** any company with a main and a backup supplier.

## 3. Evidence
| Fact | Source |
|---|---|
| 29% of the 3,383 major IT incidents reported by EU financial firms in 2025 came from a failure at an outside provider. This covers all provider failures, not only shared backups | [EU supervisors' report](https://eba.europa.eu/sites/default/files/2026-06/29b60c21-4ff3-4e1e-9308-7c8225d5cc01/ESAs%202025%20report%20on%20major%20ICT-related%20incidents.pdf) |
| On 8 October 2026, 38 of the largest UK banks and market operators rehearsed a global cloud outage | [Bank of England](https://www.bankofengland.co.uk/news/2026/october/cmorg-holds-sector-wide-cloud-outage-simulation-exercise) |
| Outside providers "have historically been reluctant to divulge details of their resilience capabilities" | [SIFMA, 2026 update](https://www.sifma.org/wp-content/uploads/2025/04/Third-Party-Resilience_Increasing-Transparency-2026-Update.pdf) |
| Suppliers complain of "multiple requests in varying formats" | [CMORG guide, 2024](https://cmorg.org.uk/artefact/collaborative-scenario-testing-third-parties-effective-practices) |
| In our quick check of large suppliers, none was found to publish four of the five facts we looked for. One search each, so "not found" is not proof | Our own check, 23 December 2026: Okta, Zendesk, Atlassian, Snowflake, Twilio, Datadog, ServiceNow, Salesforce, DocuSign, Stripe and Adyen. The facts: what fails if a region is lost, whether it depends on the plan, last tested result, what the fallback relies on, how soon customers are told |

**Real cases**
- **[incident.io](https://incident.io/blog/service-disruption-october-20th-2025), October 2025.** It runs on Google Cloud, but suppliers it relied on ran on Amazon, so an Amazon outage still hit it. "Regrettably, we hadn't noticed it either."
- **[Interac](https://www.interac.ca/en/content/news/interac-statement-on-rogers-outage/), Canada, July 2022.** The Rogers outage took down services of the national payment network. It then added a second carrier.
- **[A public testing programme](https://riskledger.com/resources/concentration-risk-101), no name given (vendor).** The main and backup suppliers of a critical reagent relied on the same company. Mapping found it before any failure.

We have no named case of a main and a backup supplier failing together. Don't imply one.

## 4. Competitors
| Who | What they do | What we didn't find |
|---|---|---|
| **Risk Ledger (closest)** | Suppliers declare their own suppliers on a shared map. Clients can question them there. Has an article titled [Are Our Backup Suppliers Actually Independent?](https://riskledger.com/resources/are-our-backup-suppliers-actually-independent) | Suppliers answering a "what if". Judging the impact "stays your judgement" |
| [Fusion](https://www.fusionrm.com/platform/scenario-testing/) | Simulates thousands of versions of a failure on the client's own data | Vendors answering the scenario |
| [Archer](https://community.archerirm.com/hc/en-us/articles/52147692117395-New-Operational-Resilience-Updates-Help-Organizations-Enforce-Third-Party-Resilience) | Sends vendors a scored resilience questionnaire | Questions about one specific scenario |
| [Bitsight](https://bitsight.com/guides/fourth-party-concentration-risk-mapping-2026), Black Kite | Map shared suppliers from the outside | Proof of failover. Bitsight says vendors must supply it |
| [WTW](https://www.wtwco.com/en-us/insights/2025/09/enabling-joint-scenario-testing-between-third-parties-and-clients), [ScenX](https://scenx.ai/scenarios/third-party-outage) | Exercises that suppliers can join | A comparison of main and backup supplier |
| [Botminds](https://www.botminds.ai/solutions/operational-resilience-management/operational-resilience-automation) | AI agents that trace suppliers' suppliers from the bank's own documents | Suppliers answering. It says "Suppliers that share nothing stay opaque" |
| Interos, CyberCube, Parametrix | Model disruption from the outside | Suppliers answering |

**Limits of this check:** public pages only, no product demos. ServiceNow and Riskonnect were seen only in search results. Nothing conclusive on Exiger or SecurityScorecard.

**Rival entries:** the hackathon's list has 273 sites, and a keyword search found no supplier drill. The nearest are Lot Trace Chain (traces factory lots through suppliers), Upstream (is a provider down now) and Sketch Desk (finds single points of failure in a drawing). The Devpost gallery is not published yet.

## 5. What we do differently
1. **One question to both suppliers.** The page compares the two answers.
2. **Each supplier answers for itself,** from its own site and under its own rules. It can refuse.
3. **No shared platform.** Joining means adding files to your own site.
4. **A verdict for one failure:** "backup holds", "backup fails too" or "not known", with the reason and who said it.

**Safe to say:** "We found no product that combines these."

**Don't say:**
- that nobody simulates supplier outages (Fusion does)
- that we discovered backups can share a weak point (Risk Ledger wrote about it)
- that this is a test. It is a rehearsal on paper, based on what suppliers say

## 6. What makes it an ecosystem
One website that talks to three sites we also built is still one app. It becomes an ecosystem when someone we've never met can join without asking us. That needs five parts (all proposed):

| Part | What it does | Who can build on it |
|---|---|---|
| **1. Open answer format** | A published, versioned description of a drill question and its answer | Anyone |
| **2. Answer Kit** | Open-source files that let a supplier's site answer drills, including "we won't say" | Suppliers |
| **3. Checker** | Tells a supplier whether its answers are valid before it goes live | Suppliers |
| **4. Drill site** | Runs the drill and gives the verdict. It is the first user of the format, not its owner | Firms |
| **5. Ways to be found** | Paste any supplier's address; later, a listing in the [NANDA Index](https://nandaindex.org/) | Everyone |

**Why each side would join**
- **Firms** get an answer before an outage.
- **Suppliers** answer once instead of filling in many forms. If they share too little, the CMORG guide says firms "may be forced to adopt a precautionary approach" and judge that the supplier can't show it recovers in time.
- **Suppliers' own suppliers** are asked once through the same format.

**The hard part:** a network with no suppliers is useless to firms, and the reverse. The supplier self-check below gives a supplier value even when no customer has joined.

**Proof to aim for:** one supplier site built by someone else, using only the kit's README. That is stronger evidence than any extra feature.

## 7. Features
**Tier 1: core. Must work perfectly.**
1. Pick a main supplier, a backup, a failure and how long it lasts.
2. Both suppliers, and the company they share, answer from their own addresses.
3. Verdict with the reason and the source of each answer.
4. Change the failure or a supplier's setup and run it again. Without this, the demo only finds a fault we planted.

**Tier 2: ecosystem. Build next, in this order.**

| Add-on | Why | Effort |
|---|---|---|
| Open answer format and Answer Kit | Lets others join. Counts towards Potential Impact as a shared tool | Medium |
| Bring your own supplier: paste an address | Proves the network is open | Medium |
| Supplier self-check | Useful to a supplier on its own | Low |
| Checker for the kit | Stops broken answers | Low to medium |

**Tier 3: only if tiers 1 and 2 are finished.**

| Add-on | Why | Effort |
|---|---|---|
| Swap the weak backup and rerun | Finds and fixes the problem in one sitting | Low |
| Gap report: who answered, who refused, what to ask next | Something to take to a meeting | Low |
| Time until you'd be told, added up along the chain | Shows the hidden delay | Low |
| Scenario pack: cloud, telecom, sign-in, supplier closes | Others can add their own | Low to medium |
| NANDA Index listing | Helps others find suppliers. The listing process is not checked yet | Not known |

**After the hackathon:** private answers for known customers (needs a real login), dated test evidence, other industries.

**Leave out:** round-the-clock monitoring (agents stop when the tab closes), trust scores and signed receipts (the site list is full of them), and agents that speak for real companies.

## 8. Protocol limits
Checked in the challenge repo's `linking.md`.

| Limit | What it means for us |
|---|---|
| 4 partner calls per message, 1 per partner network, shared by the whole chain | Main, backup and one shared company use 3. If both suppliers call the shared company, the second call is refused. The drill page should ask it once |
| 90 seconds per message, not counting consent time | Keep answers short |
| No timeout on a partner's files | A supplier site that hangs leaves the chat waiting. Plan for it |
| The consent card shows the first 140 characters | Keep the question shorter than that |
| A new site needs the visitor's consent | "Paste an address" still shows a card |
| A supplier shares answers with listed sites, or with everyone (`"*"`) | Open joining needs `"*"`, so shared answers must be safe to make public |
| Each supplier sees which site is asking | We can't hide that a firm uses a supplier. Say so |
| Partner instructions are public | Never put private rules in them |

## 9. Risks
| Risk | Response |
|---|---|
| Suppliers won't answer | Ask three people who do this job. Treat a refusal as a result |
| Suppliers give wrong answers | Label each answer as a promise, a dated test result or a refusal |
| It looks like a questionnaire | Lead with the verdict and the rerun, not the form |
| The demo looks rigged | Let the judge change the setup |
| Public answers help attackers | Share what stops and for how long, not system details |
| Too much scope | Don't start tier 2 until tier 1 works |
| It upsets a partner (AWS) | Made-up companies only, and no AWS outage as the headline |

## 10. Possible impact
None of this is proven.
- **Firms** find a weak backup before an outage.
- **Suppliers** answer once, in one format.
- **Smaller firms** get a basic version of an exercise the largest firms already run.
- **Builders** reuse the format and kit.

**How to measure it:** suppliers that join without our help, time for a new supplier to join, and how often the verdict is right on made-up supplier chains with a known answer.

## 11. Fit with the judging criteria
All four count equally. Ties are broken in this order.

| Criterion | Our case | Weak spot |
|---|---|---|
| Technological Implementation | Several independent sites are needed, which is what the spec is for | Call limits and slow partners |
| Design | One story, one verdict | Too many add-ons |
| Potential Impact | Specific user, official evidence, shareable kit | No real supplier or bank has said they would use it |
| Quality of the Idea | No similar entry found on the list | Overclaiming against Risk Ledger |

Our own score is 73.5 out of 100, against 68.0 for the next idea. That compares our ideas with each other. It does not predict a win.

## 12. Plan to 11 January
| Dates | Work | Done when |
|---|---|---|
| 24-26 Dec | Design the answer format. Contact three people. Rough build with two suppliers and one shared company | The shared failure shows up within the call limits |
| 27 Dec - 1 Jan | Tier 1 | A stranger can run and change a drill without help |
| 2-5 Jan | Tier 2 | Someone else adds a supplier using only the README |
| 6-8 Jan | Testing, accessibility, conformance check. Tier 3 only if there is time | `check_site.mjs` passes on every site |
| 9-10 Jan | Video under 2 minutes in your own voice, screenshots, Devpost text | Draft saved on Devpost |
| 11 Jan | Submit well before 21:30 IST | Submitted |

Every site must stay up and free until 19 January, 06:30 IST.

**Stop and rethink if** all three people say a supplier would never answer, or the rough build can't show the shared failure within the limits.

## 13. Open decisions
1. What fields does a supplier's answer need? It must cover "stops", "switches in 30 minutes" and "won't say".
2. Who works out the verdict: plain code or the model? What happens when an answer is missing or contradicts another?
3. How does the page know that A and B mean the same telecom company when they may name it differently?
4. How does an answer show its age, and when is it too old to trust?

**Decided:** the project is called Fallback (23 December 2026). Its parts are Fallback (drill site), Fallback Kit, Fallback Format and Fallback Check (proposed names).
