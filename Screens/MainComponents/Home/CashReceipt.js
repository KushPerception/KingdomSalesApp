// CashReceipt.js
import AsyncStorage from "@react-native-async-storage/async-storage";
import useInternetStatus from "../../../hooks/useInternetStatus";
import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  AddPurpleIcon,
  CalenderIcon,
  CancelIcon,
  EditIcon,
  PrintIcon,
  searchIcon,
} from "../../../Images";
import {
  getCashReceiptList,
  getCompaniesList,
} from "../../../utility/ApiHelpers/StagingApis";
import {
  BlackColor,
  modalBackgroundColor,
  primaryColor,
} from "../../../utility/colors";
import ButtonWithLoader from "../../CommonComponents/ButtonLoader";
import HeaderComponent from "../../CommonComponents/Header";
import LoaderComponent from "../../CommonComponents/LoaderComponent";
import OfflineNotice from "../../CommonComponents/OfflineNotice";
import moment from "moment";
import { W } from "../../../utility/GlobalStyles";
import DatePicker from 'react-native-date-picker';
import CompanyDropdownComponent from "../../CommonComponents/CompanyDropdownComponent";
import AppTextInput from '../../CommonComponents/AppTextInput';
import LoadError from '../../CommonComponents/LoadError';

// outside the screen and memoised, so typing in the search box does not redraw
// every row
const CashReceiptRow = React.memo(({ item, navigation }) => {
  return (
    <View
      style={{
        flexDirection: "column",
        borderBottomWidth: 0.5,
        borderBottomColor: modalBackgroundColor,
      }}
    >
      <View
        style={{
          flexDirection: "column",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            justifyContent: "space-between",
            padding: 25,
          }}
        >
          <View
            style={{
              flexDirection: "column",
              alignItems: "flex-start",
              justifyContent: "space-between",
              padding: 25,
            }}
          >
            <Text
              style={{ paddingTop: 5, fontSize: 16 }}
            >{`No: ${item?.RCPNO}`}</Text>
            <Text style={{ paddingTop: 2, fontSize: 16 }}>{`Date: ${moment(
              item?.ReceiptDate
            ).format("YYYY-MM-DD")}`}</Text>
            <Text
              style={{ paddingTop: 2, fontSize: 16 }}
            >{`Customer: ${item.CustName}`}</Text>
            <Text
              style={{ paddingTop: 2, fontSize: 16 }}
            >{`Amount: ${item.Amount}`}</Text>
          </View>
          <View>
            <TouchableOpacity
              onPress={() => {
                navigation.navigate("DriverCashReceipt", {
                  SLNO: item?.SLNO,
                });
              }}
              style={{ padding: 5 }}
            >
              <Image
                resizeMode={"contain"}
                source={PrintIcon}
                style={{ width: 24, height: 24 }}
              />
            </TouchableOpacity>
            {item.Printed == null || item.Printed == false ? (
              <TouchableOpacity
                onPress={() => {
                  navigation.navigate("EditCashReceipt", {
                    cashReceipt: item,
                  });
                }}
                style={{ padding: 5, paddingTop: 20 }}
              >
                <Image
                  resizeMode={"contain"}
                  source={EditIcon}
                  style={{ width: 24, height: 24 }}
                />
              </TouchableOpacity>
            ) : (
              <></>
            )}
          </View>
        </View>
      </View>
    </View>
  );
});

