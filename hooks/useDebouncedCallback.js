import { useEffect, useRef } from 'react';

// Returns [run, cancel]. run(fn) calls fn once no newer run() has arrived for
// the given delay.
const useDebouncedCallback = (delayMs = 400) => {
  const timer = useRef(null);
  const cancel = () => clearTimeout(timer.current);
  const run = fn => {
    cancel();
    timer.current = setTimeout(fn, delayMs);
  };

  useEffect(() => cancel, []);

  return [run, cancel];
};

export default useDebouncedCallback;
