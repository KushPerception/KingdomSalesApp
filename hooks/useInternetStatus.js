import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { mainUrl } from '../utility/ApiHelpers/StagingApis';

const REQUEST_TIMEOUT_MS = 8000;

// One status shared by every screen. NetInfo hands its last saved value to each
// new listener, so subscribing per screen could bring back a stale "offline"
// after "try again" had already confirmed the connection.
let isOnline = true;
let isSubscribed = false;
const screens = new Set();

export const setInternetStatus = value => {
  isOnline = value;
  screens.forEach(update => update(value));
};

// The phone's network status can be out of date, so when it says "offline" ask
// the server. Any response, whatever its status code, means we are online.
// A failed check changes nothing.
export const recheckConnection = async () => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const state = await NetInfo.refresh();
    if (!state.isConnected) {
      await fetch(mainUrl, { method: 'HEAD', signal: controller.signal });
    }
    setInternetStatus(true);
    return true;
  } catch (e) {
    return false;
  } finally {
    clearTimeout(timeout);
  }
};

const useInternetStatus = () => {
  const [status, setStatus] = useState(isOnline);

  useEffect(() => {
    screens.add(setStatus);
    if (!isSubscribed) {
      isSubscribed = true;
      // null means "not known yet", which is not treated as offline
      NetInfo.addEventListener(state =>
        setInternetStatus(state.isConnected !== false),
      );
      // driver screens have no popup, so also check on return to the app
      AppState.addEventListener('change', appState => {
        if (appState === 'active' && !isOnline) {
          recheckConnection();
        }
      });
    }
    setStatus(isOnline);
    return () => {
      screens.delete(setStatus);
    };
  }, []);

  return [status, setInternetStatus];
};

export default useInternetStatus;
