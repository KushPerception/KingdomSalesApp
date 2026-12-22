// Lets a list skip reloading when it regains focus: it reloads only if the app
// has changed server data since it loaded, or the data is getting old.
const MAX_AGE_MS = 2 * 60 * 1000;

let version = 0;

export const markDataChanged = () => {
  version += 1;
};

// take this before requesting, and keep it once the request succeeds
export const snapshot = () => ({ version, at: Date.now() });

export const isStale = loaded =>
  !loaded || loaded.version !== version || Date.now() - loaded.at > MAX_AGE_MS;

// fetch that notes every request which changes data. A failed or timed out one
// counts too, because the server may still have applied it
export const trackedFetch = (url, options) => {
  const changesData = Boolean(options?.method) && options.method !== 'GET' && options.method !== 'HEAD';
  const request = global.fetch(url, options);
  return changesData ? request.finally(markDataChanged) : request;
};
