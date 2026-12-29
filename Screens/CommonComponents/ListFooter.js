import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { primaryColor } from '../../utility/colors';

// End of a paged list: the next page loading, or a way to ask for it again
const ListFooter = ({ loading, failed, onRetry }) => {
  if (loading) {
    return <ActivityIndicator style={styles.box} color={primaryColor} />;
  }
  if (!failed) {
    return null;
  }
  return (
    <View style={styles.box}>
      <Text style={styles.message}>Couldn't load more.</Text>
      <TouchableOpacity onPress={onRetry} hitSlop={12}>
        <Text style={styles.retry}>Retry</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  box: { alignItems: 'center', paddingVertical: 16 },
  message: { color: '#555', textAlign: 'center', marginBottom: 8 },
  retry: { color: primaryColor, fontWeight: '700', fontSize: 16 },
});

export default ListFooter;
