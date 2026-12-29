/* tapping the customer name or code opens the customer list */
import React from 'react';
import { TouchableOpacity } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { act } from 'react-test-renderer';
import CreateCashReceipt from '../Screens/MainComponents/Home/CreateCashReceipt';
import EditCashReceipt from '../Screens/MainComponents/Home/EditCashReceipt';
import AddEditScheduleOrder from '../Screens/MainComponents/ScheduleOrders/AddEditScheduleOrder';
import CustomerListModal from '../Screens/CommonComponents/CustomerListModal';
import { render, reply, settle } from '../test-utils/helpers';

jest.mock('react-native-modal', () => ({
  __esModule: true,
  default: ({ children, isVisible }) => (isVisible ? children : null),
}));
// only which list was asked for matters here
jest.mock('../Screens/CommonComponents/CustomerListModal', () => () => null);

const Stack = createStackNavigator();
const receipt = { SLNO: 1, CUSTTYPE: 'Cash' };

beforeEach(() => {
  jest.useFakeTimers();
  global.fetch = jest.fn(() => reply({ success: true, data: [] }));
});
afterEach(() => jest.useRealTimers());

describe.each([
  ['new cash receipt', CreateCashReceipt],
  ['edit cash receipt', EditCashReceipt],
  ['new order', AddEditScheduleOrder],
])('%s', (_, Screen) => {
  test.each(['name', 'code'])('tapping the customer %s', async field => {
    const screen = await render(
      <NavigationContainer>
        <Stack.Navigator>
          <Stack.Screen
            name="Test"
            component={Screen}
            initialParams={{ cashReceipt: receipt }}
          />
        </Stack.Navigator>
      </NavigationContainer>,
    );
    expect(screen.root.findAllByType(CustomerListModal)).toHaveLength(0);

    const target = screen.root
      .findAllByType(TouchableOpacity)
      .find(node => node.props.testID === `pick-customer-${field}`);
    await act(async () => target.props.onPress());
    await settle();

    const [list] = screen.root.findAllByType(CustomerListModal);
    expect(list.props.GetOrderType).toBe('CASH');
  });
});
