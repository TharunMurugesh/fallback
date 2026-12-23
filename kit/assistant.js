// Starts this company's assistant on its own page. Visitors without a key use the free model.

import { boot } from "./runtime/index.js";

const status = document.querySelector("#assistant-status");
try {
  await boot("#assistant");
  status.remove();
} catch (error) {
  console.error(error);
  status.textContent = "The assistant couldn't load. The rest of this page still works.";
}
