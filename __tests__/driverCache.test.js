import React from 'react';
import { FlatList } from 'react-native';
import { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import database from '../Screens/db/index';
import {
  getPastDriverOrdersList,
  getSettledDriverOrders,
  getTodayDriverOrdersList,
  markOrderSigned,
  queueSignature,
} from '../Screens/db/driverOrders/crud';
import { syncSettledSignatures } from '../Screens/db/driverOrders/sync';
import DriverOrderList from '../Screens/MainComponents/DriverOrders/DriverOrderList';
import DriverOrdersPastList from '../Screens/MainComponents/DriverOrders/DriverOrdersPastList';
import { offline, render, reply, settle } from '../test-utils/helpers';

jest.mock('../Screens/db/index', () => require('../test-utils/fakeRealm'));
jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return {
    useFocusEffect: effect => useEffect(effect, [effect]),
    useNavigation: () => ({}),
  };
});
let mockOnline = true;
jest.mock('../hooks/useInternetStatus', () => () => [mockOnline, () => {}]);
jest.mock(
  '../Screens/MainComponents/DriverOrders/DriverOrderListCard',
  () => () => null,
);

const navigation = { addListener: () => () => {} };
const page = number =>
  [1, 2].map(i => ({
    DELIVERYNO: `${number}-${i}`,
    TABLENAME: 'D1',
    DELIVERYDATE: new Date().toISOString(),
    SIGNED: '0',
  }));
const serveThreePages = () => {
  global.fetch = jest.fn(url => {
    const number = Number(/page=(\d+)/.exec(url)[1]);
    return reply({
      data: page(number),
      pagination: { total: 6, next_page_url: number < 3 ? 'next' : null },
    });
  });
};
const cached = list => Array.from(list(), order => order.DELIVERYNO);
const loadMore = async screen => {
  await act(async () => screen.root.findByType(FlatList).props.onEndReached());
  await settle();
};

beforeEach(async () => {
  // the lists only load for a signed-in user
  await AsyncStorage.setItem('access_token', 'token-1');
  database.reset();
  mockOnline = true;
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe.each([
  ["today's", DriverOrderList, getTodayDriverOrdersList],
  ['past', DriverOrdersPastList, getPastDriverOrdersList],
])('%s orders', (_, Screen, list) => {
  test('Load More adds only the new page to the cache', async () => {
    serveThreePages();
    const screen = await render(<Screen navigation={navigation} />);
    expect(cached(list)).toEqual(['1-1', '1-2']);

    const create = jest.spyOn(database, 'create');
    await loadMore(screen);
    expect(create.mock.calls.map(call => call[1].DELIVERYNO)).toEqual([
      '2-1',
      '2-2',
    ]);
    await loadMore(screen);
    expect(cached(list)).toEqual(['1-1', '1-2', '2-1', '2-2', '3-1', '3-2']);
  });

  test('cached orders are shown without a connection', async () => {
    serveThreePages();
    const online = await render(<Screen navigation={navigation} />);
    await loadMore(online);
    await act(async () => online.unmount());

    mockOnline = false;
    global.fetch = jest.fn(offline);
    const screen = await render(<Screen navigation={navigation} />);
    const shown = screen.root.findByType(FlatList).props.data;
    expect(shown.map(order => order.DELIVERYNO)).toEqual([
      '1-1',
      '1-2',
      '2-1',
      '2-2',
    ]);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

test('signing marks the cached order, matched on delivery and division', async () => {
  serveThreePages();
  await render(<DriverOrderList navigation={navigation} />);

  markOrderSigned('1-2', 'D1');
  markOrderSigned('1-1', 'ANOTHER');

  expect(Array.from(getTodayDriverOrdersList(), o => o.SIGNED)).toEqual([
    '0',
    '1',
  ]);
});

test('signing the same delivery again replaces the waiting signature', () => {
  const delivery = { DeliveryNo: 5, Division: 'D1', Signature: 'first' };
  const id = queueSignature(delivery);
  expect(queueSignature({ ...delivery, Signature: 'second' })).toBe(id);
  queueSignature({ ...delivery, DeliveryNo: 6 });

  expect(Array.from(getSettledDriverOrders(), o => o.Signature)).toEqual([
    'second',
    'first',
  ]);
});

test('a signature stays queued until the server accepts it', async () => {
  queueSignature({ DeliveryNo: 5, Division: 'D1', Signature: 'a' });
  queueSignature({ DeliveryNo: 6, Division: 'D1', Signature: 'b' });
  global.fetch = jest.fn(url =>
    url.endsWith('/5') ? reply({}) : reply({}, 500),
  );

  await expect(syncSettledSignatures()).resolves.toEqual({
    sent: 1,
    total: 2,
  });
  expect(Array.from(getSettledDriverOrders(), o => o.DeliveryNo)).toEqual(['6']);
});
