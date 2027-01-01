# Fallback: problem statement

Final, 2026-12-23. The example was changed the same day to match the demo. On 27 December "often" became "may", because we have no count of how often it happens.

> Companies pay for a backup supplier in case the main one fails, but they don't know which failures would take down both at once. They may find out only during a real outage, when it's too late to fix.

**One line, for the video or tagline:** Will your backup fail too? Find out before the outage.

**With the example, for the Devpost description:**

> A bank uses two suppliers to send login OTPs, so that if one fails, the other takes over. Then the cloud that runs the main supplier fails. The backup says it will keep working. But its telecom runs on the cloud that failed, and nobody asked the telecom. Both stop, and customers who need an OTP can't log in. The bank had a backup on paper, but not in practice.

The bank is a made-up example; say so in the submission.

**Who has it, what the law asks, and what it can cost** (added on 1 January 2027):

> The person who answers for resilience at a bank has this problem. EU law tells the bank to weigh the risk of depending on the same or closely connected providers, and to record who is behind its critical suppliers. India's rules ask for a similar inventory, but they don't cover text-message suppliers, so there the duty applies to a bank's other IT suppliers. An outage is expensive: 57% of data centre operators in one survey said that their last major one cost more than $100,000.

The sources are in [section 3 of the requirements](requirements.md#3-evidence). The survey is the Uptime Institute's, and it doesn't count failed backups. We found no count of how often a backup shares a company with the main supplier, so we made a small one on 1 January 2027. Of 105 possible pairs among 15 suppliers of text messages and login codes, 37 name the same host on their public lists. [What it covers, and what it doesn't](proof.md#potential-impact).
