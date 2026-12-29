/* opens every screen and component, to catch anything that crashes on display */
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, reply } from '../test-utils/helpers';

const Stack = createStackNavigator();

const order = {
  SLNO: 1,
  CUSTOMERNAME: 'A Customer',
  SITENAME: 'A Site',
  ORDERTYPE: 'CASH',
  SCHEDULEDATE: '2030-01-01',
  SCHEDULETIME: '10:00:00',
  POSTED: 0,
  STOCKS: [],
};

const screens = [
  ['CommonComponents/AddEditProductModal', { openModal: true }],
  ['CommonComponents/BottomSwipebleModal/Sample'],
  ['CommonComponents/Card'],
  ['CommonComponents/CompanyDropdownComponent', { companyList: [] }],
  ['CommonComponents/CustomerListModal', { orderType: 'CASH' }],
  ['CommonComponents/CustomerSiteModal', { orderType: 'CASH' }],
  ['CommonComponents/Header', { Title: 'A title' }],
  ['CommonComponents/LoginButton', { title: 'Login' }],
  ['CommonComponents/PaymentModeDropdowncomponent', { data: [] }],
  ['CommonComponents/SaveButton', { title: 'Save' }],
  ['CommonComponents/SimpleCenterAlignModal'],
  ['CommonComponents/StockListModal', { openModal: true }],
  ['MainComponents/AddNewCustomer/AddNewCustomer'],
  ['MainComponents/AddProduct/ProductList', { Slno: 1 }],
  ['MainComponents/AddProduct/ProductListCard', { ProductListItem: order }],
  ['MainComponents/Auth/ResetMPIN'],
  ['MainComponents/CostController/CostController'],
  ['MainComponents/CostController/CreateLandingCost'],
  ['MainComponents/DriverOrders/DriverOrders'],
  ['MainComponents/DriverOrders/driverordercard2', { OrderListItem: order }],
  ['MainComponents/Home/CashReceipt'],
  ['MainComponents/Home/CreateCashReceipt'],
  ['MainComponents/Home/DriverHome'],
  ['MainComponents/Home/EditCashReceipt', {}, { cashReceipt: { SLNO: 1 } }],
  ['MainComponents/Home/HomeListCard', { OrderListItem: order }],
  ['MainComponents/Home/Invoice'],
  [
    'MainComponents/Home/OrderHtmlInvoiceSales',
    {},
    { OrderId: 1, OrderType: 'CASH' },
  ],
  [
    'MainComponents/MaterialRequest/MaterialRequestItems',
    {},
    { mrNo: 'MR1', division: 'D1', items: [] },
  ],
  ['MainComponents/OrderDetails/DelieveryNote', {}, { OrderId: 1 }],
  ['MainComponents/OrderDetails/NeedAReciept', {}, { OrderId: 1 }],
  ['MainComponents/OrderDetails/PdfView', {}, { PdfData: 'file' }],
  ['MainComponents/OrderDetails/PrintRecipt'],
  ['MainComponents/OrderDetails/ResendView', {}, { OrderId: 1 }],
  ['MainComponents/PurchaseManager/PurchaseManagerRole/QuotationList'],
  ['MainComponents/ScheduleOrders/AddEditScheduleOrder'],
  [
    'MainComponents/ScheduleOrders/ProductData',
    { ProductItem: order, ProductIndex: 0 },
  ],
  ['MainComponents/Settings/SettingListCard', { SettingListItem: {} }],
  ['MainComponents/UpdateOrderDetails/UpdateOrders', {}, { OrderListItem: order }],
  ['MainComponents/UpdateOrderDetails/UpdateProducts', { Slno: 1 }],
];

beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.setItem('access_token', 'token');
  // one answer that suits lists (data.data), orders (data.stocks) and forms
  // (`pagination` is what the customer and site lists read)
  const data = Object.assign([], { data: [], stocks: [], last_page: 1 });
  global.fetch = jest.fn(async () => ({
    ...(await reply({ success: true, data, pagination: { last_page: 1 } })),
    text: async () => '{}',
  }));
  global.alert = jest.fn();
});
afterEach(() => {
  jest.useRealTimers();
});

test.each(screens)('%s opens', async (path, props = {}, params = {}) => {
  const module = require(`../Screens/${path}`);
  const Component = module.default;
  const screen = await render(
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen name="Test" initialParams={params}>
          {navigation => <Component {...navigation} {...props} />}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>,
  );
  expect(screen.toJSON()).not.toBeNull();
});
