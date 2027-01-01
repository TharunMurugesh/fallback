const REVIEWED_ON = "2026-12-20";

const RESTART_MINUTES = 20;

const CLOUD = { host: "cloud-x.example", name: "Cloud X" };

const MAIL_NETWORKS = [
  { host: "farrowmail.example", name: "Farrow Mail" },
  { host: "postline.example", name: "Postline" },
];

const DECLINED_HOSTS = ["paylane.example"];

const COMMITMENT = {
  applies_to: { service: "Delivery notices by email", plan: "All" },
  basis: { type: "statement" },
  reviewed_on: REVIEWED_ON,
  hosting: "listed",
  needs: [
    { for: "hosting", any_of: [CLOUD] },
    { for: "mail delivery", any_of: MAIL_NETWORKS, switch_minutes: 5 },
  ],
};

export function answerDrill({ drill, failure, lasts_minutes }) {
  const reply = {
    format: "fallback-answer/1",
    question: { drill, failure, lasts_minutes },
  };
  const host = failure.trim().toLowerCase().replace(/\.$/, "");

  if (DECLINED_HOSTS.includes(host)) {
    return { ...reply, answer: "declined" };
  }
  if (host === CLOUD.host) {
    return {
      ...reply,
      answer: "recovers",
      note: "Notices stop while Cloud X is down, and start again 20 minutes after it is back.",
      ...COMMITMENT,
      back_after_minutes: lasts_minutes + RESTART_MINUTES,
    };
  }
  if (MAIL_NETWORKS.some((network) => network.host === host)) {
    return { ...reply, answer: "works", ...COMMITMENT };
  }
  return { ...reply, answer: "unknown" };
}
