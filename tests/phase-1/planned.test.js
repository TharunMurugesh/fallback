// Tests of Phase 1 that aren't written yet. Move each one to a real test file when you build it.

import { test } from "node:test";

test.todo("T1.1 Each of the five companies answers the same question from its own origin and its own files");
test.todo("T1.2 Each kind of answer fits the published schema, and says what it covers, what it is based on, its date and where it runs");
test.todo("T1.3 A site that hangs becomes \"no answer\" after 20 seconds. One without the format is told apart from one that is down");
test.todo("T1.4 A host that wasn't approved is refused. A redirect, or a manifest that points to another host, is never followed");
test.todo("T1.5 An answer that is over 8 KB, malformed or for another question is rejected with the reason");
test.todo("T1.6 The build fills in every host, fails if one is left, and accepts .localhost only in a local build");
