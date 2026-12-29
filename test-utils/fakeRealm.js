/* an in-memory stand-in for the parts of Realm that the driver cache uses */
const tables = {};
const table = name => tables[name] || (tables[name] = new Map());

const results = (name, rows) =>
  Object.assign(rows, {
    tableName: name,
    // understands "FIELD == $0 AND OTHER == $1" and "FIELD =5"
    filtered: (query, ...values) =>
      results(
        name,
        rows.filter(row =>
          query.split(' AND ').every(part => {
            const [, field, value] = part.match(/(\w+)\s*=+\s*(\$\d+|\d+)/);
            const wanted = value[0] === '$' ? values[value.slice(1)] : value;
            return String(row[field]) === String(wanted);
          }),
        ),
      ),
    max: field =>
      rows.length ? Math.max(...rows.map(row => row[field])) : undefined,
  });

const fakeRealm = {
  write: callback => callback(),
  objects: name => results(name, [...table(name).values()]),
  create: (name, row) => {
    const saved = { ...row };
    saved.toJSON = () => ({ ...saved });
    table(name).set(row._id, saved);
  },
  delete: rows =>
    [...rows].forEach(row => table(rows.tableName).delete(row._id)),
  reset: () => Object.values(tables).forEach(rows => rows.clear()),
};

export default fakeRealm;
