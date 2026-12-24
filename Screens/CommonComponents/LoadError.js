import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { primaryColor, whiteColor } from '../../utility/colors';

// Shown when data did not load, so that a failure is not taken for an empty list
// and nothing blank or half filled can be saved over a record
// inline: sized to its content, for use inside a dropdown
const LoadError = ({ onRetry, inline }) => (
  <View style={[styles.container, inline && styles.inline]}>
    <Text style={styles.message}>
      Could not load. Please check your connection and try again.
    </Text>
    <TouchableOpacity style={styles.button} onPress={onRetry}>
      <Text style={styles.buttonText}>RETRY</Text>
    </TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  inline: { flex: 0 },
  message: { color: '#555', textAlign: 'center', marginBottom: 16 },
  button: {
    backgroundColor: primaryColor,
    borderRadius: 6,
    paddingHorizontal: 32,
    paddingVertical: 12,
  },
  buttonText: { color: whiteColor, fontWeight: '700' },
});

export default LoadError;
