import AsyncStorage from '@react-native-async-storage/async-storage';
import moment from 'moment';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { TextInput } from 'react-native-gesture-handler';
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
import HeaderComponent from '../../CommonComponents/Header';
import LoaderComponent from '../../CommonComponents/LoaderComponent';
import MaterialRequestSelectModal from './Components/MaterialRequestSelectModal';

const PRIORITY_OPTIONS = ['High', 'Normal', 'Low'];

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

  const [loading, setLoading] = useState(true);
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

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    try {
      const t = await AsyncStorage.getItem('access_token');
      setToken(t);

      // The MR number/detail is essential; the lookup lists are not. Use
      // allSettled so one failing lookup (e.g. vehicles) doesn't blank the form.
      const results = await Promise.allSettled([
        isEditMode
          ? getMaterialRequestDetail(t, editMrNo)
          : getMaterialRequestGenerate(t),
        getMaterialRequestDivisions(t),
        getMaterialRequestVehicles(t),
        getMaterialRequestJobDetails(t),
      ]);
      const [genRes, divRes, vehRes, jobRes] = results.map(r =>
        r.status === 'fulfilled' ? r.value : null,
      );
      if (results[0].status === 'rejected') {
        throw results[0].reason;
      }
      const failedLookups = ['Divisions', 'Vehicles', 'Job details'].filter(
        (_, i) => results[i + 1].status === 'rejected',
      );
      if (failedLookups.length) {
        Alert.alert(
          'Warning',
          `Could not load: ${failedLookups.join(', ')}. You can continue, but those dropdowns will be empty.`,
        );
      }

      const divList = divRes?.data ?? divRes ?? [];
      const vehList = vehRes?.data ?? vehRes ?? [];
      setDivisions(divList);
      setVehicles(vehList);
      setJobDetails(jobRes?.data ?? jobRes ?? []);

      if (isEditMode) {
        const d = genRes?.data ?? {};

        setMrNo(d.MRNO ?? editMrNo);
        setMrDate(d.MRDATE ?? '');
        setPriority(d.PRIORITY ?? '');
        setJobRefNo(d.JOBREFNO ?? '');
        const vehFound = vehList.find(v => v?.REGNO === d.VEHNO);
        setVehNo(d.VEHNO ?? '');
        setVehDesc(vehFound?.CC ?? '');

        if (d.DIVISION) {
          setDivision(d.DIVISION);
          const deptRes = await getMaterialRequestDepartments(t, d.DIVISION);
          const deptList = deptRes?.data ?? deptRes ?? [];
          setDepartments(deptList);

          if (d.DEPT) {
            setDept(d.DEPT);
            const plantRes = await getMaterialRequestPlants(t, d.DEPT);
            const plantList = plantRes?.data ?? plantRes ?? [];
            setPlants(plantList);

            if (d.PLANT) {
              setPlant(d.PLANT);
              const eqpRes = await getMaterialRequestEquipments(t, d.PLANT);
              const eqpList = eqpRes?.data ?? eqpRes ?? [];
              setEquipments(eqpList);
              setEqp(d.EQPART ?? '');
            }
          }
        }
      } else {
        const mrNoVal = genRes?.data?.MRNO ?? genRes?.MRNO ?? '';
        const mrDateVal =
          genRes?.data?.MRDATE ??
          genRes?.MRDATE ??
          moment().format('DD/MM/YYYY');
        setMrNo(mrNoVal);
        setMrDate(mrDateVal);
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to load form data.');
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
    if (isEditMode) {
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
    if (!division) {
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
        Title={isEditMode ? 'Edit Material Request' : 'New Material Request'}
        onBackPress={handleBack}
      />

      {loading ? (
        <LoaderComponent />
      ) : (
        <ScrollView contentContainerStyle={styles.form}>
          <View style={styles.row}>
            <View style={styles.halfField}>
              <Text style={styles.label}>MR No</Text>
              <TextInput
                style={[styles.input, styles.readOnly]}
                value={mrNo}
                editable={false}
              />
            </View>
            <View style={styles.halfField}>
              <Text style={styles.label}>Date</Text>
              <TextInput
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
          />
          <DropdownField
            label="Dept Name"
            value={dept}
            onPress={() => setActiveModal('dept')}
            disabled={!division}
          />
          <DropdownField
            label="Plant Name"
            value={plant}
            onPress={() => setActiveModal('plant')}
            disabled={!dept}
          />
          <DropdownField
            label="EQP Name"
            value={eqp}
            onPress={() => setActiveModal('eqp')}
            disabled={!plant}
          />
          <DropdownField
            label="Vehicle No"
            value={vehNo}
            onPress={() => setActiveModal('veh')}
          />

          <Text style={styles.label}>Vehicle Desc</Text>
          <TextInput
            style={styles.input}
            value={vehDesc}
            onChangeText={setVehDesc}
            placeholder="Vehicle Desc"
          />

          <DropdownField
            label="Priority"
            value={priority}
            onPress={() => setActiveModal('priority')}
          />
          <DropdownField
            label="Job Ref No"
            value={jobRefNo}
            onPress={() => setActiveModal('job')}
          />

          <TouchableOpacity style={styles.NextBtn} onPress={handleNext}>
            <Text style={styles.submitText}>NEXT</Text>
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
