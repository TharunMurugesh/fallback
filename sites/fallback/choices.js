import { CLOUD_X, COMPANIES } from "./companies.js";

export const SUPPLIERS = COMPANIES.slice(0, 3);
export const FAILURES = [
  { ...CLOUD_X, alsoCalled: ["cloud", "cloud provider", "cloud service", "cloud company"] },
  ...COMPANIES.slice(3),
];
