// @ts-check
// The web addresses of companies that many suppliers share. Two lists rarely write a name the same way: one says
// "AWS", the other "Amazon Web Services EMEA SARL". The same company must get the same address on both, or nobody
// would see that they share it. Our AI model gets most addresses right, but not every time, so code has these.

/** How each name starts, without case, dots or legal endings. */
const STARTS = {
  "aws.amazon.com": ["aws", "amazon web services", "amazon aws"],
  "google.com": ["google"],
  "microsoft.com": ["microsoft", "azure"],
  "cloudflare.com": ["cloudflare"],
  "oracle.com": ["oracle"],
  "ibm.com": ["ibm"],
  "digitalocean.com": ["digitalocean", "digital ocean"],
  "hetzner.com": ["hetzner"],
  "ovhcloud.com": ["ovh", "ovhcloud"],
  "scaleway.com": ["scaleway"],
  "equinix.com": ["equinix"],
  "digitalrealty.com": ["digital realty"],
  "fastly.com": ["fastly"],
  "akamai.com": ["akamai"],
  "vercel.com": ["vercel"],
  "heroku.com": ["heroku"],
  "supabase.com": ["supabase"],
  "planetscale.com": ["planetscale"],
  "mongodb.com": ["mongodb"],
  "clickhouse.com": ["clickhouse"],
  "snowflake.com": ["snowflake"],
  "databricks.com": ["databricks"],
  "datadoghq.com": ["datadog"],
  "elastic.co": ["elasticsearch", "elastic cloud"],
  "twilio.com": ["twilio"],
  "sendgrid.com": ["sendgrid", "twilio sendgrid"],
  "sinch.com": ["sinch"],
  "mailgun.com": ["mailgun"],
  "vonage.com": ["vonage", "nexmo"],
  "postmarkapp.com": ["postmark"],
  "stripe.com": ["stripe"],
  "adyen.com": ["adyen"],
  "paypal.com": ["paypal"],
  "okta.com": ["okta"],
  "auth0.com": ["auth0"],
  "salesforce.com": ["salesforce"],
  "slack.com": ["slack"],
  "zendesk.com": ["zendesk"],
  "openai.com": ["openai"],
};

/** What can fail for suppliers of the visitor's own. The made-up companies only fit the made-up suppliers (FR-89). */
export const REAL_FAILURES = [
  { host: "aws.amazon.com", name: "Amazon Web Services" },
  { host: "microsoft.com", name: "Microsoft Azure" },
  { host: "google.com", name: "Google Cloud" },
  { host: "cloudflare.com", name: "Cloudflare" },
];

const inOrder = (name) =>
  name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The address of a company that many suppliers share, or "". @param {string} name */
export function knownAddress(name) {
  const written = `${inOrder(name)} `;
  let [best, address] = ["", ""];
  for (const [host, starts] of Object.entries(STARTS)) {
    for (const start of starts) {
      if (written.startsWith(`${start} `) && start.length > best.length) [best, address] = [start, host];
    }
  }
  return address;
}
