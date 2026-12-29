import { useEffect, useRef } from 'react';
import useInternetStatus from './useInternetStatus';

// Calls reload once when the connection comes back after a failed load.
// Returns whether there is a connection
const useRetryOnReconnect = (hasError, reload) => {
  const [isOnline] = useInternetStatus();
  const wasOffline = useRef(false);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    if (!isOnline) {
      wasOffline.current = true;
    } else if (wasOffline.current) {
      wasOffline.current = false;
      if (hasError) {
        reloadRef.current();
      }
    }
  }, [isOnline, hasError]);

  return isOnline;
};

export default useRetryOnReconnect;
