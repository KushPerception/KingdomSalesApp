import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import usePaginatedList from '../../../hooks/usePaginatedList';
import { fetchLandingCostList } from '../../../utility/ApiHelpers/LandingCostApi';
import FabButton from '../../CommonComponents/FabButton';
import HeaderComponent from '../../CommonComponents/Header';
import LandingCostCard from './LandingCostCard';
import ListStateView from '../../CommonComponents/ListStateView';
import ListFooter from '../../CommonComponents/ListFooter';

const CostController = props => {
  const tokenRef = useRef(null);
  const [refreshing, setRefreshing] = useState(false);

  const { list, loading, footerLoading, error, retry, loadMoreFailed, retryMore, loadMore, refresh, sync } = usePaginatedList({
    fetchPage: (filters, page) =>
      fetchLandingCostList(tokenRef.current, filters, page),
  });

  useFocusEffect(
    useCallback(() => {
      (async () => {
        tokenRef.current = await AsyncStorage.getItem('access_token');
        sync();
      })();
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

  return (
    <View style={styles.container}>
      <HeaderComponent
        HomeScreenHeader={true}
        Title="Cost Controller"
        onPressRight2={handleLogout}
      />
      {loading && list.length === 0 ? (
        <ListStateView state="loading" />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(_, i) => i.toString()}
          renderItem={({ item }) => (
            <LandingCostCard
              item={item}
              onPress={() =>
                props.navigation.navigate('CreateLandingCost', {
                  editItem: item,
                })
              }
            />
          )}
          contentContainerStyle={[styles.listContent, styles.grow]}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await refresh({});
            setRefreshing(false);
          }}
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
              message={error ? 'Unable to load landing cost records.' : 'No landing cost records found.'}
              onRetry={retry}
            />
          }
        />
      )}

      <FabButton
        onPress={() => props.navigation.navigate('CreateLandingCost')}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  grow: { flexGrow: 1 },
  container: { flex: 1, backgroundColor: '#f5f5f5', position: 'relative' },
  // room under the last row for the + button
  listContent: { padding: 12, paddingBottom: 88 },
});

export default CostController;
