import { Stage, Layer, Rect, Image as KonvaImage, Line, Group, Wedge, Transformer, Circle } from 'react-konva';
import { Html as BaseHtml } from 'react-konva-utils';
import { Socket } from 'socket.io-client';
import { useState, useEffect, useRef, useMemo } from 'react';
import { useMapStore } from '../store/mapStore';
import { useTokenStore } from '../store/tokenStore';
import { useCharacterStore } from '../store/characterStore';
import { useUserStore } from '../store/userStore';
import type { TokenData } from '../store/tokenStore';
import type { KonvaEventObject } from 'konva/lib/Node';

// Subcomponent for Token
const TokenNode = ({ token, gridSize, offsetX, offsetY, socket }: { token: TokenData, gridSize: number, offsetX: number, offsetY: number, socket: Socket | null }) => {
  const [imageObj, setImageObj] = useState<HTMLImageElement | null>(null);
  const imageRef = useRef<any>(null);
  const trRef = useRef<any>(null);
  const { updateTokenPosition, selectedTokenId, setSelectedTokenId, updateTokenDataLocally, updateTokenScale, updateTokenRotation } = useTokenStore();
  const { characters, updateCharacter } = useCharacterStore();
  
  const { isGM, playerName } = useUserStore();
  
  const isSelected = selectedTokenId === token.id;
  const linkedCharacter = useMemo(() => token.characterId ? characters.find(c => c.id === token.characterId) : null, [token.characterId, characters]);
  const isOwner = Boolean(isGM || (linkedCharacter && linkedCharacter.ownerName?.trim().toLowerCase() === playerName?.trim().toLowerCase()));

  useEffect(() => {
    if (isSelected && isOwner && trRef.current && imageRef.current) {
      trRef.current.nodes([imageRef.current]);
      trRef.current.getLayer().batchDraw();
    }
  }, [isSelected, isOwner]);

  useEffect(() => {
    const img = new window.Image();
    img.src = `http://${window.location.hostname}:3000/uploads/${token.filename}`;
    img.onload = () => setImageObj(img);
  }, [token.filename]);

  return (
    <>
      <Group
        x={token.x}
        y={token.y}
        draggable={isOwner}
        onDragEnd={(e) => {
          let snapX = e.target.x();
          let snapY = e.target.y();

          // Snap based on the grid size and offset (unless holding Shift)
          if (!e.evt.shiftKey) {
            snapX = Math.round((e.target.x() - offsetX) / gridSize) * gridSize + offsetX;
            snapY = Math.round((e.target.y() - offsetY) / gridSize) * gridSize + offsetY;
          }
          
          // Force Konva to visually snap the node immediately (fixes bug where dropping in the same cell doesn't snap back)
          e.target.x(snapX);
          e.target.y(snapY);

          updateTokenPosition(token.id, snapX, snapY);
          
          if (socket) {
            socket.emit('token:move', { tokenId: token.id, x: snapX, y: snapY });
          }
        }}
        onClick={(e) => {
        e.cancelBubble = true;
        setSelectedTokenId(token.id);
      }}
    >
      {isSelected && (
        <Rect
          x={0}
          y={0}
          width={gridSize * (token.scale || 1)}
          height={gridSize * (token.scale || 1)}
          stroke="yellow"
          strokeWidth={3}
        />
      )}

      {/* Circular Token Image */}
      <Circle
        ref={imageRef}
        x={(gridSize * (token.scale || 1)) / 2}
        y={(gridSize * (token.scale || 1)) / 2}
        radius={(gridSize * (token.scale || 1)) / 2}
        fillPatternImage={imageObj || undefined}
        fillPatternScaleX={imageObj ? (gridSize * (token.scale || 1)) / imageObj.width : 1}
        fillPatternScaleY={imageObj ? (gridSize * (token.scale || 1)) / imageObj.height : 1}
        fillPatternOffsetX={imageObj ? imageObj.width / 2 : 0}
        fillPatternOffsetY={imageObj ? imageObj.height / 2 : 0}
        rotation={token.rotation || 0}
        onTransformEnd={() => {
          if (imageRef.current) {
            updateTokenRotation(token.id, Math.round(imageRef.current.rotation()));
          }
        }}
        stroke="rgba(0,0,0,0.5)"
        strokeWidth={2}
      />

      {/* Health Bar (Always Visible) */}
      <Rect 
        x={0}
        y={gridSize * (token.scale || 1) - 8}
        width={gridSize * (token.scale || 1)}
        height={6}
        fill="red"
      />
      <Rect 
        x={0}
        y={gridSize * (token.scale || 1) - 8}
        width={(gridSize * (token.scale || 1)) * Math.max(0, Math.min(1, token.hp / token.maxHp))}
        height={6}
        fill="#4ade80"
      />

      {/* Health Input & Tools Overlay (Owner and Selected) */}
      {isSelected && isOwner && (
        <BaseHtml divProps={{ style: { position: 'absolute', top: `${gridSize * (token.scale || 1) + 12}px`, left: '0px', pointerEvents: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' } }}>
          <input 
            type="number" 
            value={token.hp}
            onChange={(e) => {
              const newHp = parseInt(e.target.value) || 0;
              updateTokenDataLocally(token.id, { hp: newHp });
            }}
            onBlur={(e) => {
              const newHp = parseInt(e.target.value) || 0;
              // Send network update when done typing
              fetch(`http://${window.location.hostname}:3000/api/tokens/${token.id}/hp`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hp: newHp })
              });
              // Sync to character sheet if linked
              if (token.characterId) {
                const char = characters.find(c => c.id === token.characterId);
                if (char) {
                  const newData = { ...char.data, hp: { ...char.data.hp, value: newHp } };
                  updateCharacter(char.id, { data: newData });
                }
              }
            }}
            style={{ width: '40px', padding: '2px', textAlign: 'center', background: 'rgba(0,0,0,0.7)', color: 'white', border: '1px solid #3b82f6', borderRadius: '4px' }}
          />
          <div style={{ display: 'flex', gap: '4px' }}>
            <button onClick={() => updateTokenScale(token.id, (token.scale || 1) + 1)} style={{ padding: '2px', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '2px', cursor: 'pointer', fontSize: '10px' }}>S+</button>
            <button onClick={() => updateTokenScale(token.id, Math.max(1, (token.scale || 1) - 1))} style={{ padding: '2px', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '2px', cursor: 'pointer', fontSize: '10px' }}>S-</button>
          </div>
        </BaseHtml>
      )}
    </Group>

    {/* Transformer MUST be outside the draggable Group so handles don't drag the group */}
    {isSelected && isOwner && (
      <Transformer
        ref={trRef}
        enabledAnchors={[]}
        rotateEnabled={true}
        borderEnabled={false}
      />
    )}
  </>
  );
};

