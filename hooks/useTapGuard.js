import { useRef } from 'react';

const MIN_GAP_MS = 1000;

// Ignores repeat taps. If onPress returns a promise, taps stay blocked until it
// settles; in every case for at least MIN_GAP_MS.
const useTapGuard = onPress => {
  const busy = useRef(false);

  return async (...args) => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    const startedAt = Date.now();
    try {
      await onPress?.(...args);
    } catch (e) {
      console.log(e);
    } finally {
      setTimeout(() => {
        busy.current = false;
      }, Math.max(0, MIN_GAP_MS - (Date.now() - startedAt)));
    }
  };
};

export default useTapGuard;
