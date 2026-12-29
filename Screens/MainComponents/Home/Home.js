import AsyncStorage from '@react-native-async-storage/async-storage';
import useInternetStatus from '../../../hooks/useInternetStatus';
import React, { useEffect, useState, useRef } from 'react';
import {
  Alert,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { AddPurpleIcon, searchIcon } from '../../../Images/index';
import {
  GetAllOrdersFromServer,
  logoutUser,
} from '../../../utility/ApiHelpers/StagingApis';
import { W, fonts } from '../../../utility/GlobalStyles';
import {
  lightGreyTextColor,
  primaryColor,
  whiteColor,
} from '../../../utility/colors';
import Strings from '../../../utility/strings';
import HeaderComponent from '../../CommonComponents/Header';
import OfflineNotice from '../../CommonComponents/OfflineNotice';
import HomeListCard from './HomeListCard';
import DeviceInfo from 'react-native-device-info';
import fetchPages from '../../../utility/fetchPages';
import sameData from '../../../utility/sameData';
import ListStateView from '../../CommonComponents/ListStateView';
import ListFooter from '../../CommonComponents/ListFooter';
import useRetryOnReconnect from '../../../hooks/useRetryOnReconnect';
import { appendNew, showRefreshFailed } from '../../../utility/listHelpers';

const Home = props => {
  //Props

  //States
  const [AllOrderList, setAllOrderList] = useState([]);
  const [loading, setloading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);
  const [UserToken, setUserToken] = useState('');
  const [AccessInvoices, setAccessInvoices] = useState('');
  const [VersionBuild, setVersionBuild] = useState(0.0);
  const [Page, setPage] = useState(1);
  const isFetching = useRef(false);
  const loadingMore = useRef(false);
  // for the background refresh when the screen is opened again
  const pagesShown = useRef(0);
  const generation = useRef(0);
  const listRef = useRef([]);
  const onFocusRef = useRef(null);
  const [NextPageUrl, setNextPageUrl] = useState('');
  //Effect
  const [InternetStatus, setInternetStatus] = useInternetStatus();

  useEffect(() => {
    const unsubscribe = props.navigation.addListener('focus', () => {
      // The screen is focused
      // Call any action
      console.log('Focus called');
      onFocusRef.current?.();
      //getData();
    });

    // Return the function to unsubscribe from the event so it gets removed on unmount
    return unsubscribe;
  }, [props.navigation]);

  // reload once the connection is back, including after a failed first load
  const wasOffline = useRef(false);
  useEffect(() => {
    if (!InternetStatus) {
      wasOffline.current = true;
    } else if (wasOffline.current) {
      wasOffline.current = false;
      onFocusRef.current?.();
    }
  }, [InternetStatus]);

  useEffect(() => {
    if (Page === 1) {
      getData();
    }
  }, [Page]);

  const getData = async () => {
    try {
      console.log('Get Data Called');
      const UserToken = await AsyncStorage.getItem('access_token');
      const accessInvoices = await AsyncStorage.getItem('access_invoices');
      setAccessInvoices(accessInvoices);
      setloading(true);
      if (UserToken !== null) {
        await setUserToken(UserToken);
        await GetAllOrdersList(UserToken, Page);
        GetBuildNumber();
      }
    } catch (e) {
      console.error(e);
    }
  };

  //Function

  const LogoutCallback = async response => {
    await AsyncStorage.removeItem('UserMPIN');
    await AsyncStorage.removeItem('userinfo');
    await AsyncStorage.removeItem('access_token');
    await AsyncStorage.removeItem('UserType');
    await AsyncStorage.removeItem('password');
    await AsyncStorage.removeItem('access_invoices');
    await AsyncStorage.getAllKeys().then(keys =>
      AsyncStorage.multiRemove(keys),
    );
    props.navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  };

  const OnClickLogout = () => {
    Alert.alert('Hold on!', 'Are you sure you want to Logout from App?', [
      {
        text: 'Cancel',
        onPress: () => null,
        style: 'cancel',
      },
      { text: 'YES', onPress: () => logoutUser(UserToken, LogoutCallback) },
    ]);
  };

  const OrderListCallback = response => {
    console.log('Order Listing', response);
    pagesShown.current = Page;
    setPage(Page + 1);
    if (Page === 1) {
      setNextPageUrl(response?.pagination?.next_page_url);
      setAllOrderList(response?.data);
    } else {
      setNextPageUrl(response?.pagination?.next_page_url);
      const NewOrderListList = appendNew(AllOrderList, response.data);
      setAllOrderList(NewOrderListList);
    }
  };

  const GetBuildNumber = () => {
    let version = DeviceInfo.getVersion();
    setVersionBuild(version);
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
    console.log('Get order listing called');
    let OrderObject = {
      UserToken: UserToken,
      page: Page,
    };
    GetAllOrdersFromServer(
      OrderObject,
      ifCurrent(OrderListCallback),
      ifCurrent(trackLoading),
      ifCurrent(() => onListFailed(Page)),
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
  useRetryOnReconnect(loadMoreFailed, retryMore);

  // a failed first load leaves Page at 1, where setPage(1) would do nothing
  const reloadFirstPage = () => (Page === 1 ? getData() : setPage(1));

  // asks the server again for everything on screen, without any spinner, and
  // updates the list only if something is different
  const refreshInBackground = async () => {
    if (isFetching.current) {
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
        GetAllOrdersFromServer(
          { UserToken: token, page },
          done,
          setLoading,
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
    }
  };
  listRef.current = AllOrderList;
  onFocusRef.current = refreshInBackground;

  // the list stays on screen while loading, so block repeat "load more" calls
  const trackLoading = value => {
    if (!value) {
      isFetching.current = false;
      loadingMore.current = false;
    }
    setloading(value);
  };

  const OnReachEnd = async () => {
    // a first page that failed is retried by pull to refresh, not by scrolling
    if (isFetching.current || !pagesShown.current || loadMoreFailed) {
      return;
    }
    loadingMore.current = true;
    setloading(true);
    GetAllOrdersList(UserToken, Page);
  };

  const OnRefreshList = () => {
    reloadFirstPage();
  };

  //Render

  const RenderOrderData = ({ item, index }) => {
    return (
      <HomeListCard
        OrderListItem={item}
        UserToken={UserToken}
        GetDataCallFunc={() => OnRefreshList()}
      />
    );
  };

  const RenderOrderListEmpty = () => (
    <ListStateView
      state={loadFailed ? 'error' : 'empty'}
      message={loadFailed ? 'Unable to load orders.' : 'No Data Found!'}
      onRetry={reloadFirstPage}
    />
  );

  const RenderFootorComponent = () => {
    return (
      <ListFooter
        loading={loading && loadingMore.current}
        failed={loadMoreFailed}
        onRetry={retryMore}
      />
    );
  };

  return (
    <View style={styles.container}>
      <HeaderComponent
        HomeScreenHeader={true}
        Title={'Recent Orders'}
        onPressRight2={OnClickLogout}
      />
      <OfflineNotice
        isConnected={InternetStatus}
        setIsConnected={setInternetStatus}
      />
      {loading && !AllOrderList?.length ? (
        <ListStateView state="loading" />
      ) : (
        <View style={styles.container}>
          <View style={[styles.container, { marginBottom: 20, marginTop: 5 }]}>
            <FlatList
              data={AllOrderList}
              keyExtractor={(item, index) => index + ''}
              refreshControl={
                <RefreshControl
                  refreshing={loading && !loadingMore.current}
                  onRefresh={() => OnRefreshList()}
                />
              }
              ListFooterComponent={RenderFootorComponent}
              onEndReached={() => (NextPageUrl === null ? false : OnReachEnd())}
              onEndReachedThreshold={0.4}
              contentContainerStyle={{ flexGrow: 1 }}
              windowSize={7}
              removeClippedSubviews={true}
              extraData={AllOrderList}
              ListEmptyComponent={RenderOrderListEmpty}
              renderItem={RenderOrderData}
            />
          </View>
          <View
            style={{
              flexDirection: 'column',
              position: 'absolute',
              bottom: 20,
              right: 25,
              justifyContent: 'flex-end',
              alignItems: 'flex-end',
            }}
          >
            <TouchableOpacity
              onPress={() => {
                props.navigation.navigate('AddEditScheduleOrder');
              }}
            >
              <Image source={AddPurpleIcon} style={{ width: 60, height: 60 }} />
            </TouchableOpacity>
            {AccessInvoices === 'true' && (
              <TouchableOpacity
                onPress={() => {
                  props.navigation.navigate('Invoice');
                }}
                style={{
                  backgroundColor: primaryColor,
                  justifyContent: 'flex-start',
                  alignItems: 'center',
                  borderRadius: 10,
                  width: W(110),
                  height: 50,
                  marginTop: 10,
                  flexDirection: 'row',
                  paddingHorizontal: 15,
                }}
              >
                <Image source={searchIcon} style={{ width: 20, height: 20 }} />
                <Text
                  style={{
                    color: whiteColor,
                    fontFamily: fonts.Lato_Regular,
                    fontSize: 16,
                    marginLeft: 7,
                  }}
                >
                  {'Invoice'}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => {
                props.navigation.navigate('CashReceipt');
              }}
              style={{
                backgroundColor: primaryColor,
                justifyContent: 'flex-start',
                alignItems: 'center',
                borderRadius: 10,
                width: W(140),
                height: 50,
                marginTop: 10,
                flexDirection: 'row',
                paddingHorizontal: 15,
              }}
            >
              <Image source={searchIcon} style={{ width: 20, height: 20 }} />
              <Text
                style={{
                  color: whiteColor,
                  fontFamily: fonts.Lato_Regular,
                  fontSize: 16,
                  marginLeft: 7,
                }}
              >
                {'Cash Receipt'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      <View style={{ marginBottom: 10 }}>
        <Text style={styles.VersionTextStyle}>
          {Strings.AppVersion} {VersionBuild}
        </Text>
      </View>
    </View>
  );
};
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  VersionTextStyle: {
    textAlign: 'center',
    color: lightGreyTextColor,
    marginTop: 2,
    fontSize: 12,
    fontFamily: fonts.Lato_Regular,
  },
});
export default Home;
