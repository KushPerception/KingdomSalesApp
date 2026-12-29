import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  getMaterialRequestAttachments,
  getMaterialRequestDetail,
  submitMaterialRequest,
  updateMaterialRequest,
} from '../../../utility/ApiHelpers/MaterialRequestApi';
import { primaryColor } from '../../../utility/colors';
import FabButton from '../../CommonComponents/FabButton';
import HeaderComponent from '../../CommonComponents/Header';
import LoaderComponent from '../../CommonComponents/LoaderComponent';
import MaterialRequestItemCard from './Components/MaterialRequestItemCard';
import LoadError from '../../CommonComponents/LoadError';

const MaterialRequestItems = props => {
  const {
    mrNo,
    division,
    dept,
    plant,
    eqp,
    vehNo,
    vehDesc,
    priority,
    jobRefNo,
    isEditMode,
    readOnly,
  } = props.route?.params ?? {};

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(!!isEditMode);
  const [loadFailed, setLoadFailed] = useState(false);
  const [canEdit, setCanEdit] = useState(!isEditMode);
  const [submitting, setSubmitting] = useState(false);
  const [hasAttachments, setHasAttachments] = useState(false);
  const onStockSelectedRef = useRef(null);

  useEffect(() => {
    if (isEditMode) loadExistingItems();
    if (readOnly) checkAttachments();
  }, []);

  const checkAttachments = async () => {
    try {
      const t = await AsyncStorage.getItem('access_token');
      const res = await getMaterialRequestAttachments(t, mrNo);
      setHasAttachments((res?.data ?? []).length > 0);
    } catch (e) {}
  };

  const loadExistingItems = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const t = await AsyncStorage.getItem('access_token');
      const res = await getMaterialRequestDetail(t, mrNo);
      if (!res?.data) throw new Error('detail missing');
      const d = res.data;
      const raw = d?.items ?? d?.ITEMS ?? res?.items ?? res?.ITEMS ?? [];
      const mapped = raw.map(i => ({
        stockcode: i?.STOCKCODE ?? i?.stockcode ?? '',
        stockname: i?.STOCKNAME ?? i?.stockname ?? '',
        unit: i?.UNIT ?? i?.unit ?? 'NOS',
        qty: String(i?.QTY ?? i?.qty ?? ''),
        remarks: i?.REMARKS ?? i?.remarks ?? '',
        slno: i?.SLNO ?? i?.slno ?? null,
      }));
      setItems(mapped);
      setCanEdit(
        !readOnly && (d?.is_editable ?? d?.IS_EDITABLE ?? true),
      );
    } catch (e) {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const blockEdit = () => {
    Alert.alert(
      'Editing Not Allowed',
      'The MR request forwarded to the Purchase Department.',
    );
  };

  const onStockSelected = stock => {
    const stockcode =
      stock?.STOCKCODE ?? stock?.StockCode ?? stock?.stockcode ?? '';
    setItems(prev => [
      ...prev,
      {
        stockcode,
        stockname:
          stock?.STOCKNAME ?? stock?.StockName ?? stock?.stockname ?? '',
        unit: stock?.UNIT ?? stock?.Unit ?? stock?.unit ?? 'NOS',
        qty: '',
        remarks: '',
        isNewStock: stockcode?.toUpperCase() === 'NEW',
      },
    ]);
  };

  // keep ref in sync so MR3 always calls the latest version
  onStockSelectedRef.current = onStockSelected;

  const updateItem = (idx, field, value) => {
    setItems(prev =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)),
    );
  };

  const removeItem = idx => {
    setItems(prev => prev.filter((_, i) => i !== idx));
  };

  const buildPayload = () => ({
    mrno: mrNo,
    division,
    dept,
    plant,
    eqpart: eqp,
    vehno: vehNo ?? '',
    jobrefno: jobRefNo ?? '',
    priority: priority ?? '',
    userremarks: vehDesc ?? '',
    items: items.map(i => ({
      stockcode: i.stockcode,
      stockname: i.stockname,
      unit: i.unit,
      qty: Number(i.qty),
      remarks: i.remarks ?? '',
    })),
  });

  const validateItems = () => {
    if (items.length === 0) {
      Alert.alert('Validation', 'Please add at least one stock item.');
      return false;
    }
    const invalidIdx = items.findIndex(i => !i.qty || i.qty === '');
    if (invalidIdx !== -1) {
      Alert.alert(
        'Validation',
        `Quantity is required for item ${invalidIdx + 1}.`,
      );
      return false;
    }
    const remarkIdx = items.findIndex(
      i => i.isNewStock && (!i.remarks || i.remarks.trim() === ''),
    );
    if (remarkIdx !== -1) {
      Alert.alert(
        'Validation',
        `Remark is required for new stock item ${remarkIdx + 1}.`,
      );
      return false;
    }
    return true;
  };

  const submitDirectly = async payload => {
    setSubmitting(true);
    try {
      const token = await AsyncStorage.getItem('access_token');
      if (isEditMode) {
        await updateMaterialRequest(token, mrNo, payload);
      } else {
        await submitMaterialRequest(token, payload);
      }
      Alert.alert(
        'Success',
        isEditMode
          ? 'Material request updated successfully.'
          : 'Material request submitted successfully.',
        [
          {
            text: 'OK',
            onPress: () => props.navigation.popTo('MaterialRequestList'),
          },
        ],
      );
    } catch (e) {
      if (
        isEditMode &&
        /not\s*allow|editable|forward/i.test(e?.message ?? '')
      ) {
        Alert.alert(
          'Editing Not Allowed',
          'The MR request forwarded to the Purchase Department.',
        );
      } else {
        Alert.alert(
          'Error',
          e.message ?? 'Something went wrong. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const goToAttachments = payload =>
    props.navigation.navigate('MaterialRequestAttachment', {
      mrNo,
      payload,
      isEdit: !!isEditMode,
    });

  const showAttachmentChoice = payload => {
    Alert.alert(
      'Add Attachments?',
      'Attachments are optional. You can add attachments now or submit the material request directly.',
      [
        {
          text: 'Add Attachments',
          onPress: () => goToAttachments(payload),
        },
        {
          text: 'Submit Material Request',
          onPress: () => submitDirectly(payload),
        },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  };

  const handleNext = async () => {
    if (!validateItems()) return;
    const payload = buildPayload();

    if (isEditMode) {
      setSubmitting(true);
      try {
        const token = await AsyncStorage.getItem('access_token');
        const res = await getMaterialRequestAttachments(token, mrNo);
        const hasAttachments = (res?.data ?? []).length > 0;
        setSubmitting(false);
        if (hasAttachments) {
          goToAttachments(payload);
          return;
        }
      } catch (e) {
        setSubmitting(false);
      }
    }

    showAttachmentChoice(payload);
  };

  return (
    <View style={styles.container}>
      <HeaderComponent
        BackTitle={true}
        Title={
          readOnly
            ? 'View Material Request'
            : isEditMode
            ? 'Edit Material Request'
            : 'New Material Request'
        }
        onBackPress={() => props.navigation.goBack()}
      />

      {loading ? (
        <LoaderComponent />
      ) : loadFailed ? (
        <LoadError onRetry={loadExistingItems} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {!canEdit && !readOnly && (
            <View style={styles.lockedBanner}>
              <Text style={styles.lockedBannerText}>
                Editing is not allowed. The MR request forwarded to the Purchase
                Department.
              </Text>
            </View>
          )}

          {items.length === 0 ? (
            <Text style={styles.emptyText}>
              {readOnly ? 'No items' : 'Tap + to add stock items'}
            </Text>
          ) : (
            items.map((item, idx) => (
              <MaterialRequestItemCard
                key={idx}
                item={item}
                canEdit={canEdit}
                onChangeQty={v => updateItem(idx, 'qty', v)}
                onChangeRemarks={v => updateItem(idx, 'remarks', v)}
                onRemove={() => removeItem(idx)}
              />
            ))
          )}

          {readOnly && hasAttachments && (
            <TouchableOpacity
              style={styles.nextBtn}
              onPress={() =>
                props.navigation.navigate('MaterialRequestAttachment', {
                  mrNo,
                  readOnly: true,
                })
              }
            >
              <Text style={styles.nextBtnText}>VIEW ATTACHMENTS</Text>
            </TouchableOpacity>
          )}

          {items.length > 0 && !readOnly && (
            <TouchableOpacity
              style={[styles.nextBtn, submitting && styles.nextBtnDisabled]}
              onPress={handleNext}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.nextBtnText}>NEXT</Text>
              )}
            </TouchableOpacity>
          )}
        </ScrollView>
      )}

      {!readOnly && !loadFailed && (
        <FabButton
          // higher than usual, to clear the NEXT button
          style={styles.fabAboveButton}
          onPress={() =>
            canEdit
              ? props.navigation.navigate('MaterialRequestStockPicker', {
                  onStockSelected: onStockSelectedRef,
                })
              : blockEdit()
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  fabAboveButton: { bottom: 100 },
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 16, paddingBottom: 100 },
  emptyText: {
    textAlign: 'center',
    marginTop: 60,
    color: '#aaa',
    fontSize: 14,
  },
  lockedBanner: {
    backgroundColor: '#fdecea',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e74c3c',
    padding: 12,
    marginBottom: 14,
  },
  lockedBannerText: { color: '#c62828', fontSize: 13, fontWeight: '600' },
  nextBtn: {
    marginTop: 8,
    backgroundColor: primaryColor,
    borderRadius: 6,
    paddingVertical: 12,
    alignItems: 'center',
  },
  nextBtnDisabled: { opacity: 0.6 },
  nextBtnText: { color: 'white', fontWeight: '700', fontSize: 15 },
});

export default MaterialRequestItems;
