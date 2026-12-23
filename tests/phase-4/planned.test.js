// Tests of Phase 4 that aren't written yet. Move each one to a real test file when you build it.

import { test } from "node:test";

test.todo('T4.1 From opening the site, three clicks reach "Don\'t count on this backup"');
test.todo(
  "T4.2 A card shows each company's name, host and the full question. An unticked company is never contacted. Nothing sent names the firm or another supplier",
);
test.todo(
  "T4.3 No verdict shows until everyone has answered or run out of time. A reply from an earlier run is dropped",
);
test.todo(
  "T4.4 The user can choose every setting from at least three failures, change one and run again without entering the rest",
);
test.todo("T4.5 A second backup is compared side by side, and only new companies are asked");
test.todo(
  "T4.6 Each verdict names its failure, reason, companies and limits, says it isn't a test, and shows every warning and condition",
);
test.todo("T4.7 A hostile supplier's text shows as plain text, runs nothing and changes no other answer");
test.todo("T4.8 With the runtime blocked, the drill and its explanations still work");
