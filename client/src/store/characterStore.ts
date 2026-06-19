import { create } from 'zustand';

export interface CharacterData {
  id: number;
  name: string;
  system: string;
  ownerName: string | null;
  assetId: number | null;
  data: any; // D&D 2024 JSON schema
}

interface CharacterState {
  characters: CharacterData[];
  openCharacterId: number | null;
  setOpenCharacterId: (id: number | null) => void;
  setCharacters: (characters: CharacterData[]) => void;
  fetchCharacters: () => Promise<void>;
  createCharacter: (char: Partial<CharacterData>) => Promise<void>;
  updateCharacter: (id: number, char: Partial<CharacterData>) => Promise<void>;
  deleteCharacter: (id: number) => Promise<void>;
  
  // Local state update from socket
  addOrUpdateCharacterLocally: (char: CharacterData) => void;
  removeCharacterLocally: (id: number) => void;
}

export const useCharacterStore = create<CharacterState>((set) => ({
  characters: [],
  openCharacterId: null,
  setOpenCharacterId: (id) => set({ openCharacterId: id }),
  setCharacters: (characters) => set({ characters }),
  fetchCharacters: async () => {
    try {
      const res = await fetch(`http://${window.location.hostname}:3000/api/characters`);
      const characters = await res.json();
      set({ characters });
    } catch (e) {
      console.error('Failed to fetch characters', e);
    }
  },
  createCharacter: async (char) => {
    await fetch(`http://${window.location.hostname}:3000/api/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(char)
    });
  },
  updateCharacter: async (id, char) => {
    // Optimistic local update
    set((state) => ({
      characters: state.characters.map(c => c.id === id ? { ...c, ...char } : c)
    }));
    await fetch(`http://${window.location.hostname}:3000/api/characters/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(char)
    });
  },
  deleteCharacter: async (id) => {
    await fetch(`http://${window.location.hostname}:3000/api/characters/${id}`, { method: 'DELETE' });
  },
  
  addOrUpdateCharacterLocally: (char) => set((state) => {
    const exists = state.characters.find(c => c.id === char.id);
    if (exists) {
      return { characters: state.characters.map(c => c.id === char.id ? char : c) };
    } else {
      return { characters: [...state.characters, char] };
    }
  }),
  removeCharacterLocally: (id) => set((state) => ({
    characters: state.characters.filter(c => c.id !== id)
  }))
}));
