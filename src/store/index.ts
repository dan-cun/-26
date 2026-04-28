import { configureStore } from '@reduxjs/toolkit'
import { poetrySlice } from './poetrySlice'

export const store = configureStore({
  reducer: {
    poetry: poetrySlice.reducer,
  },
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch

