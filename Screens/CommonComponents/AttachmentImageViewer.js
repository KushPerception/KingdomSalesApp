import React, { useState, useCallback, useEffect, memo } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import ImageViewer from 'react-native-image-zoom-viewer';
import RNBlobUtil from 'react-native-blob-util';
import { getAttachmentFile } from '../../utility/ApiHelpers/AttachmentsApi';
import { primaryColor } from '../../utility/colors';

const FILE_CONFIG = {
  '.jpg': { mime: 'image/jpeg', type: 'image' },
  '.jpeg': { mime: 'image/jpeg', type: 'image' },
  '.png': { mime: 'image/png', type: 'image' },
  '.gif': { mime: 'image/gif', type: 'image' },
  '.pdf': {
    mime: 'application/pdf',
    type: 'document',
    icon: '📄',
    label: 'PDF',
  },
  '.docx': {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    type: 'document',
    icon: '📝',
    label: 'Word',
  },
  '.xlsx': {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    type: 'document',
    icon: '📊',
    label: 'Excel',
  },
  '.xls': {
    mime: 'application/vnd.ms-excel',
    type: 'document',
    icon: '📊',
    label: 'Excel',
  },
};

const getConfig = ext => {
  if (!ext) return null;
  const key = ext.startsWith('.') ? ext.toLowerCase() : `.${ext.toLowerCase()}`;
  return FILE_CONFIG[key] ?? null;
};

// ─── Document Tile ────────────────────────────────────────────────────────────
// Documents never fetch anything until the user actually taps to open one —
// at that point we get the Base64 content either from the `base64` prop
// (already known) or, for API-listed attachments, by calling the
// per-attachment file endpoint with its `slno`.
const DocumentTile = memo(({ name, ext, base64, localUri, slno, attachmentModule }) => {
  const config = getConfig(ext);
  const [opening, setOpening] = useState(false);

  const openDocument = useCallback(async () => {
    setOpening(true);
    try {
      const extClean = ext?.replace('.', '') ?? 'bin';
      const fileName = `attachment_${Date.now()}.${extClean}`;
      const destPath = `${RNBlobUtil.fs.dirs.CacheDir}/${fileName}`;

      if (localUri) {
        // new file — already on disk, open directly
        const src = localUri.replace('file://', '');
        if (Platform.OS === 'android') {
          await RNBlobUtil.android.actionViewIntent(src, config.mime);
        } else {
          await RNBlobUtil.ios.openDocument(src);
        }
        return;
      }

      const data =
        base64 ??
        (slno && attachmentModule
          ? await getAttachmentFile(attachmentModule, slno)
          : null);

      if (!data) {
        Alert.alert('Unavailable', 'File data is not available.');
        return;
      }

      await RNBlobUtil.fs.writeFile(destPath, data, 'base64');
      if (Platform.OS === 'android') {
        await RNBlobUtil.android.actionViewIntent(destPath, config.mime);
      } else {
        await RNBlobUtil.ios.openDocument(destPath);
      }
    } catch {
      Alert.alert(
        'Error',
        'Could not open the file. Make sure a compatible app is installed.',
      );
    } finally {
      setOpening(false);
    }
  }, [base64, localUri, ext, config, slno, attachmentModule]);

  return (
    <TouchableOpacity
      style={styles.docTile}
      onPress={openDocument}
      activeOpacity={0.75}
      disabled={opening}
    >
      <Text style={styles.docIcon}>{config?.icon ?? '📎'}</Text>
      <View style={styles.docInfo}>
        <Text style={styles.docLabel}>
          {config?.label ?? ext?.toUpperCase()}
        </Text>
      </View>
      {opening ? (
        <ActivityIndicator size="small" color={primaryColor} />
      ) : (
        <Text style={styles.docOpen}>Open ›</Text>
      )}
    </TouchableOpacity>
  );
});

