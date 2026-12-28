// The trades that the trial cases are set in. Each one says how its suppliers and the companies behind them
// put their terms. The sentences are only a start: another model rewords them (write-cases.js).

/**
 * What a customer may need beyond an amount and a time. `yes`, `no`, `if` and `contract` are the supplier's
 * sentences, and `behindYes` and `behindNo` those of the company that it depends on.
 * @typedef {{ word: string, need: string, yes: string, no: string, if: string, contract: string, behindYes: string, behindNo: string }} Special
 */

export const TRADES = {
  texts: {
    service: "Login codes by text",
    does: "send",
    amount: { unit: "codes an hour", from: 5, to: 60, step: 1000 },
    behind: [
      { noun: "telecom", for: "text delivery", service: "Business texts", names: "Telecom" },
      { noun: "hosting company", for: "servers", service: "Server hosting", names: "Hosting" },
      { noun: "number checker", for: "checking phone numbers", service: "Phone number checks", names: "Lookup" },
    ],
    special: {
      word: "sender name",
      need: "Our texts must carry our own sender name from the first day.",
      yes: "Customers can use their own sender name from the first day.",
      no: "We can't use a customer's own sender name.",
      if: "We can use your own sender name the same day if our telecom has it registered.",
      contract: "We can use your own sender name the same day if you have signed our standby contract.",
      behindYes: "A new sender name is registered within an hour.",
      behindNo: "Registering a new sender name takes about a week.",
    },
  },
  storage: {
    service: "Chilled storage",
    does: "store",
    amount: { unit: "pallets a day", from: 4, to: 40, step: 10 },
    behind: [
      { noun: "haulier", for: "collection and delivery", service: "Chilled haulage", names: "Haulage" },
      { noun: "power company", for: "electricity", service: "Electricity for business", names: "Power" },
      { noun: "pallet supplier", for: "pallets", service: "Pallet hire", names: "Pallets" },
    ],
    special: {
      word: "frozen",
      need: "Some of our goods are frozen and have to stay frozen.",
      yes: "Our stores take frozen goods as well as chilled ones.",
      no: "We can't take frozen goods.",
      if: "We can take frozen goods if our haulier can carry them.",
      contract: "We can take frozen goods if you have signed our standby contract.",
      behindYes: "All our lorries can carry frozen goods.",
      behindNo: "Our lorries can't carry frozen goods.",
    },
  },
  payments: {
    service: "Card payments for shops",
    does: "take",
    amount: { unit: "payments a minute", from: 5, to: 80, step: 10 },
    behind: [
      { noun: "bank", for: "settling payments", service: "Card settlement", names: "Bank" },
      { noun: "fraud checker", for: "fraud checks", service: "Fraud checks", names: "Checks" },
      { noun: "data centre", for: "servers", service: "Server space", names: "Datacentre" },
    ],
    special: {
      word: "Swiss francs",
      need: "Part of our sales are in Swiss francs.",
      yes: "Customers can take payments in Swiss francs from the first day.",
      no: "We can't take payments in Swiss francs.",
      if: "We can take payments in Swiss francs if our bank settles them.",
      contract: "We can take payments in Swiss francs if you have signed our standby contract.",
      behindYes: "We settle Swiss francs the same day.",
      behindNo: "We can't settle Swiss francs.",
    },
  },
  parcels: {
    service: "Parcel delivery",
    does: "ship",
    amount: { unit: "parcels a day", from: 3, to: 50, step: 100 },
    behind: [
      { noun: "air carrier", for: "flights", service: "Air freight", names: "Air" },
      { noun: "sorting centre", for: "sorting", service: "Parcel sorting", names: "Sorting" },
      { noun: "van hire company", for: "vans", service: "Van hire", names: "Vans" },
    ],
    special: {
      word: "batteries",
      need: "Many of our parcels have batteries in them.",
      yes: "We accept parcels with batteries.",
      no: "We can't accept parcels with batteries.",
      if: "We can accept parcels with batteries if our air carrier flies them.",
      contract: "We can accept parcels with batteries if you have signed our standby contract.",
      behindYes: "We fly batteries on every route.",
      behindNo: "We can't fly batteries.",
    },
  },
  calls: {
    service: "Phone support for other firms",
    does: "get",
    amount: { unit: "calls an hour", from: 4, to: 40, step: 10 },
    behind: [
      { noun: "phone network", for: "phone lines", service: "Business phone lines", names: "Networks" },
      { noun: "staffing agency", for: "extra staff", service: "Temporary staff", names: "Staffing" },
      { noun: "software supplier", for: "the customer record system", service: "Customer records", names: "Software" },
    ],
    special: {
      word: "freephone number",
      need: "Callers must still reach us on our own freephone number.",
      yes: "Customers keep their own freephone number from the first day.",
      no: "We can't answer calls on a customer's own freephone number.",
      if: "We can answer on your own freephone number the same day if our phone network can move it.",
      contract: "We can answer on your own freephone number the same day if you have signed our standby contract.",
      behindYes: "A freephone number moves to us within an hour.",
      behindNo: "Moving a freephone number to us takes about ten days.",
    },
  },
};

/**
 * For the mixed sets (QR-49). The visitor counts in one unit of time and the supplier in another, and the supplier may
 * use another common word for the same thing. `fits` is how many of the shorter unit fit in the longer one.
 */
export const MIXED = {
  texts: { need: "codes a second", offer: "codes an hour", fits: 3600, from: 2, to: 30, other: ["codes", "messages"] },
  storage: { need: "pallets a day", offer: "pallets an hour", fits: 24, from: 40, to: 400, other: null },
  payments: {
    ...{ need: "payments a second", offer: "payments a minute", fits: 60, from: 2, to: 20 },
    other: ["payments", "transactions"],
  },
  parcels: {
    ...{ need: "parcels a day", offer: "parcels an hour", fits: 24, from: 300, to: 5000 },
    other: ["parcels", "packages"],
  },
  calls: { need: "calls a minute", offer: "calls an hour", fits: 60, from: 2, to: 15, other: ["calls", "phone calls"] },
};
/** Other ways to say "if". */
export const IFS = ["if", "provided", "as long as", "once"];

/** Needs that no company's facts say anything about. */
export const NOBODY_KNOWS = [
  { word: "audit report", need: "Before we rely on anyone, we must see their latest audit report." },
  { word: "Switzerland", need: "All our data has to stay in Switzerland." },
  { word: "Portuguese", need: "Our night team only speaks Portuguese, so support has to as well." },
  { word: "insurance", need: "Our insurance only covers suppliers that are insured for 5 million euros." },
];

/** True, and of no use to any need. A company's facts have one or two of them. */
export const BESIDE_THE_POINT = [
  "During an outage we post an update every 30 minutes.",
  "Invoices go out on the first working day of each month.",
  "We have been in business since 2009.",
  "Every customer gets a named contact.",
  "We review our prices once a year.",
];
