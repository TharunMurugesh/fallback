// The page's own fetch, kept from before the assistant loads. While our agents work, the page's fetch lets through
// only what they were approved for, and a drill that ran meanwhile said that companies didn't answer when nobody had
// asked them. It is a file of its own because main.js loads it at the start, and ask.js comes later.

export const ownFetch = globalThis.fetch.bind(globalThis);
