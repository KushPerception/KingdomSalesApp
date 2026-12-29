import AsyncStorage from '@react-native-async-storage/async-storage';
import useInternetStatus from '../../../hooks/useInternetStatus';
import moment from 'moment';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Alert,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import DatePicker from 'react-native-date-picker';
import usePaginatedList from '../../../hooks/usePaginatedList';
import { fetchMaterialRequestList } from '../../../utility/ApiHelpers/MaterialRequestApi';
import { BlackColor, primaryColor } from '../../../utility/colors';
import FabButton from '../../CommonComponents/FabButton';
import HeaderComponent from '../../CommonComponents/Header';
import OfflineNotice from '../../CommonComponents/OfflineNotice';
import MaterialRequestTab from './Components/MaterialRequestTab';
import AppTextInput from '../../CommonComponents/AppTextInput';
import ListStateView from '../../CommonComponents/ListStateView';
import ListFooter from '../../CommonComponents/ListFooter';

const SEARCH_BY_OPTIONS = ['MRNO', 'Division', 'Dept'];

const MaterialRequestList = props => {
  const tokenRef = useRef(null);
  const [internetStatus, setInternetStatus] = useInternetStatus();

  const [fromDate, setFromDate] = useState(
    new Date(new Date().setMonth(new Date().getMonth() - 1)),
  );
  const [toDate, setToDate] = useState(new Date());
  const [showFromPicker, setShowFromPicker] = useState(false);
  const [showToPicker, setShowToPicker] = useState(false);

  const [searchBy, setSearchBy] = useState('MRNO');
  const [showDropdown, setShowDropdown] = useState(false);
  const [keyword, setKeyword] = useState('');
  const isFirstRun = useRef(true);

  const [refreshing, setRefreshing] = useState(false);

  const { list, loading, footerLoading, loadMoreFailed, retryMore, error, retry, search, loadMore, refresh, sync } =
    usePaginatedList({
      fetchPage: (filters, page) =>
        fetchMaterialRequestList(tokenRef.current, filters, page),
    });

  const buildFilters = () => ({
    from_date: moment(fromDate).format('YYYY-MM-DD'),
    to_date: moment(toDate).format('YYYY-MM-DD'),
    division: searchBy === 'Division' ? keyword : '',
    dept: searchBy === 'Dept' ? keyword : '',
    mrno: searchBy === 'MRNO' ? keyword : '',
  });


  useEffect(() => {
    (async () => {
      tokenRef.current = await AsyncStorage.getItem('access_token');
      search(buildFilters());
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    const timer = setTimeout(() => {
      search(buildFilters());
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyword, searchBy, fromDate, toDate]);

  // shows a newly submitted or edited request on return
  useFocusEffect(
    useCallback(() => {
      // no token yet means the first load has not started
      if (tokenRef.current) {
        sync();
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const handleLogout = () => {
    Alert.alert('Hold on!', 'Are you sure you want to Logout from App?', [
      { text: 'NO', style: 'cancel' },
      {
        text: 'YES',
        onPress: async () => {
          await AsyncStorage.clear();
          props.navigation.replace('Login');
        },
      },
    ]);
  };

  const openItem = item => {
    // MRs created in the ERP have no matching records in our DB, so they
    // can be neither viewed nor edited from the app.
    const flag = item?.is_from_mobile_app;
    if (flag === false || flag === 0 || flag === '0' || flag === 'false') {
      Alert.alert(
        'Not Available',
        'This Material Request was created in the ERP and cannot be viewed or edited from the mobile app.',
      );
      return;
    }
    props.navigation.navigate('MaterialRequestForm', {
      mrno: item.MRNO,
      readOnly: !item?.is_editable,
    });
  };

  return (
    <View style={styles.container}>
      <HeaderComponent
        HomeScreenHeader={true}
        Title="Material Requests"
        onPressRight2={handleLogout}
      />
      <FabButton
        onPress={() => props.navigation.navigate('MaterialRequestForm')}
      />
      <OfflineNotice
        isConnected={internetStatus}
        setIsConnected={setInternetStatus}
      />

      {/* Date Row */}
      <View style={styles.dateRow}>
        <Text style={styles.dateLabel}>From</Text>
        <TouchableOpacity
          style={styles.dateButton}
          onPress={() => setShowFromPicker(true)}
        >
          <Text style={styles.dateText}>
            {moment(fromDate).format('DD/MM/YYYY')}
          </Text>
        </TouchableOpacity>
        <Text style={styles.dateLabel}>To</Text>
        <TouchableOpacity
          style={styles.dateButton}
          onPress={() => setShowToPicker(true)}
        >
          <Text style={styles.dateText}>
            {moment(toDate).format('DD/MM/YYYY')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Search Row */}
      <View style={styles.searchRow}>
        {/* Dropdown on the LEFT */}
        <TouchableOpacity
          style={styles.dropdownButton}
          onPress={() => setShowDropdown(true)}
        >
          <Text style={styles.dropdownButtonText}>{searchBy}</Text>
          <Text style={styles.dropdownArrow}>▾</Text>
        </TouchableOpacity>
        {/* Search input in the MIDDLE */}
        <AppTextInput
          style={styles.searchInput}
          placeholder={`Search by ${searchBy}`}
          value={keyword}
          onChangeText={setKeyword}
        />
      </View>

      {/* Dropdown Modal */}
      <Modal
        transparent
        visible={showDropdown}
        animationType="fade"
        onRequestClose={() => setShowDropdown(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          onPress={() => setShowDropdown(false)}
        >
          <View style={styles.dropdownMenu}>
            {SEARCH_BY_OPTIONS.map(option => (
              <TouchableOpacity
                key={option}
                style={[
                  styles.dropdownItem,
                  searchBy === option && styles.dropdownItemActive,
                ]}
                onPress={() => {
                  setSearchBy(option);
                  setShowDropdown(false);
                }}
              >
                <Text
                  style={[
                    styles.dropdownItemText,
                    searchBy === option && styles.dropdownItemTextActive,
                  ]}
                >
                  {option}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Date Pickers */}
      <DatePicker
        modal
        open={showFromPicker}
        date={fromDate}
        mode="date"
        maximumDate={toDate}
        onConfirm={date => {
          setFromDate(date);
          setShowFromPicker(false);
        }}
        onCancel={() => setShowFromPicker(false)}
      />
      <DatePicker
        modal
        open={showToPicker}
        date={toDate}
        mode="date"
        minimumDate={fromDate}
        maximumDate={new Date()}
        onConfirm={date => {
          setToDate(date);
          setShowToPicker(false);
        }}
        onCancel={() => setShowToPicker(false)}
      />

      {loading && list.length === 0 ? (
        <ListStateView state="loading" />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(_, index) => index + ''}
          renderItem={({ item }) => (
            <MaterialRequestTab item={item} onPress={openItem} />
          )}
          contentContainerStyle={styles.grow}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          windowSize={7}
          ListFooterComponent={
            <ListFooter
              loading={footerLoading}
              failed={loadMoreFailed}
              onRetry={retryMore}
            />
          }
          ListEmptyComponent={
            <ListStateView
              state={error ? 'error' : 'empty'}
              message={
                error
                  ? 'Unable to load Material Requests.'
                  : 'No Material Requests found.'
              }
              onRetry={retry}
            />
          }
          removeClippedSubviews={true}
          extraData={list}
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await refresh(buildFilters());
            setRefreshing(false);
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  // room under the last row for the + button
  grow: { flexGrow: 1, paddingBottom: 88 },
  container: { flex: 1 },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 10,
    marginTop: 10,
    gap: 6,
  },
  dateLabel: {
    fontSize: 13,
    color: BlackColor,
    fontWeight: '600',
  },
  dateButton: {
    height: 36,
    borderColor: 'gray',
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 10,
    justifyContent: 'center',
    flex: 1,
  },
  dateText: { fontSize: 13, color: BlackColor },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 10,
  },
  searchInput: {
    flex: 1,
    height: 40,
    borderColor: 'gray',
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 10,
    marginRight: 5,
  },
  dropdownButton: {
    height: 40,
    borderColor: 'gray',
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: 80,
    marginRight: 5,
  },
  dropdownButtonText: { fontSize: 13, color: BlackColor },
  dropdownArrow: { fontSize: 12, color: 'gray' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.2)',
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
    paddingTop: 140,
    paddingLeft: 10,
  },
  dropdownMenu: {
    backgroundColor: 'white',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#ddd',
    minWidth: 120,
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  dropdownItem: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  dropdownItemActive: {
    backgroundColor: primaryColor,
  },
  dropdownItemText: { fontSize: 14, color: BlackColor },
  dropdownItemTextActive: { color: 'white' },
});

export default MaterialRequestList;
