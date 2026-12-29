import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState, useRef } from 'react';
import {
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { searchIcon } from '../../../Images';
import { getMaterialRequestStocks } from '../../../utility/ApiHelpers/MaterialRequestApi';
import { BlackColor, primaryColor } from '../../../utility/colors';
import HeaderComponent from '../../CommonComponents/Header';
import AppTextInput from '../../CommonComponents/AppTextInput';
import ListStateView from '../../CommonComponents/ListStateView';
import useRetryOnReconnect from '../../../hooks/useRetryOnReconnect';
import { showRefreshFailed } from '../../../utility/listHelpers';

const MaterialRequestStockPicker = props => {
  const [stockCode, setStockCode] = useState('');
  const [stockName, setStockName] = useState('');
  const [stocks, setStocks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // only the latest search may update the list
  const latest = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      handleSearch();
    }, 400);
    return () => clearTimeout(timer);
  }, [stockCode, stockName]);

  // pulled: a pull to refresh, where the rows stay on screen
  const handleSearch = async pulled => {
    const id = ++latest.current;
    try {
      setRefreshing(!!pulled);
      setLoading(!pulled);
      setLoadFailed(false);
      const token = await AsyncStorage.getItem('access_token');
      const res = await getMaterialRequestStocks(token, stockCode, stockName);
      const list = res?.data?.data ?? res?.data ?? res?.stocks ?? res ?? [];
      if (id === latest.current) {
        setStocks(Array.isArray(list) ? list : []);
      }
    } catch (e) {
      if (id === latest.current) {
        if (pulled) {
          showRefreshFailed();
          setLoadFailed(!stocks.length);
        } else {
          setStocks([]);
          setLoadFailed(true);
        }
      }
    } finally {
      if (id === latest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  useRetryOnReconnect(loadFailed, () => handleSearch());

  const handleSelect = item => {
    const onStockSelected = props.route?.params?.onStockSelected;
    if (onStockSelected?.current) onStockSelected.current(item);
    props.navigation.goBack();
  };

  return (
    <View style={styles.container}>
      <HeaderComponent
        BackTitle={true}
        Title="Select Stock"
        onBackPress={() => props.navigation.goBack()}
      />

      <View style={styles.searchRow}>
        <AppTextInput
          style={styles.searchInput}
          placeholder="Stock Code"
          placeholderTextColor="#aaa"
          value={stockCode}
          onChangeText={setStockCode}
        />
        <AppTextInput
          style={styles.searchInput}
          placeholder="Stock Name"
          placeholderTextColor="#aaa"
          value={stockName}
          onChangeText={setStockName}
        />
        <TouchableOpacity onPress={() => handleSearch()} style={styles.searchButton}>
          <Image source={searchIcon} style={styles.searchIcon} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ListStateView state="loading" />
      ) : (
        <FlatList
          keyboardShouldPersistTaps="handled"
          data={stocks}
          keyExtractor={(item, idx) =>
            String(item?.STOCKCODE ?? item?.StockCode ?? idx)
          }
          contentContainerStyle={[styles.list, styles.grow]}
          refreshing={refreshing}
          onRefresh={() => handleSearch(true)}
          ListEmptyComponent={
            <ListStateView
              state={loadFailed ? 'error' : 'empty'}
              message={
                loadFailed ? 'Unable to load stocks.' : 'No stocks found'
              }
              onRetry={() => handleSearch()}
            />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              onPress={() => handleSelect(item)}
            >
              <Text style={styles.cardCode}>
                {item?.STOCKCODE ?? item?.StockCode ?? '—'}
              </Text>
              <Text style={styles.cardName}>
                {item?.STOCKNAME ?? item?.StockName ?? '—'}
              </Text>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  grow: { flexGrow: 1 },
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 8,
    backgroundColor: 'white',
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 6,
    paddingHorizontal: 10,
    backgroundColor: 'white',
    color: BlackColor,
    fontSize: 13,
  },
  searchButton: {
    width: 40,
    height: 40,
    borderRadius: 6,
    backgroundColor: primaryColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchIcon: { width: 22, height: 22 },
  list: { padding: 12 },
  card: {
    backgroundColor: 'white',
    borderRadius: 6,
    padding: 12,
    marginBottom: 8,
    elevation: 1,
  },
  cardCode: { fontSize: 13, fontWeight: '700', color: primaryColor },
  cardName: { fontSize: 13, color: BlackColor, marginTop: 2 },
});

export default MaterialRequestStockPicker;
