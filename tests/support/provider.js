// Stands in for an AI provider on the internet, for the tests with a visitor's own key.

import { scriptedModel } from "../../scripts/scripted-model.js";

/**
 * Answers every request to one origin with the scripted model, and keeps what it was sent.
 * @param {import("playwright").Page} page
 * @param {string} origin
 * @param {(request: import("playwright").Request) => object | undefined} [answer] Another answer, for one request.
 */
export async function provider(page, origin, answer) {
  const requests = [];
  const model = scriptedModel();
  await page.route(`${origin}/**`, async (route) => {
    const request = route.request();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    requests.push({ url: request.url(), headers: await request.allHeaders(), body: request.postData() });
    const special = answer?.(request);
    if (special) return route.fulfill({ headers, ...special });
    if (request.method() === "GET") return route.fulfill({ headers, json: { data: [] } }); // Its list of models.
    const input = JSON.parse(request.postData());
    const body = await new Response(await model.run(input.model, input)).text();
    return route.fulfill({ status: 200, headers, contentType: "text/event-stream", body });
  });
  return requests;
}

/** Only the requests that ran a model. */
export const modelCalls = (requests) => requests.filter(({ url }) => url.endsWith("/chat/completions"));

/** Waits until the assistant has loaded, with or without a key. */
export const assistantReady = (page) => page.locator("#assistant-status:empty").waitFor({ state: "attached" });

export async function backToDrill(page) {
  await page.click("#tabs a[href='#drill']");
  await page.locator("#start-challenge:enabled").waitFor();
}

/** Everywhere this browser still holds a key. */
export function holding(page, key) {
  return page.evaluate(
    (text) =>
      [localStorage, sessionStorage]
        .flatMap((storage) => Object.entries({ ...storage }))
        .filter(([, value]) => value.includes(text))
        .map(([name]) => name),
    key,
  );
}
