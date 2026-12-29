import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import useInternetStatus from '../../hooks/useInternetStatus';
import { primaryColor, whiteColor } from '../../utility/colors';

// a shorter drop is not reported while loading, to avoid flashing
export const OFFLINE_SETTLE_MS = 1000;

// What a list shows instead of rows.
// state: 'loading' | 'error' | 'empty'. Without a connection an error, or a load
// that goes on too long, is shown as "No internet connection"
const ListStateView = ({ state, message, onRetry }) => {
  const [isOnline] = useInternetStatus();
  const [settledOffline, setSettledOffline] = useState(false);

  useEffect(() => {
    if (state !== 'loading' || isOnline) {
      setSettledOffline(false);
      return;
    }
    const timer = setTimeout(() => setSettledOffline(true), OFFLINE_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [state, isOnline]);

  if (state === 'loading' && !settledOffline) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={primaryColor} />
      </View>
    );
  }

  const offline = state === 'loading' || (state === 'error' && !isOnline);

  return (
    <View style={styles.container}>
      <Text style={styles.message}>
        {offline ? 'No internet connection' : message}
      </Text>
      {offline && (
        <Text style={styles.message}>Check your connection and try again.</Text>
      )}
      {state === 'error' && (
        <TouchableOpacity style={styles.button} onPress={onRetry}>
          <Text style={styles.buttonText}>RETRY</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  message: { color: '#555', textAlign: 'center', marginBottom: 8 },
  button: {
    marginTop: 8,
    backgroundColor: primaryColor,
    borderRadius: 6,
    paddingHorizontal: 32,
    paddingVertical: 12,
  },
  buttonText: { color: whiteColor, fontWeight: '700' },
});

export default ListStateView;
