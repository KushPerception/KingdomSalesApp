/* shared by the screen tests */
/* eslint-env jest */
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

export const reply = (body, status = 200) =>
  Promise.resolve({
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  });

export const offline = () => Promise.reject(new Error('offline'));

export const settle = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(1000);
  });

export const render = async element => {
  let screen;
  await act(async () => {
    screen = renderer.create(element);
  });
  await settle();
  return screen;
};

export const texts = screen =>
  screen.root
    .findAllByType(Text)
    .map(node => [].concat(node.props.children).join(''));

/* the innermost button showing this label */
export const button = (screen, label) =>
  screen.root
    .findAllByType(TouchableOpacity)
    .filter(node =>
      node.findAllByType(Text).some(text => text.props.children === label),
    )
    .pop();

export const press = async (screen, label) => {
  await act(async () => {
    button(screen, label).props.onPress();
  });
  await settle();
};
