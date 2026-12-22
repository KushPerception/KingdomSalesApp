import PropTypes from 'prop-types';
import React from 'react';
import {
  View,
  Dimensions,
  StyleSheet,
  Platform,TouchableOpacity
} from 'react-native';

const Card = props => {
  // default values are set here because React 19 ignores defaultProps on function components
  const {
    children,
    backgroundColor = '#ffffff',
    elevation = 3,
    shadowOpacity = 0.1,
    onPress,
    disabled,
  } = props;

  const cardStyle = Platform.select({
    ios: () => 
      StyleSheet.create({
        container: {
          shadowRadius:elevation, 
          shadowOpacity:shadowOpacity, 
          shadowOffset:{ width: 0, height: elevation },

          backgroundColor,
        }
      }),
    android: () => 
      StyleSheet.create({
        container: {
          elevation:elevation,
          backgroundColor,
        }
      })
  })();

  return(
    <View>
    {disabled?
      <View style={[cardStyle.container, props.style]}>
      {children}
    </View>
    :
    <TouchableOpacity  onPress = {onPress} style={[cardStyle.container, props.style]}>
      {children}
    </TouchableOpacity>
    }

    </View>
   
  )

}

Card.prototype = {
  backgroundColor: PropTypes.string,
  elevation: PropTypes.number,
  cornerRadius: PropTypes.number,
  shadowOpacity: PropTypes.number
}

export default Card