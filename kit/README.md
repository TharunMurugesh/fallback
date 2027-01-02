# Answer drills on your own site

A drill asks one question: "If this company fails for this long, do you still work?" This kit lets your site answer it. You write down what you know in one file, `facts.json`. You don't change any code.

**Why be the first?** We can't promise you customers: no real supplier has joined yet. You gain most as a smaller supplier that wants to be someone's backup. A firm that compares two of them sees one that answers, with its telecom's word behind it, and one that says nothing. The same answers also work for every customer who asks, and you may say "won't say" to any question.

You need [Node.js 26](https://nodejs.org), somewhere to put static files, and a copy of this repository:

```sh
git clone https://github.com/TharunMurugesh/fallback.git
cd fallback
```

## 1. Write your facts

Copy [facts.example.json](facts.example.json) to a new file, such as `my-facts.json`, and change every line in it.

| Field            | What to write                                                                                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `service`        | What you sell, in a few words                                                                                                                                    |
| `plan`           | The plan these answers cover. `"All"` covers every plan                                                                                                          |
| `hosting`        | `"own"` if it runs on your own servers. `"listed"` if the company it runs on is in `needs`                                                                       |
| `basis`          | `{ "type": "statement" }`, or `{ "type": "test", "tested_on": "2026-11-20" }` if you tried it for real                                                           |
| `reviewed_on`    | The day a person last checked these answers. After a year they stop counting                                                                                     |
| `needs`          | Every outside company your service can't run without. Companies that can stand in for each other go in one `any_of`, with `switch_minutes` for how long it takes |
| `needs_left_out` | Optional. `true` when `needs` doesn't name every company you can't run without: see below                                                                        |
| `answers`        | One entry for each company you have an answer about, by its web address in small letters, such as `cloud.example`, without `https://`                            |
| `serves`         | Optional. Web addresses of customers that agreed to be named, 50 at most. If one of them lists you, the page can say that both sites confirm it                  |
| `agent_facts`    | Optional. Short facts your assistant may tell people, one in each line                                                                                           |
| `on_request`     | Optional. Facts that only your assistant gives, to people who ask. They aren't on your page or in the published `facts.json`, but they aren't secret: see below  |

Each answer is one of these:

| Write                                                | When                                                       |
| ---------------------------------------------------- | ---------------------------------------------------------- |
| `{ "answer": "works" }`                              | You keep working                                           |
| `{ "answer": "stops" }`                              | You stop, and can't say for how long                       |
| `{ "answer": "recovers", "restart_minutes": 10 }`    | You stop, and are back 10 minutes after the failure ends   |
| `{ "answer": "recovers", "back_after_minutes": 45 }` | You stop, and are back 45 minutes after the failure starts |
| `{ "answer": "unknown" }`                            | You don't know                                             |
| `{ "answer": "declined" }`                           | You won't say                                              |

Any company you leave out gets "doesn't know". Nothing is ever guessed as "works".

**A list has six groups at most.** If you need more, or can't name one of them in public, list the most important ones and add `"needs_left_out": true`. You still take part, and the page says that your list isn't complete. No drill then ends in good news about you as a supplier, because a company you left out could be the one that fails. Bad news on the list still counts.

**Everything in this file is public.** Write what you would put in a contract. That goes for `on_request` too: anyone can download the file with your assistant's instructions, as with every file of a static site. Use it for terms you would tell any customer who asks, but wouldn't put on your front page.

| Publish                                 | Leave out                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------ |
| What stops when that company fails      | Which company you normally use, when several can stand in for each other                   |
| For how long                            | A company that a contract or your lawyers don't let you name. Use `needs_left_out` instead |
| Whose word it is: yours, or a test's    | Locations, software versions and contact names                                             |
| The few companies you can't run without | Spare capacity, maintenance times, customer names, and anything else an attacker could use |

The same goes for `agent_facts`: "New customers can send 10,000 codes an hour" is a term of sale, and fine. "We have 40% spare capacity" isn't. If another company carries out your service, say whether your amount is already set aside there: "The 10,000 codes an hour that we offer are already set aside for us at our telecom." Without that, a challenge can't add your amount to theirs, and the need stays open.

Your page shows these facts in words, with your own look if you want one: see [below](#your-own-look).

## 2. Build your site

In the repository's folder:

```sh
npm ci
npm run supplier -- "Your company" my-facts.json my-site
```

It checks every answer with the same code Fallback uses, and shows what you would say to each failure. If an answer can't be used, or was last reviewed over a year ago, it says why and how to fix it, and builds nothing.

## 3. Put it online

Upload the folder `my-site` to any static host, at the root of its web address and over `https`. The site must send the headers in its `_headers` file. Cloudflare Pages and Netlify do that by themselves.

To change an answer later, edit your facts, build into a new folder and upload again.

### If you already have a website

**The easy way is an address of its own,** such as `drills.your-company.example`. Upload `my-site` there as it is. Nothing on your main site changes. Fallback sees each address as a separate company, so give customers that exact address, and ask other companies to list you under it. An answer at `drills.your-company.example` says nothing about `your-company.example`.

**To use your main address,** the files have to be at its root. Copy everything from `my-site` except what would replace your own pages:

| Files                                                                                                         | What to do                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`, `404.html`, `company.css`, `brand.css`, `tm-ui/`                                                | Leave out. Your own pages stay                                                                                                                                                                                                                                                                            |
| `agent-manifest.json`, `facts.json`, `answer-drill.js`, `bridge/`, `runtime/`                                 | Copy. They answer the drills                                                                                                                                                                                                                                                                              |
| `.well-known/`                                                                                                | Add these files to your own folder of that name, if you have one                                                                                                                                                                                                                                          |
| `links.json`, `agent-mcp.json`, `assistant.js`, `site-actions.js`, and the two files named after your company | Copy. They belong to your assistant. If your site already has a file with one of these names, use the first way                                                                                                                                                                                           |
| `_headers`                                                                                                    | Don't copy it over your own. Add the rules for `/bridge/*`, `/bridge/action-bridge*` and `/runtime/sandbox-worker.js`, and send `Access-Control-Allow-Origin: *` with `agent-manifest.json`, `facts.json` and `.well-known/`. Its first rule is for the kit's own pages, and could block scripts on yours |

If your site sends `X-Frame-Options` or `frame-ancestors` on every page, take it away for `/bridge/*` only. Fallback opens that page in a hidden frame.

A test follows this table on an ordinary website with its own script and frame rule, in the `_headers` format. We haven't tried it on a company's real website, or with the settings of other web servers.

## 4. Check it

Open [the check on our page](https://fallback-drill.pages.dev/format/#check), type your address, and name the companies you have answers about. It asks your live site what a visitor's drill would ask. For each answer that can't be used, it says why and how to fix it.

To check by itself after every upload, use the command. It asks the same questions, and exits with an error code when something is wrong. It also catches a review date that comes from a clock, which the page can't:

```sh
npx playwright install chromium    # once, unless you have Chrome or Edge
node checker/check.mjs https://your-site.example cloud.example telecom.example
```

Then try it for real: on [Fallback](https://fallback-drill.pages.dev), choose "Another supplier" and paste your address.

## Your own look

Your site works as it is. To change its look, edit `brand.css` in the folder you built, before you upload it. The colours and the page width you can set are listed at the top of `company.css`. For a dark page, write your colours under `:root[data-theme="dark"]`, and set `data-theme="dark"` at the top of `index.html` and `404.html`. The fonts, panes and buttons come from `tm-ui/`. Keep text easy to read: a contrast of at least 4.5 to 1.

## What you get

- **Exact answers**, from `bridge/`. No AI model is involved, so the same question always gets the same answer.
- **The open format.** Its [guide](https://fallback-drill.pages.dev/format/) covers every field, also for a site that you build without this kit.
- **A public label.** Your `agent-manifest.json` says that you answer drills, in which format, and where your facts are. So a program can find you without asking us.
- **An assistant** on your page, which knows only your facts and what you added under `on_request`. Visitors use their own key with it, unless you pay for a model.
