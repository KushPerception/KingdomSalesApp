// Tells whether two server responses hold the same data. Unlike comparing
// JSON.stringify results, it builds no new strings, which matters on low memory
// devices because driver orders carry their PDFs.
const sameData = (a, b) => {
  if (a === b) {
    return true;
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(key => key in b && sameData(a[key], b[key]))
  );
};

export default sameData;
