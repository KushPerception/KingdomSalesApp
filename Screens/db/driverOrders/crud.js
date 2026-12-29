import moment from "moment";
import realmdb from "../index";

/* get today's order */
let getTodayDriverOrdersList = () => {
  return realmdb.objects("DriverOrders");
};

/* get past order */
let getPastDriverOrdersList = () => {
  return realmdb.objects("PastDriverOrders");
};

/* get all settled order */
let getSettledDriverOrders = () => {
  return realmdb.objects("SettledDriverOrders");
};

const text = (value) => String(value ?? "");
const optionalText = (value) => (value == null ? value : String(value));

/* a plain copy of a server or cached order. Required fields get a value, so one
   missing field cannot break the whole cache */
const toCachedOrder = (item, index) => ({
  _id: index + 1,
  DIVISION: text(item.DIVISION),
  CUSTNAME: optionalText(item.CUSTNAME),
  CUSTPHONE: optionalText(item.CUSTPHONE),
  CUSTEMAIL: optionalText(item.CUSTEMAIL),
  TABLENAME: text(item.TABLENAME),
  DELIVERYNO: text(item.DELIVERYNO),
  DELIVERYDATE: text(item.DELIVERYDATE),
  STOCKNAME: text(item.STOCKNAME),
  CUSTCODE: text(item.CUSTCODE),
  TRUCKNO: text(item.TRUCKNO),
  SITENAME: optionalText(item.SITENAME),
  SIGNED: text(item.SIGNED),
  orderPdf: text(item.orderPdf),
  receiptPdf: text(item.receiptPdf),
  receiptData: item.receiptData?.toJSON?.() ?? item.receiptData,
  tag:
    moment(item.DELIVERYDATE).format("LL") === moment().format("LL")
      ? "today"
      : "past",
  primaryEmail: text(item.primary_email ?? item.primaryEmail),
});

/* must be called inside a write. One bad order is skipped, not the whole list */
const saveRows = (table, rows) => {
  rows.forEach((row) => {
    try {
      realmdb.create(table, row, "modified");
    } catch (error) {
      console.log("Order not cached", row.DELIVERYNO, error);
    }
  });
};

/* replaces a cached list in a single transaction */
const replaceCachedOrders = (table, orderList) => {
  // copied before deleting, in case the list holds objects from this table
  const rows = Array.from(orderList ?? [], toCachedOrder);
  realmdb.write(() => {
    realmdb.delete(realmdb.objects(table));
    saveRows(table, rows);
  });
};

/* adds the next page to a cached list. Writing only the new orders, rather than
   every order and its PDFs again, keeps "load more" from freezing the screen.
   alreadyCached is how many orders came before this page */
const appendCachedOrders = (table, page, alreadyCached) => {
  const rows = Array.from(page ?? [], (item, index) =>
    toCachedOrder(item, alreadyCached + index)
  );
  realmdb.write(() => saveRows(table, rows));
};

/* marks the cached order as signed. It is matched on delivery number because an
   order opened from the online list has no local _id */
let markOrderSigned = (DeliveryNo, TableName) => {
  realmdb.write(() => {
    [getTodayDriverOrdersList(), getPastDriverOrdersList()].forEach((list) => {
      list
        .filtered(
          "DELIVERYNO == $0 AND TABLENAME == $1",
          String(DeliveryNo),
          String(TableName)
        )
        .forEach((order) => {
          order.SIGNED = "1";
        });
    });
  });
};

/* Saves a signature until the server has accepted it, and returns its _id.
   Signing the same delivery again replaces the waiting entry. */
let queueSignature = (delivery) => {
  const DeliveryNo = String(delivery.DeliveryNo);
  const Division = String(delivery.Division);
  let _id;
  realmdb.write(() => {
    const waiting = getSettledDriverOrders().filtered(
      "DeliveryNo == $0 AND Division == $1",
      DeliveryNo,
      Division
    );
    // highest _id + 1, so an entry that is still waiting is never overwritten
    _id =
      waiting.length > 0
        ? waiting[0]._id
        : (Number(getSettledDriverOrders().max("_id")) || 0) + 1;
    realmdb.create(
      "SettledDriverOrders",
      {
        _id: _id,
        Signature: delivery.Signature,
        UserToken: delivery.UserToken ?? "",
        UserEmail: delivery.UserEmail ?? "",
        UserEmail2: delivery.UserEmail2,
        UserEmail3: delivery.UserEmail3,
        Division: Division,
        DeliveryNo: DeliveryNo,
        SignatureRemarks: delivery.SignatureRemarks,
        CustomerPhone: delivery.CustomerPhone,
      },
      "modified"
    );
  });
  return _id;
};

/* Adding past orders */
let addPastDriverOrdersListInDb = (orderList) => {
  replaceCachedOrders("PastDriverOrders", orderList);
};

/* Adding today order */
let addTodayDriverOrdersListInDb = (orderList) => {
  replaceCachedOrders("DriverOrders", orderList);
};

let appendPastDriverOrdersListInDb = (page, alreadyCached) => {
  appendCachedOrders("PastDriverOrders", page, alreadyCached);
};

let appendTodayDriverOrdersListInDb = (page, alreadyCached) => {
  appendCachedOrders("DriverOrders", page, alreadyCached);
};

/* deleting settled order of specific id */
let deleteSyncedSettledDriverOrder = (_id) => {
  realmdb.write(() => {
    realmdb.delete(
      realmdb.objects("SettledDriverOrders").filtered("_id =" + _id)
    );
  });
};

export {
  addPastDriverOrdersListInDb,
  addTodayDriverOrdersListInDb,
  appendPastDriverOrdersListInDb,
  appendTodayDriverOrdersListInDb,
  deleteSyncedSettledDriverOrder,
  getPastDriverOrdersList,
  getSettledDriverOrders,
  getTodayDriverOrdersList,
  markOrderSigned,
  queueSignature,
};

