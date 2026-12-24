import React, { forwardRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import {
  lightGreyTextColor,
  primaryColor,
  PurpleColor,
  whiteColor,
} from '../../utility/colors';
import { W, H } from '../../utility/GlobalStyles';

// The single text input of the app. Accepts every TextInput prop, plus:
//   variant   - 'underline' | 'simple' | 'outlined'. Leave it out to style the
//               input yourself through `style`.
//   baseColor - text color
//   fontSize  - text size
const VARIANTS = {
  underline: {
    props: {
      autoCapitalize: 'none',
      returnKeyType: 'done',
      placeholderTextColor: '#c0c0c0',
    },
    fontSize: 16,
  },
  simple: {
    props: {
      returnKeyType: 'done',
      placeholderTextColor: lightGreyTextColor,
    },
    fontSize: 14,
  },
  outlined: {
    props: {
      autoCapitalize: 'words',
      returnKeyType: 'done',
      placeholderTextColor: '#c0c0c0',
    },
    fontSize: 14,
  },
};

const AppTextInput = forwardRef(
  ({ variant, value, style, baseColor, fontSize, ...props }, ref) => {
    const config = VARIANTS[variant];
    const size = fontSize ?? config?.fontSize;
    const multiline = variant === 'outlined' && props.multiline;

    const input = (
      <TextInput
        ref={ref}
        {...config?.props}
        {...(multiline && { returnKeyType: undefined })}
        {...props}
        // TextInput renders only strings, so numbers would show as empty.
        value={value === undefined ? undefined : String(value ?? '')}
        style={[
          styles.text,
          variant && styles[multiline ? 'outlinedMultiline' : variant],
          size && { fontSize: size },
          baseColor && { color: baseColor },
          style,
        ]}
      />
    );

    if (!variant) {
      return input;
    }
    return <View style={styles[`${variant}Container`]}>{input}</View>;
  },
);

const styles = StyleSheet.create({
  // Default text color, so typed text stays visible on the white screens.
  text: {
    color: '#333333',
  },
  underlineContainer: {
    alignItems: 'center',
  },
  underline: {
    width: W(320),
    paddingLeft: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: PurpleColor,
  },
  simpleContainer: {
    alignItems: 'center',
  },
  simple: {
    width: W(320),
    borderWidth: 0.5,
    borderColor: whiteColor,
    borderBottomColor: lightGreyTextColor,
    paddingBottom: 10,
    paddingLeft: 10,
    marginTop: 30,
    color: lightGreyTextColor,
  },
  outlinedContainer: {
    alignItems: 'center',
    marginTop: 10,
  },
  outlined: {
    width: W(340),
    height: 48,
    borderWidth: 1,
    borderRadius: 4,
    borderColor: primaryColor,
    paddingHorizontal: 12,
  },
  outlinedMultiline: {
    width: W(340),
    height: H(120),
    borderWidth: 1,
    borderRadius: 4,
    borderColor: primaryColor,
    paddingHorizontal: 12,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
});

export default AppTextInput;
