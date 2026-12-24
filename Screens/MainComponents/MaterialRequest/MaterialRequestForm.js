import AsyncStorage from '@react-native-async-storage/async-storage';
import moment from 'moment';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  cancelMaterialRequestDraft,
  getMaterialRequestDepartments,
  getMaterialRequestDetail,
  getMaterialRequestDivisions,
  getMaterialRequestEquipments,
  getMaterialRequestGenerate,
  getMaterialRequestJobDetails,
  getMaterialRequestPlants,
  getMaterialRequestVehicles,
} from '../../../utility/ApiHelpers/MaterialRequestApi';
import { BlackColor, primaryColor } from '../../../utility/colors';
import { loadCachedLookup } from '../../../utility/lookupCache';
import HeaderComponent from '../../CommonComponents/Header';
import LoaderComponent from '../../CommonComponents/LoaderComponent';
import LoadError from '../../CommonComponents/LoadError';
import MaterialRequestSelectModal from './Components/MaterialRequestSelectModal';
import AppTextInput from '../../CommonComponents/AppTextInput';

const LOOKUP_TTL_MS = 60 * 60 * 1000; // 1 hour

const PRIORITY_OPTIONS =['High', 'Normal', 'Low'];

const DropdownField = ({ label, value, onPress, disabled }) => (
  <>
    <Text style={styles.label}>{label}</Text>
    <TouchableOpacity
      style={[styles.dropdown, disabled && styles.dropdownDisabled]}
      onPress={disabled ? undefined : onPress}
      activeOpacity={disabled ? 1 : 0.7}
    >
      <Text style={[styles.dropdownText, !value && styles.placeholder]}>
        {value || `Select ${label}`}
      </Text>
      <Text style={styles.arrow}>▾</Text>
    </TouchableOpacity>
  </>
);

