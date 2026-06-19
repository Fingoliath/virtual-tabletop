import { create } from 'zustand';

export interface TokenData {
  id: number;
  name: string;
  filename: string;
  mapId: number | null;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  hp: number;
  maxHp: number;
  ac: number;
  characterId: number | null;
}

export interface TokenAsset {
  id: number;
  name: string;
  filename: string;
}

interface TokenState {
  tokens: TokenData[];
  assets: TokenAsset[];
  selectedTokenId: number | null;
  setSelectedTokenId: (id: number | null) => void;
  setTokens: (tokens: TokenData[]) => void;
  addToken: (token: TokenData) => void;
  removeTokenFromState: (id: number) => void;
  updateTokenPosition: (id: number, x: number, y: number) => void;
  updateTokenHp: (id: number, hp: number) => void;
  updateTokenScale: (id: number, scale: number) => void;
  updateTokenRotation: (id: number, rotation: number) => void;
  updateTokenDataLocally: (id: number, data: Partial<TokenData>) => void;
  fetchTokens: () => Promise<void>;
  fetchAssets: () => Promise<void>;
  spawnToken: (asset: TokenAsset, mapId: number, x: number, y: number) => Promise<void>;
  deleteToken: (id: number) => Promise<void>;
  deleteAsset: (id: number) => Promise<void>;
}

export const useTokenStore = create<TokenState>((set, get) => ({
  tokens: [],
  assets: [],
  selectedTokenId: null,
  setSelectedTokenId: (id) => set({ selectedTokenId: id }),
  setTokens: (tokens) => set({ tokens }),
  addToken: (token) => set((state) => ({ tokens: [...state.tokens, token] })),
  removeTokenFromState: (id) => set((state) => {
    return { 
      tokens: state.tokens.filter(t => t.id !== id),
      selectedTokenId: state.selectedTokenId === id ? null : state.selectedTokenId
    };
  }),
  updateTokenPosition: (id, x, y) => set((state) => ({
    tokens: state.tokens.map(t => t.id === id ? { ...t, x, y } : t)
  })),
  updateTokenHp: (id, hp) => {
    set((state) => ({ tokens: state.tokens.map(t => t.id === id ? { ...t, hp } : t) }));
    fetch(`http://${window.location.hostname}:3000/api/tokens/${id}/hp`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hp })
    }).catch(console.error);
  },
  updateTokenScale: (id, scale) => {
    set((state) => ({ tokens: state.tokens.map(t => t.id === id ? { ...t, scale } : t) }));
    fetch(`http://${window.location.hostname}:3000/api/tokens/${id}/scale`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scale })
    }).catch(console.error);
  },
  updateTokenRotation: (id, rotation) => {
    set((state) => ({ tokens: state.tokens.map(t => t.id === id ? { ...t, rotation } : t) }));
    fetch(`http://${window.location.hostname}:3000/api/tokens/${id}/rotation`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rotation })
    }).catch(console.error);
  },
  updateTokenDataLocally: (id, data) => {
    set((state) => ({
      tokens: state.tokens.map(t => t.id === id ? { ...t, ...data } : t)
    }));
  },
  fetchTokens: async () => {
    try {
      const res = await fetch(`http://${window.location.hostname}:3000/api/tokens`);
      const tokens = await res.json();
      set({ tokens });
    } catch (e) {
      console.error('Failed to fetch tokens', e);
    }
  },
  fetchAssets: async () => {
    try {
      const res = await fetch(`http://${window.location.hostname}:3000/api/token-assets`);
      const assets = await res.json();
      set({ assets });
    } catch (e) {
      console.error('Failed to fetch token assets', e);
    }
  },
  spawnToken: async (asset, mapId, x, y) => {
    await fetch(`http://${window.location.hostname}:3000/api/tokens`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: asset.name, filename: asset.filename, mapId, x, y })
    });
  },
  deleteToken: async (id) => {
    await fetch(`http://${window.location.hostname}:3000/api/tokens/${id}`, { method: 'DELETE' });
    get().removeTokenFromState(id);
  },
  deleteAsset: async (id) => {
    await fetch(`http://${window.location.hostname}:3000/api/token-assets/${id}`, { method: 'DELETE' });
    set((state) => ({ assets: state.assets.filter(a => a.id !== id) }));
  }
}));
