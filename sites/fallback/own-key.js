// The visitor's own AI key, which the runtime keeps in this browser: whether there is one, and how it goes.

import { deleteByokProfile, loadByokStore, loadTabByokSetup, saveTabByokSetup } from "./runtime/byok.js";

export const hasOwnKey = () => loadByokStore().profiles.length > 0 || loadTabByokSetup().key !== "";

/** Deletes every saved key, and this tab's. The runtime also holds it in memory, so the page has to load again. */
export function deleteOwnKey() {
  for (const { id } of loadByokStore().profiles) deleteByokProfile(id);
  saveTabByokSetup(null);
  location.reload();
}
