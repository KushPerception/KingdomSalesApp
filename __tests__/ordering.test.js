import React from 'react';
import { Alert } from 'react-native';
import { act } from 'react-test-renderer';
import { ProductList } from '../Screens/MainComponents/AddProduct/ProductList';
import {
  button,
  offline,
  press,
  render,
  reply,
  settle,
  texts,
} from '../test-utils/helpers';

jest.mock('react-native-modal', () => ({
  __esModule: true,
  default: ({ children, isVisible }) => (isVisible ? children : null),
}));
// the card and pickers have their own screens, which are not under test here
jest.mock(
  '../Screens/MainComponents/AddProduct/ProductListCard',
  () => () => null,
);
jest.mock('../Screens/CommonComponents/StockListModal', () => () => null);

const ORDER = { data: { stocks: [{ SLNO: 1, STOCKNAME: 'Cement' }] } };
let requests;

/* answers each kind of request; `handlers` overrides the successful defaults */
const serve = (handlers = {}) => {
  global.fetch = jest.fn((url, options) => {
    const { method } = options;
    requests.push({ url, method, body: options.body });
    if (handlers[method]) {
      return handlers[method]();
    }
    return reply(url.includes('getdivision') ? { data: ['D1'] } : ORDER);
  });
};
const sent = method => requests.filter(r => r.method === method);
const orderLoads = () => requests.filter(r => r.url.endsWith('/v2/order/7'));

let goHome;
const open = async () => {
  goHome = jest.fn();
  const screen = await render(
    <ProductList Slno={7} isSubmitted={false} GobackHome={goHome} />,
  );
  return { screen, list: screen.root.findByType(ProductList).instance };
};

const fillItem = async (list, showPopup = true) => {
  await act(async () => {
    if (showPopup) {
      list.setModalVisible(true);
    }
  });
  await act(async () => {
    list.setState({
      DivisionName: 'D1',
      StockName: 'Cement',
      StockCode: 'C1',
      Quantity: '5',
      Discount: '2',
      StockRate: '3',
    });
  });
};

beforeEach(() => {
  requests = [];
  jest.useFakeTimers();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('a failed order load offers Retry, which loads the order', async () => {
  serve({ GET: offline });
  const { screen } = await open();
  expect(button(screen, 'RETRY')).toBeDefined();

  serve();
  await press(screen, 'RETRY');
  expect(button(screen, 'RETRY')).toBeUndefined();
  expect(texts(screen).join(' ')).toContain('Total Items: 1');
});

test('saving an item sends it, closes the popup and reloads once', async () => {
  serve({ POST: () => reply({}) });
  const { list } = await open();
  await fillItem(list);
  requests = [];

  await act(async () => list.handleModalClick());
  await settle();

  expect(sent('POST')).toHaveLength(1);
  expect(sent('POST')[0].url).toMatch(/\/v2\/order\/7\/item$/);
  expect(JSON.parse(sent('POST')[0].body)).toMatchObject({
    DIVISION: 'D1',
    STOCKCODE: 'C1',
    QTY: '5',
    DISRATE: '2',
    Rate: '3',
  });
  expect(list.state.modalVisible).toBe(false);
  expect(orderLoads()).toHaveLength(1);
});

test('closing the popup without saving does not reload', async () => {
  serve();
  const { list } = await open();
  await fillItem(list);
  requests = [];

  await act(async () => list.setModalVisible(false));
  await settle();

  expect(requests).toHaveLength(0);
});

test('a save with no reply says so, and reloads on close', async () => {
  serve({ POST: offline });
  const { list } = await open();
  await fillItem(list);
  requests = [];

  await act(async () => list.handleModalClick());
  await settle();
  expect(Alert.alert).toHaveBeenCalledWith(
    'Something went wrong. Please check your connection.',
  );
  expect(list.state.modalVisible).toBe(true);

  // it may still have been saved
  await act(async () => list.setModalVisible(false));
  await settle();
  expect(orderLoads()).toHaveLength(1);
});

test('pressing Submit twice on a slow network sends one order', async () => {
  let answer;
  serve({
    PATCH: () =>
      new Promise(resolve => {
        answer = () => resolve(reply({}));
      }),
  });
  const { screen } = await open();

  await press(screen, 'Submit');
  await press(screen, 'Submit');
  expect(sent('PATCH')).toHaveLength(1);

  await act(async () => answer());
  await settle();
  expect(goHome).toHaveBeenCalledTimes(1);
});

test.each([
  ['Save', false],
  ['Add', true],
])('the %s button in the popup sends the item', async (label, staysOpen) => {
  serve({ POST: () => reply({}) });
  const { screen, list } = await open();
  await fillItem(list);
  await act(async () => {
    list.setState({ ScheduleDate: new Date(Date.now() + 86400000) });
  });
  requests = [];

  await press(screen, label);

  expect(sent('POST')).toHaveLength(1);
  expect(list.state.modalVisible).toBe(staysOpen);
});
