// Tests of Phase 5 that aren't written yet. Move each one to a real test file when you build it.

import { test } from "node:test";

test.todo("T5.1 Each reply is pinned word for word with its company's name, and no chat text changes a verdict");
test.todo("T5.2 An open doubt joins the headline, and only the user can close it");
test.todo(
  "T5.3 Outside a challenge the challenger contacts nobody, and it never reaches a company from an earlier drill",
);
test.todo(
  "T5.4 A used-up allowance stops the challenge, offers the recording, and is never shown as a company's words",
);
test.todo(
  "T5.5 A visitor can add, use and delete a key. It goes only to its provider. A refused key gives a clear message",
);
test.todo("T5.6 A finished drill, its note, readings and doubts survive a full-page sign-in");
test.todo("T5.7 The recording plays without a key and is labelled. The build fails if either company's facts changed");
test.todo("T5.8 The assistant explains the result on the page and can't do anything the page's controls can't");
