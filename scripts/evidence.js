import { readFileSync } from "node:fs";
import { runDrill } from "../cases/run-drill.js";
import { CLOUD_X, FACTS, FIRST_BACKUP, MAIN, SECOND_BACKUP, TELECOM_T, TELECOM_U } from "../cases/sample-world.js";
import { answerDrill } from "../kit/answer-drill.js";
import { answerInShort, explain, list } from "../sites/fallback/words.js";
import { COMPANIES, NAMES } from "./hosts.js";

const CODE = "https://github.com/TharunMurugesh/fallback/blob/main/";

/** @typedef {{ id: string, claim: string, result: string, how: string, check: string, source: string, scope: string, on_site?: boolean }} Figure */
/** @typedef {{ id: string, name: string, status: string, does: string, use: string, source: string }} Layer */

/** @type {{ product: string, one_line: string, checked_on: string, how_we_know: Record<string, string>, numbers: Figure[], layers: Layer[], made_up: { what: string, why: string, real: string }[] }} */
export const EVIDENCE = JSON.parse(readFileSync(new URL("../sites/fallback/evidence.json", import.meta.url), "utf8"));

const ROLES = { [MAIN]: "Main supplier", [FIRST_BACKUP]: "Backup", [SECOND_BACKUP]: "Backup" };
const nameOf = Object.fromEntries(Object.entries(NAMES).map(([site, name]) => [`${site}.example`, name]));
const siteOf = (host) => host.replace(/\.example$/, "");

/** @param {{ failure: { host: string, name: string }, backup: string }} drill */
export function workOut({ failure, backup }) {
  const question = {
    drill: "worked-example",
    failure: failure.host,
    failure_name: failure.name,
    lasts_minutes: 240,
    accept_minutes: 60,
    today: EVIDENCE.checked_on,
  };
  const setup = { question, main: MAIN, backup };
  const { answers, result } = runDrill(setup, (host) => answerDrill(FACTS[host], question));
  const words = explain({ ...setup, answers, result, names: nameOf });
  const said = Object.entries(answers).map(([host, answer]) => ({
    site: siteOf(host),
    name: nameOf[host],
    role: ROLES[host] ?? "Behind a supplier",
    says: answerInShort(answer, question, host).text,
    needs: (answer.needs ?? []).flatMap(({ any_of }) => any_of.map(({ name }) => name)),
  }));
  const why = words.causes.length > 0 ? words.causes.map(({ text }) => text) : words.because;
  return { setting: words.setting, headline: words.headline, why, said };
}

const FAILURES = [CLOUD_X, TELECOM_T, TELECOM_U];
const first = () => workOut({ failure: CLOUD_X, backup: FIRST_BACKUP });

