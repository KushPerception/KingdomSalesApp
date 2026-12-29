import React from 'react';
import { Alert } from 'react-native';
import { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Login from '../Screens/MainComponents/Auth/Login';
import Strings from '../utility/strings';
import { offline, press, render, reply, texts } from '../test-utils/helpers';

const navigation = { navigate: jest.fn() };

const signIn = async (username, password) => {
  const screen = await render(
    <Login navigation={navigation} route={{ params: {} }} />,
  );
  const type = async (placeholder, value) => {
    const input = screen.root.findAll(
      node =>
        node.props.placeholder === placeholder && node.props.onChangeText,
    )[0];
    await act(async () => input.props.onChangeText(value));
  };
  await type(Strings.UserName, username);
  await type(Strings.Password, password);
  await press(screen, 'Sign In');
  return screen;
};

beforeEach(async () => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  navigation.navigate.mockClear();
  await AsyncStorage.clear();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('empty fields are reported and nothing is sent', async () => {
  global.fetch = jest.fn();
  const screen = await signIn('', '');
  expect(texts(screen)).toContain('User Name should not be empty.');
  expect(texts(screen)).toContain('Password should not be empty.');
  expect(global.fetch).not.toHaveBeenCalled();
});

test('a successful login saves the session and asks for the PIN', async () => {
  global.fetch = jest.fn(() =>
    reply({
      user: { USERTYPE: 'DRIVER', USERNAME: 'ali' },
      access_token: 'token-1',
      access_invoices: 1,
    }),
  );
  await signIn('ali', 'secret');

  const [url, options] = global.fetch.mock.calls[0];
  expect(url).toMatch(/\/login$/);
  expect(options.method).toBe('POST');
  expect(await AsyncStorage.getItem('access_token')).toBe('token-1');
  expect(await AsyncStorage.getItem('UserType')).toBe('DRIVER');
  expect(navigation.navigate).toHaveBeenCalledWith('MPinOtp', {
    UserType: 'DRIVER',
  });
});

test.each([
  ['no connection', offline, 'Something went wrong. Please check your connection.'],
  ['a rejected login', () => reply({}, 401), 'Something went wrong.'],
])('%s shows a message and keeps the form', async (_, answer, message) => {
  global.fetch = jest.fn(answer);
  const screen = await signIn('ali', 'secret');

  expect(Alert.alert.mock.calls).toEqual([[message]]);
  expect(texts(screen)).toContain('Sign In');
  expect(await AsyncStorage.getItem('access_token')).toBeNull();
  expect(navigation.navigate).not.toHaveBeenCalled();
});
