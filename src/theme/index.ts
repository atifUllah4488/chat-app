export const colors = {
  light: {
    primary: '#007AFF',
    secondary: '#5856D6',
    background: '#FFFFFF',
    surface: '#F2F2F7',
    text: '#000000',
    textSecondary: '#8E8E93',
    border: '#C6C6C8',
    success: '#34C759',
    warning: '#FF9500',
    error: '#FF3B30',
    messageSent: '#007AFF',
    messageReceived: '#E5E5EA',
    accent: '#E5F1FF',
  },
  dark: {
    primary: '#00A884',
    secondary: '#128C7E',
    background: '#0B141A',
    surface: '#1F2C34',
    text: '#E9EDEF',
    textSecondary: '#8696A0',
    border: '#222D34',
    success: '#00A884',
    warning: '#FF9500',
    error: '#FF453A',
    messageSent: '#005C4B',
    messageReceived: '#202C33',
    accent: '#0A332C',
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const borderRadius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  full: 9999,
};

export const typography = {
  h1: {
    fontSize: 32,
    fontWeight: 'bold' as const,
  },
  h2: {
    fontSize: 28,
    fontWeight: 'bold' as const,
  },
  h3: {
    fontSize: 24,
    fontWeight: '600' as const,
  },
  body: {
    fontSize: 16,
    fontWeight: 'normal' as const,
  },
  caption: {
    fontSize: 14,
    fontWeight: 'normal' as const,
  },
  small: {
    fontSize: 12,
    fontWeight: 'normal' as const,
  },
};