// ─── Image Tile ───────────────────────────────────────────────────────────────
// Existing attachments arrive as a raw Base64 string. Handing that straight to
// <Image> as a `data:` URI forces the JS↔Native bridge to ship the whole
// (often multi-MB) string just to paint a small thumbnail. Writing it to a
// cache file once and pointing <Image> at the file:// path instead lets the
// native layer read/decode it directly, which is significantly faster and
// also lets repeat views of the same attachment skip the write entirely.
const ImageTile = memo(({ ext, base64, localUri, slno, attachmentModule, cacheKey }) => {
  const normalizedLocalUri = localUri
    ? localUri.startsWith('file://')
      ? localUri
      : `file://${localUri}`
    : null;

  const [uri, setUri] = useState(normalizedLocalUri);
  const [loading, setLoading] = useState(!normalizedLocalUri);
  const [error, setError] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);

  useEffect(() => {
    if (normalizedLocalUri) return;
    if (!base64 && !(slno && attachmentModule)) return;
    let cancelled = false;
    setLoading(true);
    const extClean = ext?.replace('.', '') ?? 'img';
    const safeKey = String(cacheKey ?? 'attachment').replace(
      /[^a-zA-Z0-9_-]/g,
      '_',
    );
    const destPath = `${RNBlobUtil.fs.dirs.CacheDir}/thumb_${safeKey}.${extClean}`;

    (async () => {
      try {
        const exists = await RNBlobUtil.fs.exists(destPath);
        if (!exists) {
          // Cache miss: use the already-known Base64 if we have it, or
          // fetch this one attachment's file lazily (only visible tiles
          // trigger a fetch — see FlatList virtualization upstream).
          const data =
            base64 ?? (await getAttachmentFile(attachmentModule, slno));
          if (!data) throw new Error('No attachment data');
          await RNBlobUtil.fs.writeFile(destPath, data, 'base64');
        }
        if (!cancelled) setUri(`file://${destPath}`);
      } catch {
        if (!cancelled) {
          setError(true);
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [base64, normalizedLocalUri, ext, cacheKey, slno, attachmentModule]);

  const handleLoad = useCallback(() => setLoading(false), []);
  const handleError = useCallback(() => {
    setLoading(false);
    setError(true);
  }, []);
  const open = useCallback(() => setFullScreen(true), []);
  const close = useCallback(() => setFullScreen(false), []);

  if ((!uri && !loading) || error) {
    return (
      <View style={styles.errorBox}>
        <Text style={styles.errorText}>⚠ Image unavailable</Text>
      </View>
    );
  }

  return (
    <>
      <TouchableOpacity
        onPress={open}
        activeOpacity={0.85}
        style={styles.imgWrapper}
        disabled={!uri}
      >
        {(loading || !uri) && (
          <View style={styles.loaderOverlay}>
            <ActivityIndicator color={primaryColor} />
          </View>
        )}
        {uri && (
          <Image
            source={{ uri }}
            style={styles.thumbnail}
            onLoad={handleLoad}
            onError={handleError}
            resizeMode="cover"
            fadeDuration={0}
          />
        )}
        {!loading && uri && (
          <View style={styles.tapHint}>
            <Text style={styles.tapHintText}>Tap to expand</Text>
          </View>
        )}
      </TouchableOpacity>

      {uri && (
        <Modal
          visible={fullScreen}
          transparent
          animationType="fade"
          onRequestClose={close}
        >
          <ImageViewer
            imageUrls={[{ url: uri }]}
            enableSwipeDown
            onSwipeDown={close}
            renderHeader={() => (
              <TouchableOpacity style={styles.closeBtn} onPress={close}>
                <Text style={styles.closeBtnText}>✕</Text>
              </TouchableOpacity>
            )}
            backgroundColor="rgba(0,0,0,0.95)"
          />
        </Modal>
      )}
    </>
  );
});

// ─── Main Export ──────────────────────────────────────────────────────────────
// Accepts three shapes:
//   API attachment (metadata-only list): { SLN0, ATTACHEXT, ATTACHNAME, ... }
//     — Base64 content is fetched lazily via `attachmentModule` + SLN0.
//   API attachment (legacy, inline):     { ATTACHFILE, ATTACHEXT, ATTACHNAME }
//   new local file (from picker):        { uri, name, type }
const AttachmentImageViewer = memo(({ attachment, attachmentModule }) => {
  if (!attachment) return null;

  // normalise both shapes into common fields
  const ext =
    attachment.ATTACHEXT ??
    (attachment.name ? `.${attachment.name.split('.').pop()}` : null);
  const name = attachment.ATTACHNAME ?? attachment.name ?? '';
  const base64 = attachment.ATTACHFILE ?? null;
  const localUri = attachment.uri ?? null;
  const slno = attachment.SLN0 ?? attachment.SLNO ?? null;

  const config = getConfig(ext);
  if (!config) return null;

  // module and number identify the file; name, date and size alone can repeat
  const cacheKey = [
    attachmentModule,
    slno,
    name,
    attachment.ATTACHDATE,
    attachment.ATTACHSIZE,
  ]
    .filter(Boolean)
    .join('_');

  return config.type === 'image' ? (
    <ImageTile
      ext={ext}
      base64={base64}
      localUri={localUri}
      slno={slno}
      attachmentModule={attachmentModule}
      cacheKey={cacheKey}
    />
  ) : (
    <DocumentTile
      name={name}
      ext={ext}
      base64={base64}
      localUri={localUri}
      slno={slno}
      attachmentModule={attachmentModule}
    />
  );
});

const THUMB = 120;

const styles = StyleSheet.create({
  imgWrapper: {
    width: THUMB,
    height: THUMB,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#eee',
  },
  thumbnail: { width: THUMB, height: THUMB },
  loaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f0f0f0',
    zIndex: 1,
  },
  tapHint: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.35)',
    paddingVertical: 3,
    alignItems: 'center',
  },
  tapHintText: { color: '#fff', fontSize: 10 },
  errorBox: {
    width: THUMB,
    height: THUMB,
    borderRadius: 6,
    backgroundColor: '#fdecea',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e74c3c',
  },
  errorText: {
    color: '#e74c3c',
    fontSize: 11,
    textAlign: 'center',
    paddingHorizontal: 6,
  },
  closeBtn: {
    position: 'absolute',
    top: 44,
    right: 16,
    zIndex: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 20,
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  docTile: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f4f4f4',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    marginTop: 6,
  },
  docIcon: { fontSize: 28, marginRight: 10 },
  docInfo: { flex: 1 },
  docLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: primaryColor,
    textTransform: 'uppercase',
  },
  docName: { fontSize: 12, color: '#444', marginTop: 1 },
  docOpen: {
    fontSize: 13,
    color: primaryColor,
    fontWeight: '600',
    marginLeft: 8,
  },
});

export default AttachmentImageViewer;
