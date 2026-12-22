import Realm from "realm";
import {
  company_info,
  Customer,
  Driver,
  DriverOrders,
  order,
  OrderItems,
  PastDriverOrders,
  Print,
  SettledDriverOrders,
} from "./driverOrders/models";

// Bump schemaVersion with every schema change in models.js
const config = {
  schema: [
    DriverOrders,
    PastDriverOrders,
    SettledDriverOrders,
    Print,
    company_info,
    order,
    Customer,
    Driver,
    OrderItems,
  ],
  path: "kingdom.realm",
  schemaVersion: 4,
};

/* used when the database cannot be opened with the current schema. The cached
   orders can be downloaded again, but unsent signatures exist only here, so
   they are carried over */
const rebuildKeepingSignatures = () => {
  let waiting = [];
  try {
    // opened without a schema, which reads whatever the file contains
    const old = new Realm({ path: config.path });
    waiting = Array.from(old.objects("SettledDriverOrders"), (item) =>
      item.toJSON()
    );
    old.close();
  } catch (error) {
    console.log("Could not read the old database", error);
  }

  Realm.deleteFile(config);
  const realm = new Realm(config);
  waiting.forEach((item) => {
    try {
      realm.write(() => {
        realm.create("SettledDriverOrders", item, "modified");
      });
    } catch (error) {
      console.log("Signature could not be restored", item.DeliveryNo, error);
    }
  });
  return realm;
};

const openDatabase = () => {
  try {
    return new Realm(config);
  } catch (error) {
    console.log("Database needs rebuilding", error);
    return rebuildKeepingSignatures();
  }
};

let realmdb = openDatabase();

export default realmdb;
