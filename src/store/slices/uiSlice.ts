import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface UIState {
  isLoading: boolean;
  error: string | null;
  theme: 'light' | 'dark';
  unreadNotifications: number;
}

const initialState: UIState = {
  isLoading: false,
  error: null,
  theme: 'dark',
  unreadNotifications: 0,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
    setTheme: (state, action: PayloadAction<'light' | 'dark'>) => {
      state.theme = action.payload;
    },
    setUnreadNotifications: (state, action: PayloadAction<number>) => {
      state.unreadNotifications = action.payload;
    },
  },
});

export const {
  setLoading,
  setError,
  setTheme,
  setUnreadNotifications,
} = uiSlice.actions;

export default uiSlice.reducer;
