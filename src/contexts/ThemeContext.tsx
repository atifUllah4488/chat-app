import React, { createContext, useContext, ReactNode } from 'react';
import { useAppSelector } from '../store/hooks';
import { colors } from '../theme';

interface ThemeContextType {
  colors: typeof colors.light;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const theme = useAppSelector(state => state.ui.theme);
  const isDark = theme === 'dark';

  return (
    <ThemeContext.Provider value={{ colors: colors[theme], isDark }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
};
