// Tests of Phase 3 that aren't written yet. Move each one to a real test file when you build it.

import { test } from "node:test";

test.todo("T3.1 The proxy refuses other origins, other models and large requests, and never forwards a visitor's key");
test.todo(
  'T3.2 The proxy counts calls for each visitor, says if 16 are left, marks its "used up" reply, and tries the second model once if the first fails',
);
test.todo("T3.3 The guard blocks a host that wasn't approved, and stops at 16 model calls or 90 seconds");
test.todo("T3.4 With a scripted model, the challenger asks the backup, then its telecom, each after its own card");