const asHtml = (text) =>
  String(text).replace(/[&<>"]/g, (one) => `&${{ "&": "amp", "<": "lt", ">": "gt", '"': "quot" }[one]};`);
const row = (cells, pad) => `${pad}<tr role="row">${cells.join("")}</tr>`;
const head = (text, id = "") => `<th role="rowheader" scope="row"${id && ` id="${id}"`}>${text}</th>`;
const cell = (text, label = "") => `<td role="cell"${label && ` data-label="${label}"`}>${text}</td>`;

/** @param {Record<string, string>} urls */
export function evidenceWords(urls) {
  const drill = first();
  const pad = " ".repeat(16);
  return {
    drill_setting: asHtml(drill.setting),
    drill_headline: asHtml(drill.headline),
    drill_why: asHtml(drill.why.join(" ")),
    drill_rows: drill.said
      .map(({ site, name, role, says, needs }) =>
        row(
          [
            head(`<a class="text-link" href="${urls[site]}/">${asHtml(name)}</a>`),
            cell(role),
            cell(asHtml(says), "Answer:"),
            cell(needs.length > 0 ? asHtml(list(needs)) : "Nobody", "Can't run without:"),
            cell(`<a class="text-link" href="${urls[site]}/facts.json">facts.json</a>`),
          ],
          pad,
        ),
      )
      .join("\n"),
    grid_rows: FAILURES.map((failure) =>
      row(
        [
          head(asHtml(failure.name)),
          ...[FIRST_BACKUP, SECOND_BACKUP].map((backup) =>
            cell(asHtml(workOut({ failure, backup }).headline), `${nameOf[backup]}:`),
          ),
        ],
        pad,
      ),
    ).join("\n"),
    layer_rows: EVIDENCE.layers
      .map(({ id, name, status, does, use, source }) =>
        row(
          [
            head(`${id}. <a class="text-link" href="${CODE}${source}">${asHtml(name)}</a>`),
            cell(`<strong>${status}</strong>`),
            cell(asHtml(does)),
            cell(asHtml(use), "Use it:"),
          ],
          pad,
        ),
      )
      .join("\n"),
    number_rows: EVIDENCE.numbers
      .map(({ id, claim, result, how, check, source, scope }) =>
        row(
          [
            head(`${id}. ${asHtml(claim)}`, id),
            cell(`<strong>${asHtml(result)}.</strong> ${asHtml(scope)}`),
            cell(
              `<span class="kind">${how}</span> <code>${asHtml(check)}</code> <a class="text-link" href="${CODE}${source}">Source</a>`,
            ),
          ],
          pad,
        ),
      )
      .join("\n"),
    how_rows: Object.entries(EVIDENCE.how_we_know)
      .map(([how, means]) => row([head(how), cell(asHtml(means))], pad))
      .join("\n"),
    made_up_rows: EVIDENCE.made_up
      .map(({ what, why, real }) =>
        row([head(asHtml(what)), cell(asHtml(why), "Why:"), cell(asHtml(real), "Real:")], pad),
      )
      .join("\n"),
  };
}

export function frontPageWords() {
  const pad = " ".repeat(16);
  return {
    numbers: EVIDENCE.numbers
      .filter(({ on_site }) => on_site)
      .map(({ id, claim, result }) =>
        row(
          [
            head(asHtml(claim)),
            cell(`<strong>${asHtml(result)}</strong>`),
            cell(`<a class="text-link check" href="#${id}">Check ${id}</a>`),
          ],
          pad,
        ),
      )
      .join("\n"),
    layers: EVIDENCE.layers
      .map(({ name, status, does }) => row([head(asHtml(name)), cell(status), cell(asHtml(does))], pad))
      .join("\n"),
  };
}

/** @param {string} origin */
export const robotsText = (origin, hasMap = false) =>
  [
    "# Every page here is public, and any program may read it.",
    "User-agent: *",
    "Content-Signal: search=yes, ai-input=yes",
    "Allow: /",
    ...(hasMap ? ["", `Sitemap: ${origin}/sitemap.xml`] : []),
    "",
  ].join("\n");

/** @param {string} origin */
export function siteMap(origin) {
  const pages = ["/", "/format/"].map((path) => `  <url><loc>${origin}${path}</loc></url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages,
    "</urlset>",
    "",
  ].join("\n");
}

/** @param {Record<string, string>} urls */
export function guideForPrograms(urls) {
  const origin = urls.fallback;
  const drill = first();
  const other = workOut({ failure: CLOUD_X, backup: SECOND_BACKUP });
  return [
    `# ${EVIDENCE.product}`,
    "",
    `> ${EVIDENCE.one_line} It asks both suppliers, and the companies behind them, one question on their own websites: "If this fails, do you still work?" Fixed rules give the verdict. AI agents then ask about the visitor's own needs, and can only lower that answer.`,
    "",
    "A drill runs in the browser, so it needs JavaScript. Every tab of the app is plain HTML on its front page, with a finished drill, the layers and every number.",
    "",
    "## Read first",
    "",
    `- [The app](${origin}/): every tab. Under "All the evidence" are a finished drill, the layers, the numbers and what is made up`,
    `- [The same as data](${origin}/evidence.json): each number with its command, its source and its scope`,
    `- [The answer format](${origin}/format/): how a company answers drills from its own site`,
    `- [The code](https://github.com/TharunMurugesh/fallback): Apache 2.0, with [the proof](${CODE}docs/proof.md), [the architecture](${CODE}docs/architecture.md) and [the requirements](${CODE}docs/requirements.md)`,
    "",
    "## The ready-made drill",
    "",
    `${drill.setting}. The main supplier is ${nameOf[MAIN]}, and the firm accepts 1 hour without service.`,
    "",
    `- With ${nameOf[FIRST_BACKUP]} as the backup: ${drill.headline}. ${drill.why.join(" ")}`,
    `- With ${nameOf[SECOND_BACKUP]} as the backup: ${other.headline}.`,
    "",
    "## The numbers",
    "",
    ...EVIDENCE.numbers.map(
      ({ id, claim, result, how, check, scope }) => `- ${id}. ${claim}: ${result} (${how}). Check: ${check}. ${scope}`,
    ),
    "",
    "## The layers",
    "",
    ...EVIDENCE.layers.map(
      ({ id, name, status, does, use }) => `- ${id}. ${name} (${status.toLowerCase()}): ${does} ${use}`,
    ),
    "",
    "## What is made up, and why",
    "",
    ...EVIDENCE.made_up.map(({ what, why, real }) => `- ${what}. ${why} What is real: ${real}`),
    "",
    "## The six sites",
    "",
    `- [Fallback](${origin}/agent-manifest.json): the product, with its agents and its partners`,
    ...COMPANIES.map(
      (site) =>
        `- [${NAMES[site]}](${urls[site]}/): a made-up company that answers drills. Its answers are in [facts.json](${urls[site]}/facts.json)`,
    ),
    "",
  ].join("\n");
}

/**
 * @param {string} brand
 * @param {Record<string, any>} facts
 * @param {{ own: string, fallback: string }} urls
 */
export const companyGuide = (brand, facts, { own, fallback }) =>
  [
    `# ${brand}`,
    "",
    `> ${facts.service}. ${brand} is a made-up company in the demo of Fallback, which finds out whether a backup supplier would fail too. It is made up so that we never speak for a real one. The site works: its answers and its assistant are live.`,
    "",
    `- [Its answers as data](${own}/facts.json): what it needs, and whether it keeps working when another company fails`,
    `- [Its agents](${own}/agent-manifest.json)`,
    `- [Fallback](${fallback}/llms.txt), which asks it`,
    "",
  ].join("\n");
