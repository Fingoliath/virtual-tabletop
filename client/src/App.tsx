import { useEffect, useState } from 'react'
import { Sidebar } from './components/Sidebar'
import { MapCanvas } from './components/MapCanvas'
import { CharacterSheet } from './components/CharacterSheet'
import { io, Socket } from 'socket.io-client'
import { useUserStore } from './store/userStore'
import { useCharacterStore } from './store/characterStore'
import { useMapStore } from './store/mapStore'
import { useChatStore } from './store/chatStore'

function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  
  const { playerName, setPlayerName, isGM } = useUserStore();
  const [nameInput, setNameInput] = useState(localStorage.getItem('vtt_player_name') || '');

  useEffect(() => {
    // Connect to local server (assumes running on same host, port 3000)
    // In a real LAN scenario, this might need to use window.location.hostname
    const hostname = window.location.hostname;
    const newSocket = io(`http://${hostname}:3000`);
    
    newSocket.on('connect', () => {
      console.log('Connected to VTT server');
      setConnected(true);
    });

    newSocket.on('disconnect', () => {
      console.log('Disconnected from server');
      setConnected(false);
    });

    setSocket(newSocket);

    return () => {
      newSocket.close();
    };
  }, []);

  const handleJoin = () => {
    if (nameInput.trim()) {
      setPlayerName(nameInput.trim());
    }
  };



  const { characters, openCharacterId, setOpenCharacterId, fetchCharacters, addOrUpdateCharacterLocally, removeCharacterLocally } = useCharacterStore();
  const openCharacter = characters.find(c => c.id === openCharacterId);
  const { fetchActiveMapState, setActiveMapIdLocally, setFogEnabledLocally } = useMapStore();
  const { fetchMessages, addMessage } = useChatStore();

  useEffect(() => {
    fetchCharacters();
    fetchActiveMapState();
    fetchMessages();
  }, [fetchCharacters, fetchActiveMapState, fetchMessages]);

  useEffect(() => {
    if (!socket) return;
    
    socket.on('character:add', addOrUpdateCharacterLocally);
    socket.on('character:update', addOrUpdateCharacterLocally);
    socket.on('character:remove', (data: { id: number }) => removeCharacterLocally(data.id));
    socket.on('map:active', (mapId: number) => setActiveMapIdLocally(mapId));
    socket.on('map:fog', (enabled: boolean) => setFogEnabledLocally(enabled));
    socket.on('chat:message', addMessage);

    return () => {
      socket.off('character:add');
      socket.off('character:update');
      socket.off('character:remove');
      socket.off('map:active');
      socket.off('map:fog');
      socket.off('chat:message');
    };
  }, [socket, addOrUpdateCharacterLocally, removeCharacterLocally, setActiveMapIdLocally, setFogEnabledLocally]);

  return (
    <div className="app-container">
      {!playerName ? (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: '#0f172a', color: 'white', width: '100vw', position: 'absolute', zIndex: 9999 }}>
          <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', width: '300px' }}>
            <h2>Join Game</h2>
            <input 
              type="text" 
              placeholder="Enter your Player Name" 
              value={nameInput}
              onChange={e => setNameInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleJoin()}
              style={{ padding: '0.5rem', margin: '1rem 0', width: '100%', borderRadius: '4px', border: '1px solid #3b82f6', background: 'rgba(0,0,0,0.5)', color: 'white', boxSizing: 'border-box' }}
            />
            <button onClick={handleJoin} style={{ padding: '0.5rem 1rem', width: '100%', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', marginBottom: '8px' }}>
              Connect
            </button>
            {isGM && (
              <button onClick={() => setPlayerName('Game Master')} style={{ padding: '0.5rem 1rem', width: '100%', background: 'rgba(255,255,255,0.1)', color: '#94a3b8', border: '1px solid #475569', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>
                Skip (Join as GM)
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <Sidebar connected={connected} />
          <div className="main-content">
            <MapCanvas socket={socket} />
            {openCharacter && (
              <CharacterSheet character={openCharacter} onClose={() => setOpenCharacterId(null)} />
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default App
