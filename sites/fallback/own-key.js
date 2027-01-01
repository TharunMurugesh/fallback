import { deleteByokProfile, loadByokStore, loadTabByokSetup, saveTabByokSetup } from "./runtime/byok.js";

export const hasOwnKey = () => loadByokStore().profiles.length > 0 || loadTabByokSetup().key !== "";

export function deleteOwnKey() {
  for (const { id } of loadByokStore().profiles) deleteByokProfile(id);
  saveTabByokSetup(null);
  location.reload();
}
