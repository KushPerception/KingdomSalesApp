module.exports = {
  preset: 'react-native',
  setupFiles: ['<rootDir>/jest.setup.js'],
  setupFilesAfterEnv: ['<rootDir>/test-utils/strictConsole.js'],
  // these ship untranspiled code, so Babel has to process them too
  transformIgnorePatterns: [
    'node_modules/(?!(@react-native|react-native|@react-navigation)[^/]*/)',
  ],
};
