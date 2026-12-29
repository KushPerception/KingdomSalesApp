import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useRef, useState } from "react";
import {
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { CancelIcon, CancelSiteIcon } from "../../Images/index";
import { GetStocksByDivision } from "../../utility/ApiHelpers/StagingApis";
import { W, fonts } from "../../utility/GlobalStyles";
import {
  BlackColor,
  darkGreyTextColor,
  lightGreyColor,
  lightGreyTextInputColor,
  whiteColor,
} from "../../utility/colors";
import { formatPrice } from "../../utility/helpers";
import ListSeparator from "../CommonComponents/ListSeparator";
import useDebouncedCallback from "../../hooks/useDebouncedCallback";
import AppTextInput from './AppTextInput';
import ListStateView from './ListStateView';
import ListFooter from './ListFooter';
import useRetryOnReconnect from '../../hooks/useRetryOnReconnect';
import { appendNew, showRefreshFailed } from '../../utility/listHelpers';

const StockListModal = (props) => {
  // Props
  let {
    Division,
    CloseStockModal,
    SetStockNameFunc,
    CreditOrder,
    CustomerName,
    SiteName,
  } = props;

  // States
  const [UserToken, setUserToken] = useState(null);
  const [StockList, setStockList] = useState([]);
  const [loading, setloading] = useState(true);
  const [StockName, setStockName] = useState("");
  const [Page, setPage] = useState(1);
  const [NextPageUrl, setNextPageUrl] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [SearchList, setSearchList] = useState(false);
  const inputRef = useRef();
  // only the latest request may update the screen
  const latest = useRef(0);
  const isFetching = useRef(false);
  // the full screen loader is only for the first load, so that later reloads
  // do not remove the search box and close the keyboard
  const hasLoaded = useRef(false);
  const [debounce, cancelDebounce] = useDebouncedCallback();

  // Effect
  useEffect(() => {
    if (SearchList === true && Page === 1) {
      return false;
    } else if (Page === 1) {
      console.log("Effect Page", Page);
      getData();
    }
  }, [Page, SearchList]);

  const getData = async () => {
    try {
      const UserToken = await AsyncStorage.getItem("access_token");
      setloading(true);
      if (UserToken !== null) {
        setUserToken(UserToken);
        GetStockListing(UserToken, Division, StockName, Page, SearchList);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const StockListCallback = (response, SearchList, requested) => {
    console.log("SearchList=========", SearchList);
    if (SearchList === true) {
      setNextPageUrl(response?.pagination?.next_page_url);
      setStockList(response?.data);
    } else if (requested === 1) {
      setNextPageUrl(response?.pagination?.next_page_url);
      setStockList(response?.data);
    } else {
      setNextPageUrl(response?.pagination?.next_page_url);
      const NewStockList = appendNew(StockList, response.data);
      setStockList(NewStockList);
    }
  };

  const GetStockListing = async (
    UserToken,
    Division,
    StockName,
    Page,
    SearchList,
    pulled
  ) => {
    const id = ++latest.current;
    setRefreshing(!!pulled);
    isFetching.current = true;
    setLoadFailed(false);
    setLoadMoreFailed(false);
    const onFailure = () => {
      if (id === latest.current) {
        // a failed pull to refresh keeps the rows
        if (pulled) {
          showRefreshFailed();
          setLoadFailed(!StockList.length);
          return;
        }
        // old results must not pass for the answer to a failed search
        if (SearchList === true) {
          setStockList([]);
        } else if (Page > 1) {
          setLoadMoreFailed(true);
          return;
        }
        setLoadFailed(true);
      }
    };
    const onResponse = (response, searched) => {
      if (id === latest.current) {
        StockListCallback(response, searched, Page);
        if (searched !== true) {
          setPage(Page + 1);
        }
      }
    };
    const onLoading = value => {
      if (id !== latest.current) {
        return;
      }
      if (!value) {
        isFetching.current = false;
        hasLoaded.current = true;
        setRefreshing(false);
      }
      setloading(value);
    };
    if (SearchList === true) {
      let StockObject = {
        Division: Division,
        UserToken: UserToken,
        StockName: StockName,
        Page: 1,
        SearchList: SearchList,
        OrderType: CreditOrder === true ? "CREDIT" : "CASH",
        CustomerName: CustomerName,
        SiteName: SiteName,
      };

      console.log("StockObject ==== ", StockObject);
      GetStocksByDivision(StockObject, onResponse, onLoading, onFailure);
    } else {
      let StockObject = {
        Division: Division,
        UserToken: UserToken,
        StockName: StockName,
        Page: Page,
        SearchList: SearchList,
        OrderType: CreditOrder === true ? "CREDIT" : "CASH",
        CustomerName: CustomerName,
        SiteName: SiteName,
      };

      GetStocksByDivision(StockObject, onResponse, onLoading, onFailure);
    }
  };

  const OnChageStockname = async (stockname) => {
    if (stockname !== "") {
      setPage("");
      setSearchList(true);
      setStockName(stockname);
      latest.current += 1;
      debounce(() =>
        GetStockListing(UserToken, Division, stockname, 1, true)
      );
    } else {
      clearInput();
    }
  };

  const OnClickCloseModal = async () => {
    clearInput();
    CloseStockModal();
  };

  const clearInput = async () => {
    cancelDebounce();
    latest.current += 1;
    isFetching.current = false;
    setPage(1);
    setStockName("");
    setSearchList(false);
    if (inputRef.current) {
      inputRef.current.clear();
    }
  };

  // after a failed search or first page. Page has not moved on, so it is the same one
  const retryStocks = () => {
    setloading(true);
    GetStockListing(UserToken, Division, StockName, Page, SearchList);
  };

  const OnReachEnd = async (Division, SearchList) => {
    // search results come in one page
    // nothing to add to until a first page has arrived
    if (
      SearchList === true ||
      isFetching.current ||
      loadMoreFailed ||
      !NextPageUrl
    ) {
      return;
    }
    setloading(true);
    GetStockListing(UserToken, Division, StockName, Page, false);
  };

  //Renders
  const renderSeparator = () => {
    return <ListSeparator />;
  };

  // page 1 of what is on screen: the search, or the whole list
  const onRefresh = () =>
    GetStockListing(UserToken, Division, StockName, 1, SearchList, true);

  useRetryOnReconnect(
    (loadFailed && !StockList.length) || loadMoreFailed,
    retryStocks
  );

  const RenderFootorComponent = () => {
    return (
      <ListFooter
        loading={
          loading && !refreshing && StockList.length > 0 && SearchList !== true
        }
        failed={loadMoreFailed}
        onRetry={retryStocks}
      />
    );
  };

  const RenderCustomerData = ({ item, index }) => {
    return (
      <TouchableOpacity
        onPress={() =>
          SetStockNameFunc(
            item?.STOCKNAME,
            item?.STOCKCODE,
            item?.CASHRATE,
            formatPrice(item?.CASHRATE, CreditOrder)
          )
        }
        style={styles.StockItemTouch}
      >
        <View style={{ width: "80%" }}>
          <Text>
            {item?.STOCKNAME} ({formatPrice(item?.CASHRATE, CreditOrder)})
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.ModalContainer}>
      {loading && !hasLoaded.current ? (
        <ListStateView state="loading" />
      ) : (
        <View style={{ flex: 1 }}>
          <View style={styles.HeaderRowTitleClose}>
            <Text style={styles.HeaderTitleText}>Stock List</Text>
            <TouchableOpacity
              onPress={() => OnClickCloseModal()}
              style={styles.CancelIconTouch}
            >
              <Image source={CancelIcon} style={styles.CancelIconStyle} />
            </TouchableOpacity>
          </View>
          {/* <ListSeparator/> */}
          <View style={styles.CenterTopMargin}>
            <AppTextInput
              ref={inputRef}
              style={styles.TextInputWidth}
              placeholder={"Search Stock Items"}
              placeholderTextColor={lightGreyTextInputColor}
              underlineColorAndroid="transparent"
              clearTextOnFocus={true}
              onFocus={() => setStockName("")}
              value={StockName}
              onChangeText={(StockName) => OnChageStockname(StockName)}

              // renderRightAccessory = {()=>RenderCustomerCancel()}
            />
            {StockName === "" ? (
              <View style={styles.InputCancelIconTouch} />
            ) : (
              <TouchableOpacity
                onPress={() => clearInput(UserToken, Division, "")}
                style={styles.InputCancelIconTouch}
              >
                <Image source={CancelSiteIcon} style={styles.CancelIconStyle} />
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.FlatlistContainer}>
            <FlatList
              keyboardShouldPersistTaps="handled"
              data={StockList}
              extraData={StockList}
              keyExtractor={(item, index) => index + ""}
              ListFooterComponent={RenderFootorComponent}
              onEndReached={() =>
                NextPageUrl === null ? false : OnReachEnd(Division, SearchList)
              }
              onEndReachedThreshold={0.4}
              removeClippedSubviews={true}
              ItemSeparatorComponent={renderSeparator}
              ListEmptyComponent={
                <ListStateView
                  state={
                    loadFailed ? "error" : loading ? "loading" : "empty"
                  }
                  message={
                    loadFailed ? "Unable to load stock items." : "No Stock Found"
                  }
                  onRetry={retryStocks}
                />
              }
              contentContainerStyle={{ flexGrow: 1 }}
              refreshing={refreshing}
              onRefresh={onRefresh}
              windowSize={7}
              renderItem={RenderCustomerData}
            />
          </View>
        </View>
      )}
    </View>
  );
};
const styles = StyleSheet.create({
  ModalContainer: {
    flex: 0.9,
    backgroundColor: whiteColor,
  },
  HeaderRowTitleClose: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 25,
  },
  CancelIconStyle: {
    width: 18,
    height: 18,
  },
  CancelIconTouch: {
    width: 50,
    height: 50,
  },
  HeaderTitleText: {
    color: darkGreyTextColor,
    fontFamily: fonts.Font_Bold,
    fontSize: 16,
    paddingLeft: 20,
  },
  FlatlistContainer: {
    flex: 1,
    marginTop: 20,
  },
  FlatlistItemTouch: {
    width: "100%",
    flexDirection: "row",
    height: 50,
    alignItems: "center",
  },
  CustomerCodeText: {
    color: lightGreyColor,
    paddingLeft: 20,
    paddingRight: 10,
    fontFamily: fonts.Font_Medium,
  },
  CustomerNameWidth: {
    width: "65%",
  },
  CenterTopMargin: {
    alignItems: "center",
    flexDirection: "row",
    marginLeft: 20,
  },
  TextInputWidth: {
    width: W(260),
    height: 40,
    borderWidth: 1,
    borderBottomColor: lightGreyTextInputColor,
    borderColor: whiteColor,
    color: BlackColor,
  },
  InputCancelIconTouch: {
    borderColor: whiteColor,
    borderWidth: 1,
    height: 40,
    width: 40,
    justifyContent: "center",
    borderBottomColor: lightGreyTextInputColor,
  },
  StockItemTouch: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    marginBottom: 10,
  },
});

export default StockListModal;
