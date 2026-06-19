import { Map, Upload, Trash2, Box, ArrowRightCircle, Users, MessageSquare } from 'lucide-react';
import { useMapStore } from '../store/mapStore';
import { useTokenStore } from '../store/tokenStore';
import { useCharacterStore } from '../store/characterStore';
import { useUserStore } from '../store/userStore';
import { useChatStore } from '../store/chatStore';
import { useEffect, useRef, useState, Fragment } from 'react';

interface SidebarProps {
  connected: boolean;
}

export function Sidebar({ connected }: SidebarProps) {
  const { isGM, playerName } = useUserStore();
  const [activeTab, setActiveTab] = useState<'maps' | 'tokens' | 'characters' | 'tools' | 'chat'>('chat');
  const { maps, activeMapId, fogEnabled, setFogEnabled, fetchMaps, addMap, setActiveMapId, deleteMap, updateMap } = useMapStore();
  const { assets, tokens, fetchTokens, fetchAssets, deleteAsset, spawnToken, updateTokenDataLocally, selectedTokenId, setSelectedTokenId } = useTokenStore();
  const { characters, createCharacter, deleteCharacter, setOpenCharacterId } = useCharacterStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const tokenInputRef = useRef<HTMLInputElement>(null);

  const [newCharName, setNewCharName] = useState('');
  const [newCharOwner, setNewCharOwner] = useState('');
  const [newCharAsset, setNewCharAsset] = useState<number | ''>('');
  const [showCreateChar, setShowCreateChar] = useState(false);
  
  const [diceModifier, setDiceModifier] = useState<number>(0);
  const { messages } = useChatStore();
  const chatEndRef = useRef<HTMLDivElement>(null);

  const rollDice = async (sides: number) => {
    const rawResult = Math.floor(Math.random() * sides) + 1;
    const finalResult = rawResult + diceModifier;
    
    let formula = `d${sides}`;
    if (diceModifier > 0) formula += ` + ${diceModifier}`;
    if (diceModifier < 0) formula += ` - ${Math.abs(diceModifier)}`;
    
    const content = `Rolled ${formula} and got **${finalResult}** (Raw: ${rawResult})`;
    
    try {
      await fetch(`http://${window.location.hostname}:3000/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderName: playerName || 'GM', content, timestamp: new Date().toISOString() })
      });
    } catch(e) {
      console.error('Failed to send dice roll to chat', e);
    }
  };

  useEffect(() => {
    if (activeTab === 'chat' && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activeTab]);

  useEffect(() => {
    fetchMaps();
    fetchTokens();
    fetchAssets();
  }, [fetchMaps, fetchTokens, fetchAssets]);

  const handleUploadMap = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('mapImage', file);

    try {
      const res = await fetch(`http://${window.location.hostname}:3000/api/maps`, {
        method: 'POST',
        body: formData,
      });
      const newMap = await res.json();
      addMap(newMap);
      setActiveMapId(newMap.id);
    } catch (err) {
      console.error('Upload failed', err);
    }
  };

  const handleUploadToken = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('tokenImage', file);

    try {
      await fetch(`http://${window.location.hostname}:3000/api/token-assets`, {
        method: 'POST',
        body: formData,
      });
      // Refresh assets after upload
      fetchAssets();
    } catch (err) {
      console.error('Token upload failed', err);
    }
  };

  return (
    <div className="sidebar glass-panel" style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
      <h2>Foundry Clone</h2>
      <div style={{ marginBottom: '20px', fontSize: '0.85rem', color: connected ? '#4ade80' : '#f87171' }}>
        {connected ? '● Connected to Server' : '○ Disconnected'}
      </div>
      {/* Navigation */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
        {isGM && (
          <button 
            onClick={() => setActiveTab('maps')}
            style={{ flex: 1, padding: '8px', background: 'transparent', border: 'none', color: activeTab === 'maps' ? '#fff' : '#888', borderBottom: activeTab === 'maps' ? '2px solid #3b82f6' : 'none', cursor: 'pointer' }}
          >
            Maps
          </button>
        )}
        {isGM && (
          <button 
            onClick={() => setActiveTab('tokens')}
            style={{ flex: 1, padding: '8px', background: 'transparent', border: 'none', color: activeTab === 'tokens' ? '#fff' : '#888', borderBottom: activeTab === 'tokens' ? '2px solid #3b82f6' : 'none', cursor: 'pointer' }}
          >
            Tokens
          </button>
        )}
        <button 
          onClick={() => setActiveTab('characters')}
          style={{ flex: 1, padding: '8px', background: 'transparent', border: 'none', color: activeTab === 'characters' ? '#fff' : '#888', borderBottom: activeTab === 'characters' ? '2px solid #3b82f6' : 'none', cursor: 'pointer' }}
        >
          Actors
        </button>
        <button 
          onClick={() => setActiveTab('tools')}
          style={{ flex: 1, padding: '8px', background: 'transparent', border: 'none', color: activeTab === 'tools' ? '#fff' : '#888', borderBottom: activeTab === 'tools' ? '2px solid #3b82f6' : 'none', cursor: 'pointer' }}
        >
          Tools
        </button>
        <button 
          onClick={() => setActiveTab('chat')}
          style={{ flex: 1, padding: '8px', background: 'transparent', border: 'none', color: activeTab === 'chat' ? '#fff' : '#888', borderBottom: activeTab === 'chat' ? '2px solid #3b82f6' : 'none', cursor: 'pointer', display: 'flex', justifyContent: 'center' }}
          title="Chat Log"
        >
          <MessageSquare size={16} />
        </button>
      </div>

      {activeTab === 'maps' && (
        <div className="menu-group">
          {maps.map((map) => (
            <Fragment key={map.id}>
            <div 
              className="menu-item" 
              style={{ background: activeMapId === map.id ? 'rgba(59, 130, 246, 0.2)' : '', display: 'flex', justifyContent: 'space-between' }}
              onClick={() => setActiveMapId(map.id)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Map size={16} />
                <span style={{ fontSize: '14px' }}>{map.name}</span>
              </div>
              <button 
                onClick={(e) => { e.stopPropagation(); deleteMap(map.id); }}
                style={{ background: 'transparent', border: 'none', color: '#f87171', cursor: 'pointer', padding: 0 }}
                title="Delete Map"
              >
                <Trash2 size={16} />
              </button>
            </div>
            {activeMapId === map.id && (
              <div style={{ padding: '8px', background: 'rgba(0,0,0,0.3)', borderBottom: '1px solid var(--border)' }}>
                <h4 style={{ fontSize: '12px', color: '#888', margin: '0 0 8px 0' }}>Grid Alignment</h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                  <div>
                    <label style={{ fontSize: '10px', color: '#888' }}>Size (px)</label>
                    <input 
                      type="number" 
                      value={map.gridSize || 50} 
                      onChange={(e) => updateMap(map.id, { gridSize: parseInt(e.target.value) || 50 })} 
                      style={{ width: '100%', padding: '4px', background: 'rgba(0,0,0,0.5)', border: '1px solid #555', color: 'white', borderRadius: '4px', boxSizing: 'border-box' }} 
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '10px', color: '#888' }}>Offset X</label>
                    <input 
                      type="number" 
                      value={map.offsetX || 0} 
                      onChange={(e) => updateMap(map.id, { offsetX: parseInt(e.target.value) || 0 })} 
                      style={{ width: '100%', padding: '4px', background: 'rgba(0,0,0,0.5)', border: '1px solid #555', color: 'white', borderRadius: '4px', boxSizing: 'border-box' }} 
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '10px', color: '#888' }}>Offset Y</label>
                    <input 
                      type="number" 
                      value={map.offsetY || 0} 
                      onChange={(e) => updateMap(map.id, { offsetY: parseInt(e.target.value) || 0 })} 
                      style={{ width: '100%', padding: '4px', background: 'rgba(0,0,0,0.5)', border: '1px solid #555', color: 'white', borderRadius: '4px', boxSizing: 'border-box' }} 
                    />
                  </div>
                </div>
              </div>
            )}
            </Fragment>
          ))}

          <div className="menu-item" onClick={() => fileInputRef.current?.click()} style={{ justifyContent: 'center', background: 'rgba(255,255,255,0.05)', border: '1px dashed var(--border)', marginTop: '8px' }}>
            <Upload size={16} />
            <span style={{ fontSize: '14px' }}>Upload Map</span>
            <input type="file" ref={fileInputRef} style={{ display: 'none' }} accept="image/*" onChange={handleUploadMap} />
          </div>
        </div>
      )}

      {activeTab === 'tokens' && (
        <div className="menu-group">
          <p style={{ fontSize: '12px', color: '#888', marginBottom: '12px' }}>
            Double-click a token on the map to remove it.
          </p>
          {assets.map((asset) => (
            <div key={asset.id} className="menu-item" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', overflow: 'hidden' }}>
                <Box size={16} />
                <span style={{ fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }}>
                  {asset.name}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button 
                  onClick={() => {
                    if (activeMapId) {
                      const map = maps.find(m => m.id === activeMapId);
                      const gx = map?.gridSize || 50;
                      const ox = map?.offsetX || 0;
                      const oy = map?.offsetY || 0;
                      const spawnX = Math.round((100 - ox) / gx) * gx + ox;
                      const spawnY = Math.round((100 - oy) / gx) * gx + oy;
                      spawnToken(asset, activeMapId, spawnX, spawnY);
                    } else {
                      alert("Select a map first!");
                    }
                  }}
                  style={{ background: 'transparent', border: 'none', color: '#3b82f6', cursor: 'pointer', padding: 0 }}
                  title="Spawn on Map"
                >
                  <ArrowRightCircle size={16} />
                </button>
                <button 
                  onClick={() => deleteAsset(asset.id)}
                  style={{ background: 'transparent', border: 'none', color: '#f87171', cursor: 'pointer', padding: 0 }}
                  title="Delete Token Asset"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}

          <div className="menu-item" onClick={() => tokenInputRef.current?.click()} style={{ justifyContent: 'center', background: 'rgba(255,255,255,0.05)', border: '1px dashed var(--border)', marginTop: '8px' }}>
            <Upload size={16} />
            <span style={{ fontSize: '14px' }}>Upload Token Asset</span>
            <input type="file" ref={tokenInputRef} style={{ display: 'none' }} accept="image/*" onChange={handleUploadToken} />
          </div>
        </div>
      )}

      {activeTab === 'characters' && (
        <div className="menu-group">
          {isGM && (
            <div style={{ marginBottom: '16px' }}>
              <button 
                onClick={() => setShowCreateChar(!showCreateChar)}
                style={{ width: '100%', padding: '8px', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', marginBottom: '8px' }}
              >
                {showCreateChar ? 'Cancel' : 'Create Character'}
              </button>
              
              {showCreateChar && (
                <div style={{ padding: '8px', background: 'rgba(255,255,255,0.05)', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.1)' }}>
                  <input type="text" placeholder="Character Name" value={newCharName} onChange={e => setNewCharName(e.target.value)} style={{ width: '100%', padding: '4px', marginBottom: '8px', borderRadius: '4px', border: '1px solid #555', background: 'rgba(0,0,0,0.5)', color: 'white', boxSizing: 'border-box' }} />
                  <input type="text" placeholder="Owner Name (leave blank for GM)" value={newCharOwner} onChange={e => setNewCharOwner(e.target.value)} style={{ width: '100%', padding: '4px', marginBottom: '8px', borderRadius: '4px', border: '1px solid #555', background: 'rgba(0,0,0,0.5)', color: 'white', boxSizing: 'border-box' }} />
                  <select value={newCharAsset} onChange={e => setNewCharAsset(Number(e.target.value))} style={{ width: '100%', padding: '4px', marginBottom: '8px', borderRadius: '4px', border: '1px solid #555', background: 'rgba(0,0,0,0.5)', color: 'white', boxSizing: 'border-box' }}>
                    <option value="">Select Token Image...</option>
                    {assets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                  <button 
                    onClick={() => {
                      if (!newCharName) return;
                      createCharacter({ name: newCharName, ownerName: newCharOwner || null, assetId: newCharAsset || null });
                      setNewCharName(''); setNewCharOwner(''); setNewCharAsset(''); setShowCreateChar(false);
                    }}
                    style={{ width: '100%', padding: '4px', background: '#22c55e', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                  >
                    Save Character
                  </button>
                </div>
              )}
            </div>
          )}

          {characters.map((char) => {
            const isOwner = isGM || char.ownerName === playerName;
            if (!isOwner) return null; // Players only see their own sheets

            return (
              <div key={char.id} className="menu-item" style={{ display: 'flex', justifyContent: 'space-between', cursor: 'pointer' }} onClick={() => setOpenCharacterId(char.id)}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', overflow: 'hidden' }}>
                  <Users size={16} />
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }}>
                      {char.name}
                    </span>
                    <span style={{ fontSize: '10px', color: '#888' }}>
                      {char.ownerName ? `Player: ${char.ownerName}` : 'NPC'}
                    </span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  {isGM && (
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        if (activeMapId && char.assetId) {
                          const asset = assets.find(a => a.id === char.assetId);
                          if (asset) {
                            const map = maps.find(m => m.id === activeMapId);
                            const gx = map?.gridSize || 50;
                            const ox = map?.offsetX || 0;
                            const oy = map?.offsetY || 0;
                            const spawnX = Math.round((100 - ox) / gx) * gx + ox;
                            const spawnY = Math.round((100 - oy) / gx) * gx + oy;
                            
                            spawnToken(asset, activeMapId, spawnX, spawnY).then(() => {
                              // Link the spawned token to this character by passing characterId. 
                              // Since spawnToken takes an asset, we should update spawnToken to accept characterId.
                              // For now, we will do a custom fetch here instead of spawnToken to pass characterId.
                              fetch(`http://${window.location.hostname}:3000/api/tokens`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ name: char.name, filename: asset.filename, mapId: activeMapId, x: spawnX, y: spawnY, hp: char.data.hp.value, maxHp: char.data.hp.max, characterId: char.id })
                              });
                            });
                          } else {
                            alert("Token asset not found!");
                          }
                        } else {
                          alert("Select a map and ensure character has a token asset!");
                        }
                      }}
                      style={{ background: 'transparent', border: 'none', color: '#3b82f6', cursor: 'pointer', padding: 0 }}
                      title="Spawn on Map"
                    >
                      <ArrowRightCircle size={16} />
                    </button>
                  )}
                  {isGM && (
                    <button 
                      onClick={(e) => { e.stopPropagation(); deleteCharacter(char.id); }}
                      style={{ background: 'transparent', border: 'none', color: '#f87171', cursor: 'pointer', padding: 0 }}
                      title="Delete Character"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Tokens on Map */}
          {isGM && (
            <div style={{ marginTop: '24px' }}>
              <h3 style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '8px' }}>Tokens on Map</h3>
              {tokens.filter(t => t.mapId === activeMapId && !t.characterId).length === 0 && (
                <div style={{ fontSize: '12px', color: '#888' }}>No generic tokens on the map.</div>
              )}
              {tokens.filter(t => t.mapId === activeMapId && !t.characterId).map(token => (
                <div 
                  key={token.id} 
                  style={{ 
                    background: selectedTokenId === token.id ? 'rgba(59, 130, 246, 0.3)' : 'rgba(255,255,255,0.05)', 
                    border: selectedTokenId === token.id ? '1px solid #3b82f6' : '1px solid transparent',
                    padding: '8px', 
                    marginBottom: '8px', 
                    borderRadius: '4px',
                    cursor: 'pointer'
                  }}
                  onClick={() => setSelectedTokenId(token.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '14px' }}>{token.name}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ fontSize: '10px', color: '#888' }}>HP</label>
                      <input 
                        type="number" 
                        value={token.hp} 
                        onChange={(e) => updateTokenDataLocally(token.id, { hp: parseInt(e.target.value) || 0 })} 
                        onBlur={(e) => fetch(`http://${window.location.hostname}:3000/api/tokens/${token.id}/hp`, { method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ hp: parseInt(e.target.value) || 0 }) })}
                        style={{ width: '100%', padding: '4px', background: 'rgba(0,0,0,0.5)', border: '1px solid #555', color: 'white', borderRadius: '4px', boxSizing: 'border-box' }} 
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '10px', color: '#888' }}>Max HP</label>
                      <input 
                        type="number" 
                        value={token.maxHp} 
                        onChange={(e) => updateTokenDataLocally(token.id, { maxHp: parseInt(e.target.value) || 0 })} 
                        onBlur={(e) => fetch(`http://${window.location.hostname}:3000/api/tokens/${token.id}/maxHp`, { method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ maxHp: parseInt(e.target.value) || 0 }) })}
                        style={{ width: '100%', padding: '4px', background: 'rgba(0,0,0,0.5)', border: '1px solid #555', color: 'white', borderRadius: '4px', boxSizing: 'border-box' }} 
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '10px', color: '#888' }}>AC</label>
                      <input 
                        type="number" 
                        value={token.ac || 10} 
                        onChange={(e) => updateTokenDataLocally(token.id, { ac: parseInt(e.target.value) || 0 })} 
                        onBlur={(e) => fetch(`http://${window.location.hostname}:3000/api/tokens/${token.id}/ac`, { method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ ac: parseInt(e.target.value) || 0 }) })}
                        style={{ width: '100%', padding: '4px', background: 'rgba(0,0,0,0.5)', border: '1px solid #555', color: 'white', borderRadius: '4px', boxSizing: 'border-box' }} 
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'tools' && (
        <div className="menu-group" style={{ marginTop: '16px' }}>
          {isGM && (
            <div className="menu-item" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Box size={16} />
                <span style={{ fontSize: '14px' }}>Fog of War</span>
              </div>
              <input 
                type="checkbox" 
                checked={fogEnabled} 
                onChange={(e) => setFogEnabled(e.target.checked)} 
              />
            </div>
          )}

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
            <h3 style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '12px' }}>Dice Roller</h3>
            
            <div style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '12px', color: '#888', display: 'block', marginBottom: '4px' }}>Modifier (e.g. 5, -2)</label>
              <input 
                type="number" 
                value={diceModifier} 
                onChange={(e) => setDiceModifier(parseInt(e.target.value) || 0)} 
                style={{ width: '100%', padding: '8px', background: 'rgba(0,0,0,0.5)', border: '1px solid #555', color: 'white', borderRadius: '4px', boxSizing: 'border-box' }} 
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '16px' }}>
              {['d4', 'd6', 'd8', 'd10', 'd12', 'd20'].map(d => (
                <button key={d} onClick={() => rollDice(parseInt(d.substring(1)))} style={{ padding: '8px', background: 'rgba(59, 130, 246, 0.2)', color: '#3b82f6', border: '1px solid #3b82f6', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>{d}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'chat' && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {messages.length === 0 && <div style={{ color: '#888', textAlign: 'center', fontSize: '12px', marginTop: '20px' }}>No dice rolls yet. Head to the Tools tab to roll!</div>}
            {messages.map((msg) => (
              <div key={msg.id} style={{ background: 'rgba(255,255,255,0.05)', padding: '8px 12px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ fontWeight: 'bold', fontSize: '12px', color: '#4ade80' }}>{msg.senderName}</span>
                  <span style={{ fontSize: '10px', color: '#888' }}>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                </div>
                <div style={{ fontSize: '14px', lineHeight: '1.4' }}>
                  {/* Super simple bold markdown parser for the result */}
                  <span dangerouslySetInnerHTML={{ __html: msg.content.replace(/\*\*(.*?)\*\*/g, '<strong style="color: white; font-size: 16px;">$1</strong>') }} />
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
        </div>
      )}
    </div>
  );
}
