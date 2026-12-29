import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useState, useEffect } from 'react';
import { usePreventRemove } from '@react-navigation/native';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ActivityIndicator,
  Linking,
  Platform,
} from 'react-native';
import {
  pick,
  types as documentTypes,
  keepLocalCopy,
  isErrorWithCode,
  errorCodes,
} from '@react-native-documents/picker';
import { check, request, PERMISSIONS, RESULTS } from 'react-native-permissions';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { primaryColor } from '../../../utility/colors';
import { AttachmentRow } from '../../CommonComponents/AttachmentsList';
import HeaderComponent from '../../CommonComponents/Header';
import {
  submitMaterialRequest,
  updateMaterialRequest,
  getMaterialRequestAttachments,
  uploadMaterialRequestAttachment,
  deleteMaterialRequestAttachment,
} from '../../../utility/ApiHelpers/MaterialRequestApi';
import MaterialRequestFileCard from './Components/MaterialRequestFileCard';
import ListStateView from '../../CommonComponents/ListStateView';
import useRetryOnReconnect from '../../../hooks/useRetryOnReconnect';
import { showRefreshFailed } from '../../../utility/listHelpers';

const ALLOWED_TYPES = ['pdf', 'jpg', 'jpeg', 'png', 'docx', 'xlsx', 'xls'];
const MAX_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_ATTACH_NAME_LENGTH = 50; // backend ATTACHNAME column is 50 chars (including extension)

const sanitizeFileName = originalName => {
  if (!originalName) return `file_${Date.now()}`;
  if (originalName.length <= MAX_ATTACH_NAME_LENGTH) return originalName;
  const dotIndex = originalName.lastIndexOf('.');
  const ext = dotIndex !== -1 ? originalName.slice(dotIndex) : '';
  const base = dotIndex !== -1 ? originalName.slice(0, dotIndex) : originalName;
  const maxBaseLength = Math.max(MAX_ATTACH_NAME_LENGTH - ext.length, 1);
  return base.slice(0, maxBaseLength) + ext;
};

