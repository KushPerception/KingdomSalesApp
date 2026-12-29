/* what a list shows when loading fails, the next page fails, or a refresh fails */
import React from 'react';
import { Alert, FlatList, Image } from 'react-native';
import { act } from 'react-test-renderer';
import CashReceipt from '../Screens/MainComponents/Home/CashReceipt';
import Home from '../Screens/MainComponents/Home/Home';
import { setInternetStatus } from '../hooks/useInternetStatus';
import { AddPurpleIcon } from '../Images';
import {
  offline,
  press,
  render,
  reply,
  settle,
  texts,
} from '../test-utils/helpers';

// only the list is under test here
jest.mock('../Screens/MainComponents/Home/HomeListCard', () => () => null);

const navigation = { addListener: () => () => {}, navigate: jest.fn() };

// answers each list with the given page, and everything else with a division
const serve = page => {
  global.fetch = jest.fn(url => {
    const match = String(url).match(/(order\/list|cash-receipt\/list)\?/);
    if (match) {
      return page(Number(String(url).match(/page=(\d+)/)[1]));
    }
    return reply({ success: true, data: [{ Division: 'CON' }] });
  });
};
const rows = (...names) =>
  reply({
    data: names.map(name => ({ CUSTNAME: name, CustName: name, RCPNO: name })),
    pagination: { last_page: 3, next_page_url: 'more', total: 3 },
  });

const list = screen => screen.root.findByType(FlatList);
const reachEnd = async screen => {
  await act(async () => list(screen).props.onEndReached?.({}));
  await settle();
};
const pull = async screen => {
  const { refreshControl, onRefresh } = list(screen).props;
  await act(async () => (onRefresh ?? refreshControl.props.onRefresh)());
  await settle();
};
const names = screen => list(screen).props.data.map(row => row.CUSTNAME);

beforeEach(async () => {
  jest.useFakeTimers();
  const AsyncStorage = require('@react-native-async-storage/async-storage');
  await AsyncStorage.setItem('access_token', 'token');
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  act(() => setInternetStatus(true));
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe.each([
  ['orders', Home, 'Unable to load orders.'],
  ['cash receipts', CashReceipt, 'Unable to load cash receipts.'],
])('%s', (_, Screen, failure) => {
  const open = () => render(<Screen navigation={navigation} />);

  test('a failed first load offers Retry', async () => {
    serve(offline);
    const screen = await open();
    expect(texts(screen)).toContain(failure);

    serve(() => rows('A'));
    await press(screen, 'RETRY');
    expect(names(screen)).toEqual(['A']);
  });

  test('a failed next page keeps the rows and waits for Retry', async () => {
    serve(page => (page === 1 ? rows('A') : offline()));
    const screen = await open();
    await reachEnd(screen);
    expect(names(screen)).toEqual(['A']);
    expect(texts(screen)).toContain("Couldn't load more.");

    global.fetch.mockClear();
    await reachEnd(screen);
    expect(global.fetch).not.toHaveBeenCalled();

    // the second page repeats a row, which is not listed again
    serve(() => rows('A', 'B'));
    await press(screen, 'Retry');
    expect(names(screen)).toEqual(['A', 'B']);
  });

  test('a failed pull to refresh keeps the rows and says so', async () => {
    serve(() => rows('A'));
    const screen = await open();
    serve(offline);
    await pull(screen);
    expect(names(screen)).toEqual(['A']);
    expect(Alert.alert).toHaveBeenCalledWith(
      'Error',
      "Couldn't refresh. This list may be out of date.",
    );
  });

  test('without a connection it says so', async () => {
    serve(offline);
    const screen = await open();
    await act(async () => setInternetStatus(false));
    expect(texts(screen)).toContain('No internet connection');

    // and loads by itself once the connection is back
    serve(() => rows('A'));
    await act(async () => setInternetStatus(true));
    await settle();
    expect(names(screen)).toEqual(['A']);
  });
});

test('the cash receipt list keeps its Add button', async () => {
  serve(() => rows('A'));
  const screen = await render(<CashReceipt navigation={navigation} />);
  const add = screen.root
    .findAllByType(Image)
    .find(image => image.props.source === AddPurpleIcon);
  let node = add;
  while (!node.props.onPress) node = node.parent;
  act(() => node.props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith('CreateCashReceipt');
});
