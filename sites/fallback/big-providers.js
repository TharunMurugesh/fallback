// @ts-check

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

const inOrder = (name) =>
  name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** @param {string} name */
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
