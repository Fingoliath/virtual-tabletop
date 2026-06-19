import { create } from 'zustand';

interface UserState {
  playerName: string | null;
  setPlayerName: (name: string) => void;
  isGM: boolean;
}

const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

export const useUserStore = create<UserState>((set) => ({
  playerName: null,
  setPlayerName: (name) => {
    localStorage.setItem('vtt_player_name', name);
    set({ playerName: name });
  },
  isGM: isLocal
}));
