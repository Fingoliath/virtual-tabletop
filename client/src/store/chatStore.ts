import { create } from 'zustand';

export interface ChatMessage {
  id: number;
  senderName: string;
  content: string;
  timestamp: string;
}

interface ChatState {
  messages: ChatMessage[];
  setMessages: (messages: ChatMessage[]) => void;
  addMessage: (msg: ChatMessage) => void;
  fetchMessages: () => Promise<void>;
}

export const useChatStore = create<ChatState>((set) => ({
  messages: [],
  setMessages: (messages) => set({ messages }),
  addMessage: (msg) => set((state) => ({ messages: [...state.messages, msg] })),
  fetchMessages: async () => {
    try {
      const res = await fetch(`http://${window.location.hostname}:3000/api/chat`);
      const messages = await res.json();
      set({ messages });
    } catch (e) {
      console.error('Failed to fetch chat messages', e);
    }
  }
}));
