import React, { useState } from 'react';
import { View, StyleSheet, Image } from 'react-native';
import { AppLogo } from '../../../../Images/index';
import LoginButton from '../../../../Screens/CommonComponents/LoginButton';
import { primaryColor } from '../../../../utility/colors';
import AppTextInput from '../../../../Screens/CommonComponents/AppTextInput';

const ChangePassword = props => {
  const [TemporaryPassword, setTemporaryPassword] = useState('');
  const [NewPassword, setNewPassword] = useState('');
  const [ConfirmPassword, setConfirmPassword] = useState('');
  const [HideTempPassword] = useState(true);
  const [HideNewPassword] = useState(true);
  const [HideConfirmPassword] = useState(true);

  return (
    <View style={styles.container}>
      <View>
        <View style={{ alignItems: 'center', marginTop: '30%' }}>
          <Image source={AppLogo} style={styles.AppLogoImage} />
        </View>
        <AppTextInput variant="outlined"
          placeholder="Temporary Password"
          secureTextEntry={HideTempPassword}
          value={TemporaryPassword}
          onChangeText={setTemporaryPassword}
        />

        <AppTextInput variant="outlined"
          placeholder="New Password"
          secureTextEntry={HideNewPassword}
          value={NewPassword}
          onChangeText={setNewPassword}
        />
        <AppTextInput variant="outlined"
          placeholder="Confirm Password"
          secureTextEntry={HideConfirmPassword}
          value={ConfirmPassword}
          onChangeText={setConfirmPassword}
        />
      </View>
      <LoginButton
        title="SUBMIT"
        onPress={() => props.navigation.navigate('MPinOtp')}
      />
    </View>
  );
};

export default ChangePassword;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  AppLogoImage: {
    width: 200,
    height: 200,
  },
  ForgotPasswordText: {
    color: primaryColor,
    fontSize: 16,
  },
});
