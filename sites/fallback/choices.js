// The companies the page offers for a drill. The set-up form, the assistant and other sites all read them
// here, so they can't offer different ones.

import { CLOUD_X, COMPANIES } from "./companies.js";

export const SUPPLIERS = COMPANIES.slice(0, 3);
export const FAILURES = [
  // Cloud X stands for any cloud provider. "Telecom" could be either of the other two, so it is nobody's name.
  { ...CLOUD_X, alsoCalled: ["cloud", "cloud provider", "cloud service", "cloud company"] },
  ...COMPANIES.slice(3),
]; // FR-03
