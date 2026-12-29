/* Stand-ins for the native modules, which do not exist when Jest runs on Node */
/* eslint-env jest */
import 'react-native-gesture-handler/jestSetup';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock'),
);
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

jest.mock('@onekeyfe/react-native-splash-screen', () => ({
  ReactNativeSplashScreen: { hideAsync: jest.fn() },
}));
jest.mock('@react-native-firebase/crashlytics', () => {
  const crashlytics = { log: jest.fn(), recordError: jest.fn() };
  return () => crashlytics;
});
// a database that is always empty
jest.mock('realm', () => {
  class Realm {
    static Object = class {};
    static deleteFile() {}
    objects() {
      return Object.assign([], { filtered: () => [], max: () => undefined });
    }
    write(callback) {
      callback();
    }
    create() {}
    delete() {}
    close() {}
  }
  return Realm;
});

jest.mock('react-native-blob-util', () => ({
  config: jest.fn(),
  fs: { dirs: {} },
  ios: {},
}));
jest.mock('react-native-device-info', () => ({
  getVersion: () => '1.0',
  getBuildNumber: () => '1',
}));
jest.mock('react-native-permissions', () => ({
  PERMISSIONS: { IOS: {}, ANDROID: {} },
  RESULTS: {},
  check: jest.fn(),
  request: jest.fn(),
}));
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(),
  types: {},
  errorCodes: {},
}));
jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn(),
  launchImageLibrary: jest.fn(),
}));
jest.mock('react-native-sunmi-v2-printer', () => ({}));
jest.mock('react-native-pdf', () => 'Pdf');
jest.mock('react-native-date-picker', () => 'DatePicker');
jest.mock('react-native-signature-canvas', () => 'SignatureCanvas');
jest.mock('react-native-image-zoom-viewer', () => 'ImageViewer');
jest.mock('@react-native-community/checkbox', () => 'CheckBox');
jest.mock('react-native-pager-view', () => 'PagerView');
