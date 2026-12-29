/* opens every screen in the navigator and taps every button on it */
import React from 'react';
import { Alert, Linking, Pressable, TouchableHighlight, TouchableOpacity, TouchableWithoutFeedback } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act } from 'react-test-renderer';
import fs from 'fs';
import path from 'path';
import { render, reply, offline, settle } from '../test-utils/helpers';

// the signature pad is native; screens call these on it
jest.mock('react-native-signature-canvas', () => {
  const { forwardRef, useImperativeHandle } = require('react');
  return forwardRef((props, ref) => {
    useImperativeHandle(ref, () => ({ clearSignature() {}, readSignature() {} }));
    return null;
  });
});

const nav = fs.readFileSync(path.join(__dirname, '../Navigation/AppNavigation.js'), 'utf8');
const files = {};
for (const [, name, file] of nav.matchAll(/^import (\w+) from '\.\.\/(.+)';/gm)) files[name] = file;
const registered = [...nav.matchAll(/<Stack\.Screen\s+name="(\w+)"\s+component=\{(\w+)\}/g)].map(m => [m[1], files[m[2]]]);

const Stack = createStackNavigator();
const Blank = () => null;

// one record carrying the fields the screens read
const row = {};
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
for (const f of [...walk(path.join(__dirname, '../Screens')), ...walk(path.join(__dirname, '../utility'))]) {
  for (const [, key] of fs.readFileSync(f, 'utf8').matchAll(/(?:item|Item|data|order|Order|[Dd]etails?|row|record)\??\.([A-Za-z_]+)\b(?!\s*\()/g)) row[key] = '1';
}
delete row.length;
Object.assign(row, { SCHEDULEDATE: '2030-01-01', SCHEDULETIME: '10:00:00', ORDERTYPE: 'CASH', POSTED: 0 });
// set before the copies below, so that order items carry it too
row.invoiceList = [{ ...row, invoiceList: [] }];
Object.assign(row, { STOCKS: [{ ...row }], stocks: [{ ...row }], items: [{ ...row }], CUSTOMER: { ...row }, DRIVER: { ...row } });
const list = Object.assign([{ ...row }], row, { data: [{ ...row }], last_page: 1 });
const empty = Object.assign([], { data: [], stocks: [], items: [], last_page: 1 });

const answer = data => async () => ({
  ...(await reply({ success: true, status: 200, message: 'ok', data, pagination: { last_page: 1 } })),
  text: async () => JSON.stringify({ data: [] }),
});
// the division list is plain names, not records
const byUrl = data => url => (/getdivision/i.test(url) ? answer(['D1'])(url) : answer(data)(url));
const servers = {
  data: byUrl(list),
  empty: answer(empty),
  offline,
  'server error': async () => ({ status: 500, ok: false, json: async () => { throw new SyntaxError('not JSON'); }, text: async () => '<html>' }),
};

const params = {
  OrderListItem: row, cashReceipt: row, SLNO: 1, OrderId: 1, ItemId: 1, InvoiceNo: '1', ErpNo: '1', Division: 'D1', OrderType: 'CASH',
  primaryEmail: 'a@b.com', mrNo: 'MR1', division: 'D1', payload: { items: [], attachments: [] }, title: 'Details', apiUrl: 'https://x/y',
  onSelect: () => {}, onStockSelected: () => {},
};
let logged;
beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.setItem('access_token', 'token');
  await AsyncStorage.setItem('userinfo', JSON.stringify(row));
  await AsyncStorage.setItem('UserType', 'SALES');
  logged = new Set();
  jest.spyOn(console, 'error').mockImplementation((...a) => logged.add(a.map(x => (x?.message ?? String(x))).join(' ').split('\n')[0].slice(0, 200)));
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openURL').mockImplementation(async () => {});
  global.alert = jest.fn();
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

const Buttons = [TouchableOpacity, TouchableHighlight, Pressable, TouchableWithoutFeedback];
const buttons = screen => screen.root.findAll(n => Buttons.includes(n.type) && n.props.onPress && !n.props.disabled);

const found = {};
afterAll(() => fs.writeFileSync(process.env.REPORT || '/dev/null', JSON.stringify(found, null, 1)));

describe.each(Object.keys(servers))('server: %s', kind => {
  test.each(registered)('%s', async (name, file) => {
    global.fetch = jest.fn(servers[kind]);
    const Component = require(`../${file}`).default;
    const screen = await render(
      <NavigationContainer>
        <Stack.Navigator initialRouteName={name}>
          {registered.map(([other]) => (
            <Stack.Screen key={other} name={other} component={other === name ? Component : Blank} initialParams={other === name ? params : undefined} />
          ))}
        </Stack.Navigator>
      </NavigationContainer>,
    );
    expect(screen.toJSON()).not.toBeNull();
    const problems = [];
    let pressed = 0;
    for (let i = 0; i < 60; i++) {
      let button;
      try {
        button = buttons(screen)[i];
      } catch (e) {
        problems.push(`screen was gone after tap ${i - 1}: ${[...logged].join(' / ')}`);
        break;
      }
      if (!button) break;
      const label = button.findAll(n => typeof n.props.children === 'string').map(n => n.props.children)[0];
      try {
        await act(async () => { await button.props.onPress({ nativeEvent: {}, persist() {}, preventDefault() {} }); });
        await settle();
        pressed++;
      } catch (e) {
        problems.push(`button ${i} ${label}: ${e.message.split('\n')[0]} ${(e.stack.match(/Screens\/[^)]+/) || [''])[0]}`);
      }
    }
    found[`${kind} | ${name}`] = { pressed, problems, logged: [...logged] };
    act(() => screen.unmount());
    expect(problems).toEqual([]);
    // no button may lead to a screen that is not in the navigator
    expect([...logged].filter(l => /not handled by any/.test(l) && !l.includes('GO_BACK'))).toEqual([]);
  }, 20000);
});
