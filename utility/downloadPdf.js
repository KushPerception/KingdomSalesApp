import { Alert, Platform } from 'react-native';
import RNFetchBlob from 'react-native-blob-util';

const failed = () => Alert.alert('File download failed. Please try again.');

// iOS apps have no shared Downloads folder, so the saved file is opened in the
// system preview, from where it can be saved to Files or shared
const downloadForIos = async (url, name) => {
  const fileName = String(name).replace(/[^\w.-]+/g, '-');
  const path = `${RNFetchBlob.fs.dirs.DocumentDir}/${fileName}.pdf`;
  const res = await RNFetchBlob.config({ path }).fetch('GET', url);
  // fetch also succeeds on an error reply, which would be saved as the "PDF"
  if (res.info().status !== 200) {
    await RNFetchBlob.fs.unlink(path);
    throw new Error('Download failed: ' + res.info().status);
  }
  await RNFetchBlob.ios.openDocument(path);
};

const downloadForAndroid = async url => {
  await RNFetchBlob.config({
    fileCache: true,
    addAndroidDownloads: {
      description: 'downloading file...',
      notification: true,
      mime: 'application/pdf',
      useDownloadManager: true,
    },
  }).fetch('GET', url);
  Alert.alert('File Download Successfully.');
};

const downloadPdf = async (url, name) => {
  try {
    if (Platform.OS === 'ios') {
      await downloadForIos(url, name);
    } else {
      await downloadForAndroid(url);
    }
  } catch (error) {
    console.log(error);
    failed();
  }
};

export default downloadPdf;
