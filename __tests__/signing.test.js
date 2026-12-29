import React from 'react';
import { Alert } from 'react-native';
import { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DelieveryNote from '../Screens/MainComponents/OrderDetails/DelieveryNote';
import database from '../Screens/db/index';
import {
  addTodayDriverOrdersListInDb,
  getSettledDriverOrders,
  getTodayDriverOrdersList,
} from '../Screens/db/driverOrders/crud';
import Strings from '../utility/strings';
import {
  button,
  offline,
  press,
  render,
  reply,
  settle,
  texts,
} from '../test-utils/helpers';

jest.mock('../Screens/db/index', () => require('../test-utils/fakeRealm'));
let mockOnline = true;
jest.mock('../hooks/useInternetStatus', () => () => [mockOnline, () => {}]);
jest.mock('../Screens/CommonComponents/Header', () => () => null);
// the pad is native. Drawing is its onBegin, and reading it calls onOK
jest.mock('react-native-signature-canvas', () => {
  const react = require('react');
  return react.forwardRef((props, ref) => {
    const latest = react.useRef(props);
    latest.current = props;
    react.useImperativeHandle(ref, () => ({
      // the real pad answers later, through its web view
      readSignature: () =>
        setTimeout(
          () => latest.current.onOK('data:image/png;base64,SIGNATURE'),
          0,
        ),
      clearSignature: () => {},
    }));
    return react.createElement('SignaturePad', props);
  });
});

const ORDER = {
  TABLENAME: 'D1',
  DIVISION: 'D1',
  DELIVERYNO: '5',
  DELIVERYDATE: '2026-01-01',
  CUSTPHONE: '33334444',
  primaryEmail: 'buyer@example.com',
  SIGNED: '0',
};

let navigation;
const open = async (order = ORDER) => {
  const screen = await render(
    <DelieveryNote
      navigation={navigation}
      route={{ params: { OrderListItem: order } }}
    />,
  );
  return screen;
};
const draw = async screen => {
  await act(async () =>
    screen.root.findByType('SignaturePad').props.onBegin(),
  );
};
const input = (screen, placeholder, index = 0) =>
  screen.root.findAll(
    node => node.props.placeholder === placeholder && node.props.onChangeText,
  )[index];
const waiting = () => Array.from(getSettledDriverOrders());
const cachedSigned = () => Array.from(getTodayDriverOrdersList(), o => o.SIGNED);
const sentFields = () =>
  Object.fromEntries(global.fetch.mock.calls[0][1].body.entries());

beforeEach(async () => {
  mockOnline = true;
  navigation = {
    popTo: jest.fn(),
    goBack: jest.fn(),
    isFocused: () => true,
  };
  database.reset();
  addTodayDriverOrdersListInDb([ORDER]);
  await AsyncStorage.setItem('access_token', 'token-1');
  await AsyncStorage.setItem('userinfo', JSON.stringify({ USERNAME: 'ali' }));
  global.fetch = jest.fn(() => reply({}));
  jest.useFakeTimers();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('nothing is saved or sent without a signature', async () => {
  const screen = await open();
  await press(screen, Strings.SendEmail);

  expect(texts(screen)).toContain(Strings.EmptySignatureError);
  expect(global.fetch).not.toHaveBeenCalled();
  expect(waiting()).toHaveLength(0);
});

test('a usable saved email is locked; without one it can be typed', async () => {
  const saved = await open();
  expect(input(saved, 'Email').props.editable).toBe(false);

  const missing = await open({ ...ORDER, primaryEmail: '' });
  expect(input(missing, 'Email').props.editable).toBe(true);
  await draw(missing);
  await press(missing, Strings.SendEmail);
  expect(texts(missing)).toContain(Strings.EmailNullError);
  expect(global.fetch).not.toHaveBeenCalled();
});

test('WhatsApp needs a phone number as well', async () => {
  const screen = await open({ ...ORDER, CUSTPHONE: '12' });
  await draw(screen);
  await press(screen, Strings.SendWhatsapp);

  expect(texts(screen)).toContain(Strings.CustomerPhoneNullError);
  expect(global.fetch).not.toHaveBeenCalled();
});

test.each([
  [Strings.SendEmail, undefined],
  [Strings.SendWhatsapp, true],
])('%s: uploads, marks signed and leaves the form', async (label, whatsapp) => {
  const screen = await open();
  await draw(screen);
  await press(screen, label);

  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch.mock.calls[0][0]).toMatch(/\/delivery\/D1\/order\/5$/);
  expect(sentFields()).toMatchObject({
    signature: 'SIGNATURE',
    customer_email_1: 'buyer@example.com',
    customer_mobile: '33334444',
  });
  expect(waiting()).toHaveLength(0);
  expect(cachedSigned()).toEqual(['1']);
  // popTo removes the form, so Back cannot sign the same delivery again
  expect(navigation.popTo).toHaveBeenCalledWith(
    'OrderHtmlInvoice',
    expect.objectContaining({
      OrderListItem: expect.objectContaining({ SIGNED: 1 }),
    }),
  );
  expect(navigation.popTo.mock.calls[0][1].NavigateWatsapp).toBe(whatsapp);
});

test('tapping Send again while it uploads sends it once', async () => {
  let answer;
  global.fetch = jest.fn(
    () =>
      new Promise(resolve => {
        answer = () => resolve(reply({}));
      }),
  );
  const screen = await open();
  await draw(screen);
  const pad = screen.root.findByType('SignaturePad');
  await act(async () => {
    pad.props.onOK('data:image/png;base64,SIGNATURE');
    pad.props.onOK('data:image/png;base64,SIGNATURE');
  });
  await settle();
  expect(global.fetch).toHaveBeenCalledTimes(1);

  await act(async () => answer());
  await settle();
  expect(navigation.popTo).toHaveBeenCalledTimes(1);
});

test('offline, the signature is kept on the phone to send later', async () => {
  mockOnline = false;
  global.fetch = jest.fn(offline);
  const screen = await open();
  await draw(screen);
  await press(screen, Strings.saveOrder);

  expect(global.fetch).not.toHaveBeenCalled();
  expect(waiting()).toMatchObject([
    { DeliveryNo: '5', Division: 'D1', Signature: 'SIGNATURE' },
  ]);
  expect(cachedSigned()).toEqual(['1']);
  expect(navigation.popTo).toHaveBeenCalledTimes(1);
});

test.each([
  ['no connection', offline],
  ['a server error', () => reply({}, 500)],
  ['an expired login', () => reply({}, 401)],
])('%s: the signature stays queued', async (_, answer) => {
  global.fetch = jest.fn(answer);
  const screen = await open();
  await draw(screen);
  await press(screen, Strings.SendEmail);

  expect(waiting()).toHaveLength(1);
  expect(cachedSigned()).toEqual(['1']);
  expect(Alert.alert.mock.calls[0][0]).toBe('Signature saved, not sent');
  expect(navigation.goBack).toHaveBeenCalled();
});

test('an upload with no reply gives up and stays queued', async () => {
  global.fetch = jest.fn(
    (url, options) =>
      new Promise((_, reject) => {
        options.signal.addEventListener('abort', () =>
          reject(new Error('offline')),
        );
      }),
  );
  const screen = await open();
  await draw(screen);
  await press(screen, Strings.SendEmail);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(10 * 60 * 1000);
  });

  expect(waiting()).toHaveLength(1);
  expect(Alert.alert.mock.calls[0][0]).toBe('Signature saved, not sent');
});

test('a refused signature is dropped so it can be signed again', async () => {
  global.fetch = jest.fn(() => reply({}, 422));
  const screen = await open();
  await draw(screen);
  await press(screen, Strings.SendEmail);

  expect(waiting()).toHaveLength(0);
  expect(cachedSigned()).toEqual(['0']);
  expect(Alert.alert.mock.calls[0][0]).toBe('Signature not accepted');
  expect(navigation.popTo).not.toHaveBeenCalled();
  expect(button(screen, Strings.SendEmail)).toBeDefined();
});
