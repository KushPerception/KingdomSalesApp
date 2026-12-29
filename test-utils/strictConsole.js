/* Keeps the screens' own logging out of the test output, but fails a test on
   any error it did not cause itself. React reports its own problems (duplicate
   keys, updates outside act) through console.error, so those fail too */
/* eslint-env jest */

const EXPECTED = ['offline']; // the message of the simulated network failure

let unexpected;

beforeEach(() => {
  unexpected = [];
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation((first, ...rest) => {
    if (!EXPECTED.includes(first?.message)) {
      unexpected.push([first, ...rest].map(String).join(' '));
    }
  });
});

afterEach(() => {
  expect(unexpected).toEqual([]);
});
