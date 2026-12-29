/* every list filled from the server can be pulled to refresh, and keeps its
   rows when that fails */
import React from 'react';
import { Alert, FlatList } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { act } from 'react-test-renderer';
import Home from '../Screens/MainComponents/Home/Home';
import Invoice from '../Screens/MainComponents/Home/Invoice';
import CashReceipt from '../Screens/MainComponents/Home/CashReceipt';
import DriverOrderList from '../Screens/MainComponents/DriverOrders/DriverOrderList';
import DriverOrdersPastList from '../Screens/MainComponents/DriverOrders/DriverOrdersPastList';
import MaterialRequestList from '../Screens/MainComponents/MaterialRequest/MaterialRequestList';
import MaterialRequestStockPicker from '../Screens/MainComponents/MaterialRequest/MaterialRequestStockPicker';
import MaterialRequestAttachment from '../Screens/MainComponents/MaterialRequest/MaterialRequestAttachment';
import PurchaseOrderList from '../Screens/MainComponents/PurchaseManager/Shared/PurchaseOrderList';
import QuotationList from '../Screens/MainComponents/PurchaseManager/PurchaseManagerRole/QuotationList';
import CostController from '../Screens/MainComponents/CostController/CostController';
import SupplierPickerScreen from '../Screens/MainComponents/CostController/SupplierPickerScreen';
import CustomerListModal from '../Screens/CommonComponents/CustomerListModal';
import CustomerSiteModal from '../Screens/CommonComponents/CustomerSiteModal';
import StockListModal from '../Screens/CommonComponents/StockListModal';
import { offline, render, reply, settle } from '../test-utils/helpers';

// only the lists are under test here, not what is in a row
jest.mock('../Screens/MainComponents/Home/HomeListCard', () => () => null);
jest.mock(
  '../Screens/MainComponents/DriverOrders/DriverOrderListCard',
  () => () => null,
);
jest.mock(
  '../Screens/MainComponents/MaterialRequest/Components/MaterialRequestTab',
  () => () => null,
);
jest.mock(
  '../Screens/MainComponents/PurchaseManager/Shared/PurchaseOrderTab',
  () => () => null,
);
jest.mock(
  '../Screens/MainComponents/PurchaseManager/PurchaseManagerRole/QuotationTab',
  () => () => null,
);
jest.mock(
  '../Screens/MainComponents/CostController/LandingCostCard',
  () => () => null,
);
jest.mock('../Screens/CommonComponents/AttachmentsList', () => ({
  AttachmentRow: () => null,
}));

const row = { id: 1, SLNO: 1, CUSTNAME: 'A', CustName: 'A', PONO: 'A' };
// each list in the shape its server request reads
const serveRows = () => {
  global.fetch = jest.fn(url => {
    const rows = [{ ...row, Division: 'CON', SITE: 'A', STOCKCODE: 'A' }];
    let body = {
      success: true,
      data: rows,
      pagination: { last_page: 1, next_page_url: null, total: 1 },
    };
    if (
      /purchase-order\/list|enquiry|landing-cost|material-request\/list/.test(url)
    ) {
      body = { success: true, data: { data: rows, last_page: 1 } };
    } else if (/division/.test(url) && !/invoices/.test(url)) {
      body = { success: true, data: ['CON'] };
    }
    return reply(body).then(response => ({
      ...response,
      text: async () => JSON.stringify(body),
    }));
  });
};

const Stack = createStackNavigator();
const route = { params: { mrNo: 'MR-1', isEdit: true } };
const lists = [
  ['sales orders', Home],
  ['invoices', Invoice],
  ['cash receipts', CashReceipt],
  ["today's deliveries", DriverOrderList],
  ['past deliveries', DriverOrdersPastList],
  ['material requests', MaterialRequestList],
  ['material request stocks', MaterialRequestStockPicker],
  ['material request attachments', MaterialRequestAttachment],
  ['purchase orders', PurchaseOrderList],
  ['quotations', QuotationList],
  ['landing costs', CostController],
  ['suppliers', SupplierPickerScreen],
  ['customers', CustomerListModal],
  ['sites', CustomerSiteModal],
  ['stock items', StockListModal],
];

beforeEach(async () => {
  jest.useFakeTimers();
  const AsyncStorage = require('@react-native-async-storage/async-storage');
  await AsyncStorage.setItem('access_token', 'token');
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const pull = async screen => {
  const { refreshControl, onRefresh } =
    screen.root.findByType(FlatList).props;
  await act(async () => (onRefresh ?? refreshControl.props.onRefresh)());
  await settle();
};
const shown = screen => screen.root.findByType(FlatList).props.data.length;

test.each(lists)('%s', async (_, Screen) => {
  serveRows();
  // inside a navigator, which gives the screen its navigation and route
  const screen = await render(
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen name="Test" initialParams={route.params}>
          {props => <Screen {...props} Division="CON" GetOrderType="CASH" />}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>,
  );
  expect(shown(screen)).toBe(1);

  global.fetch.mockClear();
  await pull(screen);
  expect(global.fetch).toHaveBeenCalled();
  expect(shown(screen)).toBe(1);
  expect(Alert.alert).not.toHaveBeenCalled();

  // the paged lists log the failure that is forced here
  jest.spyOn(console, 'error').mockImplementation(() => {});
  global.fetch = jest.fn(offline);
  await pull(screen);
  expect(shown(screen)).toBe(1);
  expect(Alert.alert).toHaveBeenCalledWith(
    'Error',
    "Couldn't refresh. This list may be out of date.",
  );
});
