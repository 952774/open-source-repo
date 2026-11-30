import { createContext, useContext } from 'react';

export interface AppStateValue {
  favorites: string[];
  installed: Set<string>;
  toggleFavorite: (fullName: string) => boolean;
  openApp: (fullName: string) => void;
}

export const AppStateContext = createContext<AppStateValue>({
  favorites: [],
  installed: new Set(),
  toggleFavorite: () => false,
  openApp: () => {},
});

export const useAppState = () => useContext(AppStateContext);