const MaterialRequestAttachment = props => {
  const { mrNo, payload, isEdit, readOnly } = props.route?.params ?? {};
  // each file: { name, uri, type, size, description, uploaded: bool, uploading: bool, error: string|null }
  const [files, setFiles] = useState([]);
  const [existingAttachments, setExistingAttachments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetchingExisting, setFetchingExisting] = useState(false);
  const [existingFailed, setExistingFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [mrSubmitted, setMrSubmitted] = useState(false);

  useEffect(() => {
    if ((isEdit || readOnly) && mrNo) {
      fetchExistingAttachments();
    }
  }, []);

  // pulled: a pull to refresh, which has its own spinner
  const fetchExistingAttachments = async pulled => {
    setFetchingExisting(!pulled);
    setRefreshing(!!pulled);
    setExistingFailed(false);
    try {
      const token = await AsyncStorage.getItem('access_token');
      const res = await getMaterialRequestAttachments(token, mrNo);
      if (!res?.success) throw new Error('attachments missing');
      setExistingAttachments(res.data ?? []);
    } catch (e) {
      if (pulled) {
        showRefreshFailed();
        setExistingFailed(!existingAttachments.length);
      } else {
        setExistingFailed(true);
      }
    } finally {
      setFetchingExisting(false);
      setRefreshing(false);
    }
  };

  useRetryOnReconnect(existingFailed, () => fetchExistingAttachments());

  // Once saved, going back to the form would let the same request be saved
  // again, so the only way out is to the list. Back is ignored while saving
  const lockBack = loading || mrSubmitted;

  useEffect(() => {
    props.navigation.setOptions({ gestureEnabled: !lockBack });
  }, [lockBack, props.navigation]);

  usePreventRemove(lockBack, ({ data }) => {
    if (data.action.type === 'POP_TO') {
      // already on the way to the list
      props.navigation.dispatch(data.action);
    } else if (!loading) {
      leaveSavedRequest();
    }
  });

  const leaveSavedRequest = () => {
    const goToList = () => props.navigation.popTo('MaterialRequestList');
    if (files.every(f => f.uploaded)) {
      goToList();
      return;
    }
    Alert.alert(
      'Attachments Not Uploaded',
      'The material request is already saved. To add the missing attachments later, edit it from the list.',
      [
        { text: 'Stay', style: 'cancel' },
        { text: 'Go to List', onPress: goToList },
      ],
    );
  };

  const uploadAttachment = (file, token) =>
    uploadMaterialRequestAttachment(token, mrNo, file);

  const validateAndAdd = file => {
    const ext = file.name?.split('.').pop()?.toLowerCase();
    if (!ALLOWED_TYPES.includes(ext)) {
      Alert.alert('Invalid File', `Allowed types: ${ALLOWED_TYPES.join(', ')}`);
      return;
    }
    if (file.size > MAX_SIZE) {
      Alert.alert('File Too Large', 'Max file size is 10MB.');
      return;
    }
    setFiles(prev => [
      ...prev,
      {
        ...file,
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: sanitizeFileName(file.name),
        description: '',
        uploaded: false,
        uploading: false,
        error: null,
      },
    ]);
  };

  const updateFileDescription = (idx, description) =>
    setFiles(prev =>
      prev.map((f, i) => (i === idx ? { ...f, description } : f)),
    );

  const pickDocument = async () => {
    try {
      const [file] = await pick({
        type: [documentTypes.allFiles],
      });
      const [copyResult] = await keepLocalCopy({
        files: [{ uri: file.uri, fileName: file.name ?? 'document' }],
        destination: 'cachesDirectory',
      });
      if (copyResult.status !== 'success') {
        throw new Error(copyResult.copyError);
      }
      validateAndAdd({
        name: file.name,
        uri: copyResult.localUri,
        type: file.type,
        size: file.size,
      });
    } catch (e) {
      if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) {
        return;
      }
      Alert.alert('Error', 'Failed to pick document.');
    }
  };

  const addPickedAsset = async (asset, fallbackName) => {
    const fileName = asset.fileName ?? fallbackName;
    try {
      const [copyResult] = await keepLocalCopy({
        files: [{ uri: asset.uri, fileName }],
        destination: 'cachesDirectory',
      });
      if (copyResult.status !== 'success') {
        throw new Error(copyResult.copyError);
      }
      validateAndAdd({
        name: fileName,
        uri: copyResult.localUri,
        type: asset.type ?? 'image/jpeg',
        size: asset.fileSize ?? 0,
      });
    } catch (e) {
      Alert.alert('Error', 'Failed to save photo. Please try again.');
    }
  };

  const ensureCameraPermission = async () => {
    const permission =
      Platform.OS === 'ios'
        ? PERMISSIONS.IOS.CAMERA
        : PERMISSIONS.ANDROID.CAMERA;
    let status = await check(permission);
    if (status === RESULTS.DENIED) {
      status = await request(permission);
    }
    if (status === RESULTS.GRANTED || status === RESULTS.LIMITED) {
      return true;
    }
    if (status === RESULTS.UNAVAILABLE) {
      Alert.alert('Camera unavailable', 'This device has no available camera.');
    } else {
      Alert.alert(
        'Camera permission required',
        'Please allow camera access in Settings to take photos.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ],
      );
    }
    return false;
  };

  const pickFromCamera = async () => {
    if (!(await ensureCameraPermission())) return;
    launchCamera(
      { mediaType: 'photo', quality: 0.7, maxWidth: 1600, maxHeight: 1600 },
      response => {
        if (response.didCancel) return;
        if (response.errorCode) {
          Alert.alert(
            'Camera unavailable',
            response.errorCode === 'permission'
              ? 'Camera permission is denied. Please enable it in Settings > K-Sales.'
              : response.errorMessage ?? 'Unable to open the camera.',
          );
          return;
        }
        const asset = response.assets?.[0];
        if (asset) {
          addPickedAsset(asset, `photo_${Date.now()}.jpg`);
        }
      },
    );
  };

  const pickFromGallery = () => {
    launchImageLibrary(
      { mediaType: 'photo', quality: 0.7, maxWidth: 1600, maxHeight: 1600 },
      response => {
        if (response.didCancel || response.errorCode) return;
        const asset = response.assets?.[0];
        if (asset) {
          addPickedAsset(asset, `image_${Date.now()}.jpg`);
        }
      },
    );
  };

  const removeFile = idx => setFiles(prev => prev.filter((_, i) => i !== idx));

  const deleteExistingAttachment = att => {
    const id = att.SLN0 ?? att.SLNO;
    Alert.alert(
      'Delete Attachment',
      `Are you sure you want to delete "${
        att.DESCRIPTION || 'this attachment'
      }"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await AsyncStorage.getItem('access_token');
              await deleteMaterialRequestAttachment(token, id);
              setExistingAttachments(prev =>
                prev.filter(a => (a.SLN0 ?? a.SLNO) !== id),
              );
            } catch (e) {
              Alert.alert('Error', e.message ?? 'Failed to delete attachment.');
            }
          },
        },
      ],
    );
  };

  const handleSubmit = async () => {
    const pendingFiles = files.filter(f => !f.uploaded);
    if (pendingFiles.some(f => !f.description?.trim())) {
      Alert.alert(
        'Description Required',
        'Please add a description for every attachment before submitting.',
      );
      return;
    }

    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('access_token');

      if (!mrSubmitted) {
        if (isEdit) {
          await updateMaterialRequest(token, mrNo, payload);
        } else {
          await submitMaterialRequest(token, payload);
        }
        setMrSubmitted(true);
      }

      const failedFileNames = [];

      for (const file of pendingFiles) {
        setFiles(prev =>
          prev.map(f =>
            f.uri === file.uri ? { ...f, uploading: true, error: null } : f,
          ),
        );
        try {
          await uploadAttachment(file, token);
          setFiles(prev =>
            prev.map(f =>
              f.uri === file.uri
                ? { ...f, uploaded: true, uploading: false, error: null }
                : f,
            ),
          );
        } catch (e) {
          const errorMessage = e?.message ?? 'Upload failed';
          console.error('[MR Attachment] upload failed', {
            mrNo,
            file: file.name,
            uri: file.uri,
            size: file.size,
            type: file.type,
            error: errorMessage,
          });
          setFiles(prev =>
            prev.map(f =>
              f.uri === file.uri
                ? {
                    ...f,
                    uploaded: false,
                    uploading: false,
                    error: errorMessage,
                  }
                : f,
            ),
          );
          failedFileNames.push(`${file.name} — ${errorMessage}`);
        }
      }

      if (failedFileNames.length > 0) {
        Alert.alert(
          'Some Attachments Failed',
          `${
            isEdit ? 'Attachments' : 'Material request submitted'
          }, but the following attachment(s) failed to upload:\n\n${failedFileNames.join(
            '\n',
          )}\n\nTap SUBMIT again to retry the failed uploads.`,
        );
      } else {
        Alert.alert(
          'Success',
          isEdit
            ? 'Material request updated successfully.'
            : 'Material request submitted successfully.',
          [
            {
              text: 'OK',
              onPress: () => props.navigation.popTo('MaterialRequestList'),
            },
          ],
        );
      }
    } catch (e) {
      if (isEdit && /not\s*allow|editable|forward/i.test(e?.message ?? '')) {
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
      setLoading(false);
    }
  };

  const showPickerOptions = () => {
    Alert.alert('Add Attachment', 'Choose source', [
      { text: 'Camera', onPress: pickFromCamera },
      { text: 'Gallery', onPress: pickFromGallery },
      { text: 'Document', onPress: pickDocument },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  return (
    <View style={styles.container}>
      <HeaderComponent
        BackTitle={true}
        Title={readOnly ? 'View Attachments' : 'Attachments'}
        onBackPress={() => props.navigation.goBack()}
      />

      <FlatList
        data={existingAttachments}
        keyExtractor={(_, i) => `existing-${i}`}
        contentContainerStyle={styles.content}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={5}
        // only a saved request has attachments on the server
        refreshControl={
          (isEdit || readOnly) && mrNo ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchExistingAttachments(true)}
            />
          ) : undefined
        }
        removeClippedSubviews
        renderItem={({ item: att }) => (
          <AttachmentRow
            attachment={att}
            accentColor="#27ae60"
            attachmentModule="material-request"
            onDelete={
              readOnly ? undefined : () => deleteExistingAttachment(att)
            }
          />
        )}
        ListHeaderComponent={
          <>
            {fetchingExisting && (
              <ActivityIndicator
                color={primaryColor}
                style={{ marginVertical: 16 }}
              />
            )}
            {existingFailed && (
              <ListStateView
                state="error"
                message="Unable to load attachments."
                onRetry={() => fetchExistingAttachments()}
              />
            )}
            {existingAttachments.length > 0 && (
              <Text style={styles.sectionLabel}>Existing Attachments</Text>
            )}
          </>
        }
        ListFooterComponent={
          <>
            {readOnly ? (
              !fetchingExisting &&
              !existingFailed &&
              existingAttachments.length === 0 ? (
                <Text style={styles.emptyText}>No attachments</Text>
              ) : null
            ) : (
              <>
                {(existingAttachments.length > 0 || isEdit) && (
                  <Text style={styles.sectionLabel}>New Attachments</Text>
                )}

                {files.length === 0 && !isEdit ? (
                  <Text style={styles.emptyText}>No attachments added</Text>
                ) : files.length === 0 && isEdit ? null : (
                  files.map((file, idx) => (
                    <MaterialRequestFileCard
                      key={file.id ?? file.uri}
                      file={file}
                      loading={loading}
                      onChangeDescription={text =>
                        updateFileDescription(idx, text)
                      }
                      onRemove={() => removeFile(idx)}
                    />
                  ))
                )}

                <TouchableOpacity
                  style={styles.addBtn}
                  onPress={showPickerOptions}
                  disabled={loading}
                >
                  <Text style={styles.addBtnText}>+ Add Attachment</Text>
                </TouchableOpacity>

                <Text style={styles.hint}>
                  Allowed: pdf, jpg, jpeg, png, docx, xlsx, xls · Max 10MB each
                </Text>

                <TouchableOpacity
                  style={[
                    styles.submitBtn,
                    loading && styles.submitBtnDisabled,
                  ]}
                  onPress={handleSubmit}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="white" />
                  ) : (
                    <Text style={styles.submitBtnText}>SUBMIT</Text>
                  )}
                </TouchableOpacity>
              </>
            )}
          </>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 16, paddingBottom: 40 },
  emptyText: {
    textAlign: 'center',
    marginTop: 40,
    color: '#aaa',
    fontSize: 14,
  },
  addBtn: {
    marginTop: 16,
    borderWidth: 1.5,
    borderColor: primaryColor,
    borderStyle: 'dashed',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  addBtnText: { color: primaryColor, fontWeight: '600', fontSize: 14 },
  hint: {
    fontSize: 11,
    color: '#aaa',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 24,
  },
  submitBtn: {
    backgroundColor: primaryColor,
    borderRadius: 6,
    paddingVertical: 13,
    alignItems: 'center',
  },
  submitBtnDisabled: { opacity: 0.6 },
  submitBtnText: { color: 'white', fontWeight: '700', fontSize: 15 },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#888',
    marginBottom: 8,
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});

export default MaterialRequestAttachment;
