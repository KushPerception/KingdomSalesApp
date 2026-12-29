/**
 * @format
 */

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

beforeEach(() => {
  jest.useFakeTimers();
  // the screens' own logging would bury the test result
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.useRealTimers());

// loads every screen's code, so a broken import anywhere fails here
test('starts and takes a signed-out user to Login', async () => {
  let app;
  await ReactTestRenderer.act(async () => {
    app = ReactTestRenderer.create(<App />);
  });
  await ReactTestRenderer.act(async () => {
    await jest.advanceTimersByTimeAsync(10000);
  });

  const texts = app.root
    .findAllByType(Text)
    .map(text => [].concat(text.props.children).join(''));
  expect(texts).toContain('SIGN IN');

  await ReactTestRenderer.act(async () => app.unmount());
});