const MaterialRequestForm = props => {
  const editMrNo = props.route?.params?.mrno ?? null;
  const isEditMode = !!editMrNo;
  const readOnly = !!props.route?.params?.readOnly;

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [mrNo, setMrNo] = useState('');
  const [mrDate, setMrDate] = useState('');

  const [divisions, setDivisions] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [plants, setPlants] = useState([]);
  const [equipments, setEquipments] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [jobDetails, setJobDetails] = useState([]);

  const [division, setDivision] = useState('');
  const [dept, setDept] = useState('');
  const [plant, setPlant] = useState('');
  const [eqp, setEqp] = useState('');
  const [vehNo, setVehNo] = useState('');
  const [vehDesc, setVehDesc] = useState('');
  const [priority, setPriority] = useState('');
  const [jobRefNo, setJobRefNo] = useState('');

  const [activeModal, setActiveModal] = useState(null);
  const [token, setToken] = useState('');

  const warnTimer = useRef(null);

  useEffect(() => {
    loadInitialData();
    return () => clearTimeout(warnTimer.current);
  }, []);

  // In edit mode, a description that was not saved with the request comes from
  // the (possibly later-loaded) vehicles list.
  useEffect(() => {
    if (!vehNo) return;
    const found = vehicles.find(v => v?.REGNO === vehNo);
    if (found) setVehDesc(current => current || (found.CC ?? ''));
  }, [vehicles, vehNo]);

  const loadInitialData = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const t = await AsyncStorage.getItem('access_token');
      setToken(t);

      // Big, rarely-changing lookups (divisions, vehicles, job details) load in
      // the background with a cache and never block the form.
      const lookupFailed = [];
      const warnIfFailed = name => () => {
        lookupFailed.push(name);
        clearTimeout(warnTimer.current);
        warnTimer.current = setTimeout(() => {
          Alert.alert(
            'Warning',
            `Could not load: ${lookupFailed.join(', ')}. You can continue, but those dropdowns will be empty.`,
          );
          lookupFailed.length = 0;
        }, 300);
      };
      const unwrap = r => r?.data ?? r ?? [];
      loadCachedLookup(
        'divisions',
        () => getMaterialRequestDivisions(t).then(unwrap),
        setDivisions,
        LOOKUP_TTL_MS,
      ).catch(warnIfFailed('Divisions'));
      loadCachedLookup(
        'vehicles',
        () => getMaterialRequestVehicles(t).then(unwrap),
        setVehicles,
        LOOKUP_TTL_MS,
      ).catch(warnIfFailed('Vehicles'));
      loadCachedLookup(
        'jobDetails',
        () => getMaterialRequestJobDetails(t).then(unwrap),
        setJobDetails,
        LOOKUP_TTL_MS,
      ).catch(warnIfFailed('Job details'));

      const genRes = await (isEditMode
        ? getMaterialRequestDetail(t, editMrNo)
        : getMaterialRequestGenerate(t));

      if (isEditMode) {
        if (!genRes?.data) throw new Error('detail missing');
        const d = genRes.data;

        setMrNo(d.MRNO ?? editMrNo);
        setMrDate(d.MRDATE ?? '');
        setPriority(d.PRIORITY ?? '');
        setJobRefNo(d.JOBREFNO ?? '');
        setVehNo(d.VEHNO ?? '');
        setVehDesc(d.USERREMARKS ?? d.userremarks ?? '');

        // every saved value is set before the dropdown lists load, so a list
        // that fails to load cannot blank what gets saved
        const savedDivision = d.DIVISION ?? '';
        const savedDept = savedDivision ? d.DEPT ?? '' : '';
        const savedPlant = savedDept ? d.PLANT ?? '' : '';
        setDivision(savedDivision);
        setDept(savedDept);
        setPlant(savedPlant);
        setEqp(savedPlant ? d.EQPART ?? '' : '');

        const lists = [
          [savedDivision, getMaterialRequestDepartments, setDepartments, 'Departments'],
          [savedDept, getMaterialRequestPlants, setPlants, 'Plants'],
          [savedPlant, getMaterialRequestEquipments, setEquipments, 'Equipment'],
        ];
        await Promise.all(
          lists.map(([parent, fetchList, setList, name]) =>
            parent
              ? fetchList(t, parent)
                  .then(res => setList(unwrap(res)))
                  .catch(warnIfFailed(name))
              : null,
          ),
        );
      } else {
        const mrNoVal = genRes?.data?.MRNO ?? genRes?.MRNO ?? '';
        const mrDateVal =
          genRes?.data?.MRDATE ??
          genRes?.MRDATE ??
          moment().format('DD/MM/YYYY');
        if (!mrNoVal) throw new Error('MR number missing');
        setMrNo(mrNoVal);
        setMrDate(mrDateVal);
      }
    } catch (e) {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const onSelectDivision = async val => {
    setDivision(val);
    setDept('');
    setPlant('');
    setEqp('');
    setDepartments([]);
    setPlants([]);
    setEquipments([]);
    setActiveModal(null);
    try {
      const res = await getMaterialRequestDepartments(token, val);
      setDepartments(res?.data ?? res ?? []);
    } catch (e) {}
  };

  const onSelectDept = async val => {
    setDept(val);
    setPlant('');
    setEqp('');
    setPlants([]);
    setEquipments([]);
    setActiveModal(null);
    try {
      const res = await getMaterialRequestPlants(token, val);
      setPlants(res?.data ?? res ?? []);
    } catch (e) {}
  };

  const onSelectPlant = async val => {
    setPlant(val);
    setEqp('');
    setEquipments([]);
    setActiveModal(null);
    try {
      const res = await getMaterialRequestEquipments(token, val);
      setEquipments(res?.data ?? res ?? []);
    } catch (e) {}
  };

  const handleBack = () => {
    // without a number there is no draft to discard
    if (isEditMode || readOnly || !mrNo) {
      props.navigation.goBack();
      return;
    }
    Alert.alert(
      'Discard Draft',
      'Are you sure you want to cancel this draft?',
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes',
          style: 'destructive',
          onPress: async () => {
            try {
              const t = await AsyncStorage.getItem('access_token');
              await cancelMaterialRequestDraft(t, mrNo);
            } catch (e) {}
            props.navigation.goBack();
          },
        },
      ],
    );
  };

  // ── intercept hardware back ──
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        handleBack();
        return true;
      });
      return () => sub.remove();
    }, [isEditMode, mrNo]),
  );

  const handleNext = () => {
    if (!readOnly && !division) {
      Alert.alert('Validation', 'Division is required.');
      return;
    }
    const payload = {
      mrNo,
      mrDate,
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
    };
    props.navigation.navigate('MaterialRequestItems', payload);
  };

  const modalConfig = {
    div: {
      items: divisions,
      val: division,
      onSelect: onSelectDivision,
      key: i =>
        i?.Division ?? i?.DIVISION ?? i?.DivName ?? i?.DIVNAME ?? String(i),
    },
    dept: {
      items: departments,
      val: dept,
      onSelect: onSelectDept,
      key: i => i?.DeptName ?? i?.DEPTNAME ?? i?.Dept ?? i?.DEPT ?? String(i),
    },
    plant: {
      items: plants,
      val: plant,
      onSelect: onSelectPlant,
      key: i =>
        i?.PlantName ??
        i?.PLANTNAME ??
        i?.Plant ??
        i?.PLANT ??
        i?.SLNO ??
        String(i),
    },
    eqp: {
      items: equipments,
      val: eqp,
      onSelect: v => {
        setEqp(v);
        setActiveModal(null);
      },
      key: i =>
        i?.EQUIP ??
        i?.EqpName ??
        i?.EQPNAME ??
        i?.Eqp ??
        i?.EQP ??
        i?.SLNO ??
        String(i),
    },
    veh: {
      items: vehicles,
      val: vehNo,
      onSelect: v => {
        const found = vehicles.find(i => i?.REGNO === v);
        setVehNo(v);
        setVehDesc(found?.CC ?? '');
        setActiveModal(null);
      },
      key: i => i?.REGNO ?? String(i),
    },
    priority: {
      items: PRIORITY_OPTIONS,
      val: priority,
      onSelect: v => {
        setPriority(v);
        setActiveModal(null);
      },
      key: i => i,
    },
    job: {
      items: jobDetails,
      val: jobRefNo,
      onSelect: v => {
        setJobRefNo(v);
        setActiveModal(null);
      },
      key: i => String(i),
    },
  };

  const active = activeModal ? modalConfig[activeModal] : null;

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
        onBackPress={handleBack}
      />

      {loading ? (
        <LoaderComponent />
      ) : loadFailed ? (
        <LoadError onRetry={loadInitialData} />
      ) : (
        <ScrollView contentContainerStyle={styles.form}>
          <View style={styles.row}>
            <View style={styles.halfField}>
              <Text style={styles.label}>MR No</Text>
              <AppTextInput
                style={[styles.input, styles.readOnly]}
                value={mrNo}
                editable={false}
              />
            </View>
            <View style={styles.halfField}>
              <Text style={styles.label}>Date</Text>
              <AppTextInput
                style={[styles.input, styles.readOnly]}
                value={mrDate}
                editable={false}
              />
            </View>
          </View>

          <DropdownField
            label="Stk Division *"
            value={division}
            onPress={() => setActiveModal('div')}
            disabled={readOnly}
          />
          <DropdownField
            label="Dept Name"
            value={dept}
            onPress={() => setActiveModal('dept')}
            disabled={readOnly || !division}
          />
          <DropdownField
            label="Plant Name"
            value={plant}
            onPress={() => setActiveModal('plant')}
            disabled={readOnly || !dept}
          />
          <DropdownField
            label="EQP Name"
            value={eqp}
            onPress={() => setActiveModal('eqp')}
            disabled={readOnly || !plant}
          />
          <DropdownField
            label="Vehicle No"
            value={vehNo}
            onPress={() => setActiveModal('veh')}
            disabled={readOnly}
          />

          <Text style={styles.label}>Vehicle Desc</Text>
          <AppTextInput
            style={[styles.input, readOnly && styles.readOnly]}
            editable={!readOnly}
            value={vehDesc}
            onChangeText={setVehDesc}
            placeholder="Vehicle Desc"
          />

          <DropdownField
            label="Priority"
            value={priority}
            onPress={() => setActiveModal('priority')}
            disabled={readOnly}
          />
          <DropdownField
            label="Job Ref No"
            value={jobRefNo}
            onPress={() => setActiveModal('job')}
            disabled={readOnly}
          />

          <TouchableOpacity style={styles.NextBtn} onPress={handleNext}>
            <Text style={styles.submitText}>{readOnly ? 'VIEW ITEMS' : 'NEXT'}</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {active && (
        <MaterialRequestSelectModal
          visible={activeModal !== null}
          items={active.items}
          selectedValue={active.val}
          keyExtractor={active.key}
          onSelect={active.onSelect}
          onClose={() => setActiveModal(null)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  form: { padding: 16 },
  row: { flexDirection: 'row', gap: 10 },
  halfField: { flex: 1 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: BlackColor,
    marginBottom: 4,
    marginTop: 12,
  },
  input: {
    height: 40,
    borderColor: 'gray',
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 10,
    backgroundColor: 'white',
    color: BlackColor,
  },
  readOnly: { backgroundColor: '#f0f0f0' },
  dropdown: {
    height: 40,
    borderColor: 'gray',
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 10,
    backgroundColor: 'white',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownDisabled: { backgroundColor: '#f0f0f0' },
  dropdownText: { fontSize: 14, color: BlackColor },
  placeholder: { color: '#aaa' },
  arrow: { fontSize: 12, color: 'gray' },
  NextBtn: {
    marginTop: 24,
    backgroundColor: primaryColor,
    borderRadius: 6,
    paddingVertical: 12,
    alignItems: 'center',
  },
  submitText: { color: 'white', fontWeight: '700', fontSize: 15 },
});

export default MaterialRequestForm;
