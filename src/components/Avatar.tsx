import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { useTheme } from '../contexts/ThemeContext';
import { spacing, borderRadius } from '../theme';

interface AvatarProps {
  name?: string;
  size?: number;
  uri?: string;
  showOnlineIndicator?: boolean;
  isOnline?: boolean;
  style?: any;
}

export const Avatar: React.FC<AvatarProps> = ({
  name = 'User',
  size = 40,
  uri,
  showOnlineIndicator = false,
  isOnline = false,
  style,
}) => {
  const { colors } = useTheme();
  const initials = name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const avatarStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: colors.surface,
  };

  const textStyle = {
    fontSize: size * 0.4,
    color: colors.text,
  };

  return (
    <View style={[styles.container, style]}>
      {uri ? (
        <Image source={{ uri }} style={[styles.image, avatarStyle]} />
      ) : (
        <View style={[styles.placeholder, avatarStyle]}>
          <Text style={[styles.initials, textStyle]}>{initials}</Text>
        </View>
      )}
      {showOnlineIndicator && (
        <View
          style={[
            styles.onlineIndicator,
            {
              backgroundColor: isOnline ? colors.success : colors.border,
              borderColor: colors.background,
            },
          ]}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  image: {
    resizeMode: 'cover',
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontWeight: '600',
  },
  onlineIndicator: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
});
