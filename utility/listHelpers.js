import { Alert } from 'react-native';

export const showRefreshFailed = () =>
  Alert.alert('Error', "Couldn't refresh. This list may be out of date.");

// Adds a next page, leaving out rows already listed: a record added on the
// server moves the last rows of one page onto the next. Only an exact copy is
// left out, as numbers such as DELIVERYNO repeat between divisions
export const appendNew = (rows, more) => {
  const seen = new Set(rows.map(row => JSON.stringify(row)));
  return [...rows, ...more.filter(row => !seen.has(JSON.stringify(row)))];
};
