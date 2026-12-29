import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  DeviceEventEmitter
} from "react-native";
import { primaryColor, whiteColor } from "../../../utility/colors";
import DriverOrderListCard from "./DriverOrderListCard";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GetDriverOrdersPagination } from "../../../utility/ApiHelpers/StagingApis";
import {
  appendTodayDriverOrders,
  syncTodayDriverOrders,
} from "../../db/driverOrders/sync";
import useInternetStatus from "../../../hooks/useInternetStatus";
import { getTodayDriverOrdersList } from "../../db/driverOrders/crud";
import moment from "moment";
import { useFocusEffect } from "@react-navigation/native";
import fetchPages from '../../../utility/fetchPages';
import sameData from '../../../utility/sameData';
import ListStateView from '../../CommonComponents/ListStateView';
import ListFooter from '../../CommonComponents/ListFooter';
import { appendNew, showRefreshFailed } from '../../../utility/listHelpers';

/* driver order list */
const DriverOrderList = (props) => {
  //States
  const [AllOrderList, setAllOrderList] = useState([]);
  const [loading, setloading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);

  const [UserToken, setUserToken] = useState("");
  const [Page, setPage] = useState(1);
  const isFetching = useRef(false);
  const loadingMore = useRef(false);
  // for the background refresh when the screen is opened again
  const pagesShown = useRef(0);
  const generation = useRef(0);
  const listRef = useRef([]);
  const onFocusRef = useRef(null);
  const wasOffline = useRef(false);
  const [NextPageUrl, setNextPageUrl] = useState("");
  const [orderCount, setOrderCount] = useState("");
  const [syncOrderCount, setSyncOrderCount] = useState("");
  const [InternetStatus] = useInternetStatus();

  //Effect

  useEffect(() => {
    const unsubscribe = props.navigation.addListener("focus", () => {
      // The screen is focused
      // Call any action
      //getData();
      onFocusRef.current?.();
    });

    // Return the function to unsubscribe from the event so it gets removed on unmount
    return unsubscribe;
  }, [props.navigation]);

  useFocusEffect(
    React.useCallback(() => {
      if (InternetStatus) {
        if (Page === 1) {
          getData();
        } else if (wasOffline.current) {
          setPage(1);
        }
        wasOffline.current = false;
      } else {
        wasOffline.current = true;
        // the rows are now the cache, so there is no server page to add to
        pagesShown.current = 0;
        setLoadMoreFailed(false);
        // plain copies: the cache is rewritten while these are still on screen
        var orderList = Array.from(getTodayDriverOrdersList(), (order) => order.toJSON());
        setAllOrderList(orderList);
        setloading(false);
      }
    }, [Page, InternetStatus])
  );

  const getData = async () => {
    try {
      const UserToken = await AsyncStorage.getItem("access_token");
      setloading(true);
      if (UserToken !== null) {
        setUserToken(UserToken);
        GetAllOrdersList(UserToken, Page);
      }
    } catch (e) {
      console.error(e);
    }
  };

  //Function

  const OrderListCallback = (response) => {
    pagesShown.current = Page;
    setPage(Page + 1);
    if (Page === 1) {
      setNextPageUrl(response?.pagination?.next_page_url);
      setAllOrderList(response?.data);
      syncTodayDriverOrders(response?.data);
      setOrderCount(response?.pagination?.total);
      setSyncOrderCount(getTodayDriverOrdersList()?.length);
      console.log("if end time", moment().format("HH:mm:ss"));
    } else {
      setNextPageUrl(response?.pagination?.next_page_url);
      const NewOrderListList = appendNew(AllOrderList, response.data);
      setAllOrderList(NewOrderListList);
      appendTodayDriverOrders(
        NewOrderListList.slice(AllOrderList.length),
        AllOrderList.length,
      );
      setOrderCount(response?.pagination?.total);
      setSyncOrderCount(getTodayDriverOrdersList()?.length);
      console.log("else start time", moment().format("HH:mm:ss"));
    }
  };

  const GetAllOrdersList = async (UserToken, Page) => {
    isFetching.current = true;
    setLoadFailed(false);
    setLoadMoreFailed(false);
    generation.current += 1;
    // a newer request (such as pull to refresh) makes this one stale
    const requestId = generation.current;
    const ifCurrent = callback => value => {
      if (requestId === generation.current) {
        callback(value);
      }
    };
    if (Page === 1) {
      loadingMore.current = false;
    }
    let OrderObject = {
      UserToken: UserToken,
      page: Page,
    };
    console.log("start time", moment().format("HH:mm:ss"));
    GetDriverOrdersPagination(
      OrderObject,
      ifCurrent(OrderListCallback),
      ifCurrent(trackLoading),
      "today",
      ifCurrent(() => onListFailed(Page))
    );
  };

  // rows already on screen stay whichever request failed
  const onListFailed = requested => {
    if (requested > 1) {
      setLoadMoreFailed(true);
      return;
    }
    setLoadFailed(true);
    if (pagesShown.current) {
      showRefreshFailed();
      // carry on from the pages still shown
      setPage(pagesShown.current + 1);
    }
  };

  const retryMore = () => GetAllOrdersList(UserToken, Page);

  // a failed first load leaves Page at 1, where setPage(1) would do nothing
  const reloadFirstPage = () => (Page === 1 ? getData() : setPage(1));

  // asks the server again for everything on screen, without any spinner, and
  // updates the list only if something is different
  const refreshInBackground = async () => {
    if (!InternetStatus || isFetching.current) {
      return;
    }
    if (!pagesShown.current) {
      // the first load failed, so try it again (unless it has not started yet)
      if (generation.current) {
        reloadFirstPage();
      }
      return;
    }
    const startedAt = generation.current;
    const token = await AsyncStorage.getItem('access_token');
    if (token === null) {
      return;
    }
    const result = await fetchPages(
      (page, done, setLoading) =>
        GetDriverOrdersPagination(
          { UserToken: token, page },
          done,
          setLoading,
          "today",
        ),
      pagesShown.current,
    );
    // dropped if a page failed, or the user has since refreshed or scrolled on
    if (!result || startedAt !== generation.current) {
      return;
    }
    pagesShown.current = result.pages;
    setPage(result.pages + 1);
    setNextPageUrl(result.nextPageUrl);
    if (!sameData(result.data, listRef.current)) {
      setAllOrderList(result.data);
      syncTodayDriverOrders(result.data);
      setOrderCount(result.total);
      setSyncOrderCount(getTodayDriverOrdersList()?.length);
    }
  };
  listRef.current = AllOrderList;
  onFocusRef.current = refreshInBackground;

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(
      "driverOrdersSynced",
      () => onFocusRef.current?.()
    );
    return () => subscription.remove();
  }, []);

  // the list stays on screen while loading, so block repeat "load more" calls
  const trackLoading = value => {
    if (!value) {
      isFetching.current = false;
      loadingMore.current = false;
    }
    setloading(value);
  };

  const OnReachEnd = async () => {
    // a first page that failed is retried by pull to refresh, not by scrolling.
    // Without this a weak connection keeps requesting it, spinner and all
    if (isFetching.current || !pagesShown.current || loadMoreFailed) {
      return;
    }
    loadingMore.current = true;
    InternetStatus && GetAllOrdersList(UserToken, Page);
  };

  const OnRefreshList = () => {
    reloadFirstPage();
  };

  //Render
  const RenderOrderData = ({ item, index }) => {
    if (moment(item?.DELIVERYDATE).format("LL") === moment().format("LL")) {
      return (
        <DriverOrderListCard
          OrderListItem={item}
          UserToken={UserToken}
          GetDataCallFunc={() => OnRefreshList()}
        />
      );
    }
  };

  const RenderOrderListEmpty = () => {
    // offline with nothing cached counts as a failed load
    const failed = loadFailed || !InternetStatus;
    return (
      <ListStateView
        state={failed ? 'error' : 'empty'}
        message={failed ? 'Unable to load orders.' : 'No Data Found!'}
        onRetry={reloadFirstPage}
      />
    );
  };

  const RenderFootorComponent = () => {
    return (
      <ListFooter
        loading={loading && loadingMore.current}
        failed={loadMoreFailed}
        onRetry={retryMore}
      />
    );
  };
  // read from the offline database once per draw, and only when it is shown
  const showSynced = InternetStatus && orderCount !== "";
  const cachedCount = showSynced ? 0 : getTodayDriverOrdersList()?.length;

  return (
    <React.Fragment>
      <View style={styles.container}>
        {loading && !AllOrderList?.length ? (
          <ListStateView state="loading" />
        ) : (
          <View style={styles.container}>
            <View
              style={[styles.container, { marginBottom: 20, marginTop: 5 }]}
            >
              {showSynced ? (
                <Text
                  style={styles.textContainer}
                >{`${syncOrderCount} today\'s order(s) are synced out of ${orderCount}`}</Text>
              ) : cachedCount > 0 ? (
                <Text style={styles.textContainer}>{`${cachedCount} today\'s order(s) are cached offline`}</Text>
              ) : (
                <></>
              )}
              <FlatList
                data={AllOrderList}
                keyExtractor={(item, index) => index + ""}
                extraData={AllOrderList}
                refreshControl={
                  <RefreshControl
                    refreshing={loading && !loadingMore.current}
                    onRefresh={() => OnRefreshList()}
                  />
                }
                ListFooterComponent={RenderFootorComponent}
                onEndReached={() =>
                  NextPageUrl === null ? false : OnReachEnd()
                }
                onEndReachedThreshold={0.4}
                contentContainerStyle={{ flexGrow: 1 }}
                windowSize={7}
                removeClippedSubviews={true}
                ListEmptyComponent={RenderOrderListEmpty}
                renderItem={RenderOrderData}
              />
            </View>
          </View>
        )}
      </View>
    </React.Fragment>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  textContainer: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    alignSelf: "center",
    backgroundColor: primaryColor,
    borderRadius: 13,
    color: whiteColor,
  },
});

export default DriverOrderList;
