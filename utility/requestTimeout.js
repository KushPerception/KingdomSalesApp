// Gives every fetch in the app a time limit, so a weak connection ends in an
// error the screen can handle instead of a spinner that never stops. Imported
// once, from index.js.

export const READ_TIMEOUT_MS = 30000;
// saving gets longer: giving up on a request the server is still working on
// invites the user to send it twice
export const WRITE_TIMEOUT_MS = 60000;

export const withTimeout = baseFetch => async (input, init = {}) => {
  // a request that brings its own signal manages its own time limit
  if (init.signal) {
    return baseFetch(input, init);
  }
  const method = (init.method || 'GET').toUpperCase();
  const limit =
    method === 'GET' || method === 'HEAD' ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, limit);
  try {
    // resolves once the whole body has arrived, so the limit covers that too
    return await baseFetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut) {
      throw new Error(
        'The request timed out. Please check your connection and try again.',
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

global.fetch = withTimeout(global.fetch);
