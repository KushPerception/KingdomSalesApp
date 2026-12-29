import {
  addPastDriverOrdersListInDb,
  addTodayDriverOrdersListInDb,
  appendPastDriverOrdersListInDb,
  appendTodayDriverOrdersListInDb,
  deleteSyncedSettledDriverOrder,
  getSettledDriverOrders,
} from "./crud";
import { UploadOrderSignature } from "../../../utility/ApiHelpers/StagingApis";

export const syncTodayDriverOrders = (orderList) => {
  addTodayDriverOrdersListInDb(orderList);
};

export const syncPastDriverOrders = (orderList) => {
  addPastDriverOrdersListInDb(orderList);
};

export const appendTodayDriverOrders = (page, alreadyCached) => {
  appendTodayDriverOrdersListInDb(page, alreadyCached);
};

export const appendPastDriverOrders = (page, alreadyCached) => {
  appendPastDriverOrdersListInDb(page, alreadyCached);
};

/* sends waiting signatures one at a time, removing each only once accepted */
export const syncSettledSignatures = async () => {
  // copied first, because the live results change as entries are deleted
  const waiting = Array.from(getSettledDriverOrders(), (item) => ({
    _id: item._id,
    Signature: item.Signature,
    UserToken: item.UserToken,
    UserEmail: item.UserEmail,
    UserEmail2: item.UserEmail2,
    UserEmail3: item.UserEmail3,
    Division: item.Division,
    DeliveryNo: item.DeliveryNo,
    SignatureRemarks: item.SignatureRemarks,
    CustomerPhone: item.CustomerPhone,
  }));
  let sent = 0;
  for (const item of waiting) {
    const { ok } = await UploadOrderSignature(item);
    if (ok) {
      deleteSyncedSettledDriverOrder(item._id);
      sent += 1;
    }
  }
  return { sent, total: waiting.length };
};