interface MapCanvasProps {
  socket: Socket | null;
}

export function MapCanvas({ socket }: MapCanvasProps) {
  const [dimensions, setDimensions] = useState({ width: window.innerWidth - 300, height: window.innerHeight });
  const containerRef = useRef<HTMLDivElement>(null);
  const { isGM } = useUserStore();
  const { characters } = useCharacterStore();
  
  const { maps, activeMapId, fogEnabled, updateMapLocally } = useMapStore();
  const activeMap = maps.find(m => m.id === activeMapId);
  
  const { tokens, updateTokenPosition, selectedTokenId, deleteToken, setSelectedTokenId, addToken, removeTokenFromState, updateTokenDataLocally } = useTokenStore();

  // Socket.IO Event Listeners
  useEffect(() => {
    if (!socket) return;
    
    socket.on('map:update', (data: any) => updateMapLocally(data.id, data));
    
    const handleTokenMoved = (data: { tokenId: number, x: number, y: number }) => {
      updateTokenPosition(data.tokenId, data.x, data.y);
    };

    const handleTokenAdd = (token: TokenData) => {
      addToken(token);
    };

    const handleTokenRemove = (data: { id: number }) => {
      removeTokenFromState(data.id);
    };

    socket.on('token:moved', handleTokenMoved);
    socket.on('token:add', handleTokenAdd);
    socket.on('token:remove', handleTokenRemove);
    socket.on('token:update', (data: { id: number, [key: string]: any }) => updateTokenDataLocally(data.id, data));
    
    return () => {
      socket.off('token:moved', handleTokenMoved);
      socket.off('token:add', handleTokenAdd);
      socket.off('token:remove', handleTokenRemove);
      socket.off('token:update');
      socket.off('map:update');
    };
  }, [socket, updateTokenPosition, addToken, removeTokenFromState, updateTokenDataLocally, updateMapLocally]);
  
  // Keyboard Deletion
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedTokenId) {
        // Prevent deletion if typing in an input
        if (document.activeElement?.tagName === 'INPUT') return;
        deleteToken(selectedTokenId);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedTokenId, deleteToken]);

  const [imageObj, setImageObj] = useState<HTMLImageElement | null>(null);
  const [stageScale, setStageScale] = useState(1);
  const [stageX, setStageX] = useState(0);
  const [stageY, setStageY] = useState(0);

  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight
        });
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (activeMap) {
      const img = new window.Image();
      img.src = `http://${window.location.hostname}:3000/uploads/${activeMap.filename}`;
      img.onload = () => {
        setImageObj(img);
        if (containerRef.current) {
           setStageX((containerRef.current.offsetWidth - img.width) / 2);
           setStageY((containerRef.current.offsetHeight - img.height) / 2);
           setStageScale(1);
        }
      };
    } else {
      setImageObj(null);
    }
  }, [activeMap]);

  const handleWheel = (e: KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = e.target.getStage();
    if (!stage) return;
    
    const scaleBy = 1.1;
    const oldScale = stage.scaleX();
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const mousePointTo = {
      x: (pointer.x - stage.x()) / oldScale,
      y: (pointer.y - stage.y()) / oldScale,
    };

    const newScale = e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy;
    setStageScale(newScale);
    setStageX(pointer.x - mousePointTo.x * newScale);
    setStageY(pointer.y - mousePointTo.y * newScale);
  };

  const handleStageClick = (e: KonvaEventObject<PointerEvent>) => {
    // Only deselect if clicking on the background map or grid lines
    if (e.target === e.target.getStage() || e.target.name() === 'mapImage' || e.target.name() === 'gridLine') {
      setSelectedTokenId(null);
    }
  };

  const gridLines = useMemo(() => {
    if (!activeMap || !imageObj) return null;
    const size = activeMap.gridSize || 50;
    const offX = activeMap.offsetX || 0;
    const offY = activeMap.offsetY || 0;
    const lines = [];
    const w = imageObj.width;
    const h = imageObj.height;

    for (let i = 0; i <= w / size; i++) {
      const x = i * size + offX;
      if (x >= 0 && x <= w) {
        lines.push(<Line key={`v-${i}`} name="gridLine" points={[x, 0, x, h]} stroke="rgba(255, 255, 255, 0.3)" strokeWidth={1} />);
      }
    }
    for (let j = 0; j <= h / size; j++) {
      const y = j * size + offY;
      if (y >= 0 && y <= h) {
        lines.push(<Line key={`h-${j}`} name="gridLine" points={[0, y, w, y]} stroke="rgba(255, 255, 255, 0.3)" strokeWidth={1} />);
      }
    }
    return lines;
  }, [activeMap, imageObj]);

  return (
    <div className="map-container" ref={containerRef}>
      <Stage 
        width={dimensions.width} 
        height={dimensions.height} 
        onWheel={handleWheel}
        onPointerDown={handleStageClick}
        draggable
        scaleX={stageScale}
        scaleY={stageScale}
        x={stageX}
        y={stageY}
      >
        <Layer>
          {!imageObj && (
            <Rect x={-stageX / stageScale} y={-stageY / stageScale} width={dimensions.width / stageScale} height={dimensions.height / stageScale} fill="#0f172a" />
          )}
          
          {imageObj && <KonvaImage image={imageObj} name="mapImage" />}

          {gridLines}

          {/* Token Layer */}
          {tokens.filter(t => t.mapId === activeMapId).map(token => (
            <TokenNode 
              key={token.id} 
              token={token} 
              gridSize={activeMap?.gridSize || 50} 
              offsetX={activeMap?.offsetX || 0}
              offsetY={activeMap?.offsetY || 0}
              socket={socket}
            />
          ))}
        </Layer>
        
        {/* Fog of War Layer */}
        {fogEnabled && (
          <Layer listening={false}>
            <Group>
              <Rect 
                x={-dimensions.width} y={-dimensions.height} 
                width={dimensions.width * 3} 
                height={dimensions.height * 3} 
                fill="black" 
                opacity={isGM ? 0.6 : 1.0} 
              />
              {tokens.filter(t => t.mapId === activeMapId).map(t => {
                const linkedChar = characters.find(c => c.id === t.characterId);
                if (linkedChar && linkedChar.ownerName) {
                  return (
                    <Wedge 
                      key={`vision-${t.id}`}
                      x={t.x + ((activeMap?.gridSize || 50) * (t.scale || 1)) / 2} 
                      y={t.y + ((activeMap?.gridSize || 50) * (t.scale || 1)) / 2}
                      radius={(activeMap?.gridSize || 50) * 8}
                      angle={180}
                      rotation={(t.rotation || 0) - 90}
                      fill="black"
                      globalCompositeOperation="destination-out"
                    />
                  );
                }
                return null;
              })}
            </Group>
          </Layer>
        )}
      </Stage>
      
      {activeMap && (
        <div style={{ position: 'absolute', top: 16, right: 16, zIndex: 10, display: 'flex', gap: '8px' }}>
           <div className="glass-panel" style={{ padding: '8px 16px', fontSize: '12px' }}>
            {isGM ? '👑 Game Master View' : '👤 Player View'}
          </div>
          <div className="glass-panel" style={{ padding: '8px 16px', fontSize: '12px' }}>
            Scroll to Zoom • Click & Drag to Pan • Select + Del
          </div>
        </div>
      )}
    </div>
  );
}
