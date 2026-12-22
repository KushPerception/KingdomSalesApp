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

// true if the server answers at all, whatever the status code
const canReachServer = async () => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    await fetch(mainUrl, { method: 'HEAD', signal: controller.signal });
    return true;
  } catch (e) {
    return false;
  } finally {
    clearTimeout(timeout);
  }
};

// The phone's network status can be out of date, so when it says "offline" ask
// the server. A failed check changes nothing.
export const recheckConnection = async () => {
  try {
    const state = await NetInfo.refresh();
    if (!state.isConnected && !(await canReachServer())) {
      return false;
    }
    setInternetStatus(true);
    return true;
  } catch (e) {
    return false;
  }
};

// counts network changes, so a slow check cannot overwrite newer news
let latestChange = 0;

// Do not call recheckConnection from here: NetInfo.refresh() notifies this
// listener again, which would loop.
const onNetworkChange = async state => {
  const change = ++latestChange;
  // null means "not known yet", which is not treated as offline
  if (state.isConnected !== false) {
    setInternetStatus(true);
    return;
  }
  const reachable = await canReachServer();
  if (change === latestChange) {
    setInternetStatus(reachable);
  }
};

const useInternetStatus = () => {
  const [status, setStatus] = useState(isOnline);

  useEffect(() => {
    screens.add(setStatus);
    if (!isSubscribed) {
      isSubscribed = true;
      NetInfo.addEventListener(onNetworkChange);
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
