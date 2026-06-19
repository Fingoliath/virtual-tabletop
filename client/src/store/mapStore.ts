import { create } from 'zustand';

export interface MapData {
  id: number;
  name: string;
  filename: string;
  gridSize: number;
  offsetX: number;
  offsetY: number;
}

interface MapState {
  maps: MapData[];
  activeMapId: number | null;
  fogEnabled: boolean;
  setMaps: (maps: MapData[]) => void;
  fetchMaps: () => Promise<void>;
  addMap: (map: MapData) => void;
  setActiveMapId: (id: number | null) => Promise<void>;
  setActiveMapIdLocally: (id: number | null) => void;
  setFogEnabled: (enabled: boolean) => Promise<void>;
  setFogEnabledLocally: (enabled: boolean) => void;
  deleteMap: (id: number) => Promise<void>;
  fetchActiveMapState: () => Promise<void>;
  updateMap: (id: number, data: Partial<MapData>) => Promise<void>;
  updateMapLocally: (id: number, data: Partial<MapData>) => void;
}

export const useMapStore = create<MapState>((set, get) => ({
  maps: [],
  activeMapId: null,
  fogEnabled: false,
  setMaps: (maps) => set({ maps }),
  fetchMaps: async () => {
    try {
      const res = await fetch(`http://${window.location.hostname}:3000/api/maps`);
      const maps = await res.json();
      set({ maps });
    } catch (e) {
      console.error('Failed to fetch maps', e);
    }
  },
  fetchActiveMapState: async () => {
    try {
      const res = await fetch(`http://${window.location.hostname}:3000/api/state`);
      const data = await res.json();
      if (data.activeMapId !== null) {
        set({ activeMapId: data.activeMapId });
      }
      if (data.fogEnabled !== undefined) {
        set({ fogEnabled: data.fogEnabled });
      }
    } catch (e) {
      console.error(e);
    }
  },
  addMap: (map) => set((state) => ({ maps: [...state.maps, map] })),
  setActiveMapId: async (id) => {
    set({ activeMapId: id });
    await fetch(`http://${window.location.hostname}:3000/api/state/map`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mapId: id })
    });
  },
  setActiveMapIdLocally: (id) => set({ activeMapId: id }),
  setFogEnabled: async (enabled) => {
    set({ fogEnabled: enabled });
    await fetch(`http://${window.location.hostname}:3000/api/state/fog`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled })
    });
  },
  setFogEnabledLocally: (enabled) => set({ fogEnabled: enabled }),
  deleteMap: async (id) => {
    try {
      await fetch(`http://${window.location.hostname}:3000/api/maps/${id}`, { method: 'DELETE' });
      const currentMaps = get().maps.filter(m => m.id !== id);
      set({ maps: currentMaps });
      if (get().activeMapId === id) {
        set({ activeMapId: currentMaps.length > 0 ? currentMaps[0].id : null });
      }
    } catch (e) {
      console.error('Failed to delete map', e);
    }
  },
  updateMap: async (id, data) => {
    set((state) => ({ maps: state.maps.map(m => m.id === id ? { ...m, ...data } : m) }));
    try {
      await fetch(`http://${window.location.hostname}:3000/api/maps/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    } catch (e) {
      console.error('Failed to update map', e);
    }
  },
  updateMapLocally: (id, data) => set((state) => ({
    maps: state.maps.map(m => m.id === id ? { ...m, ...data } : m)
  }))
}));