const CashReceipt = (props) => {
  //Effect
  const [InternetStatus, setInternetStatus] = useInternetStatus();
  const [cashReceiptList, setCashReceiptList] = useState([]);
  const [companiesList, setCompaniesList] = useState([]);
  const [company, setCompany] = useState("");
  const [keyword, setKeyword] = useState("");
  const [UserToken, setUserToken] = useState("");
  const [Page, setPage] = useState(1);
  const [footerLoading, setFooterLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const listRequest = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const [noMorePage, setNoMorePage] = useState(false);
  const [isCompanyModalVisible, setIsCompanyModalVisible] = useState(false);
  const [ShowDatePicker, setShowDatePicker] = useState(false);
  const [filterDate, setFilterDate] = useState(null);


  // useEffect(() => {
  //   // Check if there's a refreshData callback passed from navigation
  //   const refreshDataCallback = props.route.params?.refreshData;
  //   if (refreshDataCallback) {
  //     console.log("calllews");
  //     setCompaniesList([]);
  //     getData();
  //   }
  // }, [props.route.params?.refreshData]);

  useEffect(() => {
    getData();
  }, []);

  // coming back from print, edit or create: reload quietly, keeping filters
  const applied = useRef(null);
  const generation = useRef(0);
  const onFocusRef = useRef(null);

  useEffect(
    () =>
      props.navigation.addListener("focus", () => onFocusRef.current?.()),
    [props.navigation]
  );

  const refreshInBackground = async () => {
    const pagesShown = noMorePage ? Page : Page - 1;
    if (!applied.current || loading || footerLoading) {
      return;
    }
    const startedAt = generation.current;
    const { company, keyword, filterDate } = applied.current;
    try {
      const token = await AsyncStorage.getItem("access_token");
      let rows = [];
      let pageNo = 0;
      let isLast = false;
      do {
        pageNo += 1;
        await getCashReceiptList(
          token,
          company,
          keyword,
          filterDate,
          [],
          (data) => (rows = rows.concat(data)),
          pageNo,
          () => {},
          undefined,
          (value) => (isLast = value),
          undefined
        );
      } while (!isLast && pageNo < pagesShown);
      if (startedAt !== generation.current) {
        return;
      }
      setCashReceiptList(rows);
      setNoMorePage(isLast);
      setPage(isLast ? pageNo : pageNo + 1);
    } catch (e) {
      // keep what is on screen
      console.log(e);
    }
  };
  onFocusRef.current = refreshInBackground;

  const getData = async () => {
    setLoadFailed(false);
    setLoading(true);
    try {
      const UserToken = await AsyncStorage.getItem("access_token");
      if (UserToken !== null) {
        setUserToken(UserToken);

        // Fetch division list
        const companiesResponse = await getCompaniesList(UserToken);
        const campaniesData = companiesResponse?.data;
        console.log({ campaniesData });
        setCompaniesList(campaniesData);
        if (campaniesData?.length > 0) {
          // Set the division state to the first division in the list
          setCompany(campaniesData[0].Division);
          // Fetch cash receipt list using the first division
          await getCashReceipts(
            campaniesData[0].Division, // Pass the first division as the parameter
            keyword,
            filterDate,
            cashReceiptList,
            Page,
            setLoading
          );
        }
      }
    } catch (e) {
      console.error(e);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const getCashReceipts = async (
    company,
    keyword,
    filterDate,
    cashReceiptList,
    Page,
    setLoading
  ) => {
    const id = ++listRequest.current;
    setLoadFailed(false);
    generation.current += 1;
    applied.current = { company, keyword, filterDate };
    // a newer request replaces this one, so a late reply must not touch the screen
    const latest = (set) =>
      set &&
      ((value) => {
        if (id === listRequest.current) {
          set(value);
        }
      });
    const UserToken = await AsyncStorage.getItem("access_token");
    try {
      await getCashReceiptList(
        UserToken,
        company,
        keyword,
        filterDate,
        cashReceiptList,
        latest(setCashReceiptList),
        Page,
        latest(setPage),
        latest(setFooterLoading),
        latest(setNoMorePage),
        latest(setLoading)
      );
    } catch (e) {
      // shown only while the list is empty, so rows already there stay
      console.log(e);
      if (id === listRequest.current) {
        setLoadFailed(true);
      }
    }
  };

  // Load More, refresh and Retry stay on what was last searched, not on what
  // has since been typed or picked without searching
  const searchAgain = (rows, page) => {
    const last = applied.current;
    return getCashReceipts(
      last.company,
      last.keyword,
      last.filterDate,
      rows,
      page,
      setLoading
    );
  };

  const RenderFootorComponent = () => {
    return cashReceiptList?.length > 0 ? (
      //Footer View with Load More button
      noMorePage === false ? (
        <View style={styles.footer}>
          <ButtonWithLoader
            onPress={async () => {
              // the pull to refresh in progress will replace these rows
              if (refreshing) {
                return;
              }
              await searchAgain(cashReceiptList, Page);
            }}
            title={"Load More"}
            loading={footerLoading}
          />
        </View>
      ) : null
    ) : (
      <View style={{ marginVertical: 20 }}>
        <ActivityIndicator color="black" size="large" />
      </View>
    );
  };

  const renderRow = useCallback(
    ({ item }) => <CashReceiptRow item={item} navigation={props.navigation} />,
    [props.navigation]
  );

  const toggleDivisionModal = () => {
    setIsCompanyModalVisible(!isCompanyModalVisible);
  };

  const onChangeFilterDate = (selectedValue) => {
    setShowDatePicker(!ShowDatePicker);
    setFilterDate(selectedValue);
  };

  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

  const clearRefDate = () => {
    setFilterDate(null);
  };

  return (
    <View style={styles.container}>
      <HeaderComponent
        BackTitle={true}
        Title={"Cash Receipt"}
        onBackPress={() => props.navigation.goBack()}
      />
      <OfflineNotice
        isConnected={InternetStatus}
        setIsConnected={setInternetStatus}
      />
      {isCompanyModalVisible && (
        <CompanyDropdownComponent
          companyList={companiesList}
          isModalVisible={isCompanyModalVisible}
          setIsModalVisible={setIsCompanyModalVisible}
          onSelectDivision={(item) => {
            setCompany(item.Division);
            toggleDivisionModal();
          }}
        />
      )}
      {ShowDatePicker && (
        <DatePicker
          modal
          open={ShowDatePicker}
          date={filterDate ? new Date(filterDate) : new Date()}
          mode="date"
          minimumDate={oneYearAgo}
          maximumDate={new Date()}
          onConfirm={onChangeFilterDate}
          onCancel={() => setShowDatePicker(!ShowDatePicker)}
        />
      )}
      <View style={styles.filterContainer}>
        {/* Division Dropdown */}
        <TouchableOpacity
          style={styles.divisionSelect}
          onPress={toggleDivisionModal}
        >
          <Text>{company}</Text>
        </TouchableOpacity>
        <View style={styles.filterContainer}>
          <TouchableOpacity
            onPress={() => setShowDatePicker(!ShowDatePicker)}
            style={{ ...styles.DateButtonStyle, width: W(200) }}
          >
            <Text style={styles.DivisionNameTextStyle}>
              {filterDate ? moment(filterDate).format("LL") : "Date"}
            </Text>
            <Image
              resizeMode="contain"
              source={CalenderIcon}
              style={styles.CalenderIconStyle}
            />
            {filterDate && (
              <TouchableOpacity onPress={clearRefDate}>
                <Image
                  resizeMode="contain"
                  source={CancelIcon}
                  style={styles.CalenderIconStyle}
                />
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        </View>
      </View>
      <View style={styles.filterContainer}>
        {/* Keyword Search Input */}
        <AppTextInput
          style={styles.keywordInput}
          placeholder="Search"
          value={keyword}
          onChangeText={(text) => setKeyword(text)}
        />
        {/* Search Button */}
        <TouchableOpacity
          onPress={() => {
            setCashReceiptList([]);
            // Call the getCashReceipts API with selected division and keyword
            getCashReceipts(company, keyword, filterDate, [], 1, setLoading);
          }}
          style={{
            marginLeft: 5,
            marginRight: 5,
            height: 40,
            backgroundColor: primaryColor,
            justifyContent: "center",
            alignItems: "center",
            borderColor: primaryColor,
            borderWidth: 1,
            borderRadius: 5,
            paddingHorizontal: 10,
          }}
        >
          <Image source={searchIcon} style={{ width: 25, height: 25 }} />
        </TouchableOpacity>
      </View>
      {cashReceiptList.length > 0 ? (
        <View style={[styles.container, { marginBottom: 20, marginTop: 5 }]}>
          <FlatList
            data={cashReceiptList}
            keyExtractor={(item, index) => index + ""}
            ListFooterComponent={RenderFootorComponent()}
            onEndReachedThreshold={1}
            removeClippedSubviews={true}
            extraData={cashReceiptList}
            renderItem={renderRow}
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await searchAgain([], 1);
              } catch (e) {
                console.log(e);
              } finally {
                setRefreshing(false);
              }
            }}
          />
        </View>
      ) : loadFailed && loading === false ? (
        <LoadError
          onRetry={() =>
            // without the dropdown list there is nothing to search in yet
            companiesList?.length ? searchAgain([], 1) : getData()
          }
        />
      ) : !cashReceiptList.length > 0 && loading === false ? (
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Text>{"No Cash Receipt(s) found.."}</Text>
        </View>
      ) : (
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <LoaderComponent />
        </View>
      )}
      <View
        style={{
          flexDirection: "column",
          position: "absolute",
          bottom: 20,
          right: 25,
          justifyContent: "flex-end",
          alignItems: "flex-end",
        }}
      >
        <TouchableOpacity
          onPress={() => {
            props.navigation.navigate("CreateCashReceipt");
          }}
        >
          <Image source={AddPurpleIcon} style={{ width: 60, height: 60 }} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default CashReceipt;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  filterContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    margin: 10,
  },
  keywordInput: {
    flex: 1,
    marginLeft: 10,
    marginRight: 10,
    height: 40,
    borderColor: "gray",
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 10,
  },
  footer: {
    padding: 10,
    justifyContent: "center",
    alignItems: "center",
    flexDirection: "row",
  },
  CalenderIconStyle: {
    width: 18,
    height: 18,
    marginBottom: 4,
  },
  filterContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    margin: 10,
  },
  divisionSelect: {
    flex: 1,
    marginLeft: 5,
    marginRight: 5,
    height: 40,
    borderColor: "gray",
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 10,
    justifyContent: "center",
  },
  keywordInput: {
    flex: 1,
    marginLeft: 5,
    marginRight: 5,
    height: 40,
    borderColor: "gray",
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 10,
  },
  DateButtonStyle: {
    borderColor: BlackColor,
    marginLeft: 10,
    marginRight: 10,
    height: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignSelf: "center",
    borderColor: "gray",
    borderWidth: 1,
    borderRadius: 5,
    padding: 10,
  },
});
