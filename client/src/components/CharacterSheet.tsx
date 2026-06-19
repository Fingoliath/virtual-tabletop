import { useState, useRef, useEffect } from 'react';
import type { CharacterData } from '../store/characterStore';
import { useCharacterStore } from '../store/characterStore';
import { useUserStore } from '../store/userStore';
import { useTokenStore } from '../store/tokenStore';

interface CharacterSheetProps {
  character: CharacterData;
  onClose: () => void;
}

// Fallback logic for old characters
const ensureModernData = (data: any) => {
  if (data.level !== undefined) return data; // Already modern
  return {
    level: 1, class: '', species: '', background: '', alignment: '', xp: 0,
    attributes: { 
      str: data.attributes?.strength || 10, dex: data.attributes?.dexterity || 10, 
      con: data.attributes?.constitution || 10, int: data.attributes?.intelligence || 10, 
      wis: data.attributes?.wisdom || 10, cha: data.attributes?.charisma || 10 
    },
    savingThrows: { str: false, dex: false, con: false, int: false, wis: false, cha: false },
    skills: {
      acrobatics: { prof: false, exp: false }, animalHandling: { prof: false, exp: false }, arcana: { prof: false, exp: false },
      athletics: { prof: false, exp: false }, deception: { prof: false, exp: false }, history: { prof: false, exp: false },
      insight: { prof: false, exp: false }, intimidation: { prof: false, exp: false }, investigation: { prof: false, exp: false },
      medicine: { prof: false, exp: false }, nature: { prof: false, exp: false }, perception: { prof: false, exp: false },
      performance: { prof: false, exp: false }, persuasion: { prof: false, exp: false }, religion: { prof: false, exp: false },
      sleightOfHand: { prof: false, exp: false }, stealth: { prof: false, exp: false }, survival: { prof: false, exp: false }
    },
    ac: data.ac || 10, speed: data.speed || 30, initiativeBonus: 0,
    hp: { value: data.hp?.value || 10, max: data.hp?.max || 10, temp: 0 },
    hitDice: { total: "1d10", spent: 0 },
    deathSaves: { successes: 0, failures: 0 },
    exhaustion: 0, inspiration: false,
    inventory: data.inventory || [],
    currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    attacks: [],
    spells: data.spells || [],
    spellcasting: { ability: 'int', saveDC: 10, attackBonus: 2, slots: { "1": { max: 0, spent: 0 }, "2": { max: 0, spent: 0 }, "3": { max: 0, spent: 0 }, "4": { max: 0, spent: 0 }, "5": { max: 0, spent: 0 }, "6": { max: 0, spent: 0 }, "7": { max: 0, spent: 0 }, "8": { max: 0, spent: 0 }, "9": { max: 0, spent: 0 } } },
    features: [],
    proficienciesAndLanguages: '', notes: ''
  };
};

export function CharacterSheet({ character, onClose }: CharacterSheetProps) {
  const { updateCharacter } = useCharacterStore();
  const { isGM, playerName } = useUserStore();
  const { tokens, updateTokenDataLocally } = useTokenStore();
  
  const isOwner = isGM || character.ownerName === playerName;
  const [data, setData] = useState(ensureModernData(character.data));
  const [activeTab, setActiveTab] = useState<'core' | 'combat' | 'magic' | 'inventory' | 'features'>('core');

  // Math Helpers
  const calcMod = (score: number) => Math.floor((score - 10) / 2);
  const profBonus = Math.ceil((data.level || 1) / 4) + 1;
  const calcSkill = (stat: string, isProf: boolean, isExp: boolean) => {
    let base = calcMod(data.attributes[stat as keyof typeof data.attributes] || 10);
    if (isProf) base += profBonus;
    if (isExp) base += profBonus;
    return base;
  };

  const handleUpdate = (fieldPath: string[], value: any) => {
    if (!isOwner) return;
    
    // Deep clone and update
    const newData = JSON.parse(JSON.stringify(data));
    let curr = newData;
    for (let i = 0; i < fieldPath.length - 1; i++) {
      curr = curr[fieldPath[i]];
    }
    curr[fieldPath[fieldPath.length - 1]] = value;
    
    setData(newData);
    updateCharacter(character.id, { data: newData });

    // Sync tokens if hp or ac changes
    if (fieldPath[0] === 'hp' || fieldPath[0] === 'ac') {
      const isHp = fieldPath[0] === 'hp';
      tokens.filter(t => t.characterId === character.id).forEach(t => {
        if (isHp) {
          updateTokenDataLocally(t.id, { hp: newData.hp.value, maxHp: newData.hp.max });
          fetch(`http://${window.location.hostname}:3000/api/tokens/${t.id}/hp`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hp: newData.hp.value }) });
          fetch(`http://${window.location.hostname}:3000/api/tokens/${t.id}/maxHp`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ maxHp: newData.hp.max }) });
        } else {
          updateTokenDataLocally(t.id, { ac: newData.ac });
          fetch(`http://${window.location.hostname}:3000/api/tokens/${t.id}/ac`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ac: newData.ac }) });
        }
      });
    }
  };

  const rollToChat = async (name: string, modifier: number) => {
    const rawResult = Math.floor(Math.random() * 20) + 1;
    const finalResult = rawResult + modifier;
    
    let formula = `d20`;
    if (modifier > 0) formula += ` + ${modifier}`;
    if (modifier < 0) formula += ` - ${Math.abs(modifier)}`;
    
    const content = `Rolled **${name}** (${formula}) and got **${finalResult}** (Raw: ${rawResult})`;
    
    try {
      await fetch(`http://${window.location.hostname}:3000/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderName: character.name, content, timestamp: new Date().toISOString() })
      });
    } catch(e) {
      console.error('Failed to send dice roll to chat', e);
    }
  };

  const rollDamageToChat = async (name: string, damageStr: string) => {
    // Simple dnd damage parser e.g., "1d8+3"
    let result = 0;
    let raw = "";
    
    const parts = damageStr.split('+');
    let formulaStr = damageStr;
    
    try {
      const dicePart = parts[0].trim();
      const [countStr, sidesStr] = dicePart.split('d');
      const count = parseInt(countStr) || 1;
      const sides = parseInt(sidesStr) || 8;
      
      const mod = parts.length > 1 ? parseInt(parts[1].trim()) || 0 : 0;
      
      let rolls = [];
      for(let i=0; i<count; i++) {
        const roll = Math.floor(Math.random() * sides) + 1;
        rolls.push(roll);
        result += roll;
      }
      result += mod;
      raw = `[${rolls.join(', ')}]` + (mod ? ` + ${mod}` : '');
    } catch(e) {
      result = 0;
      raw = "Error parsing dice";
    }

    const content = `Rolled **${name} Damage** (${formulaStr}) and dealt **${result}** (Raw: ${raw})`;
    
    try {
      await fetch(`http://${window.location.hostname}:3000/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderName: character.name, content, timestamp: new Date().toISOString() })
      });
    } catch(e) {}
  };


  // Window Drag & Resize Logic
  const [pos, setPos] = useState({ x: window.innerWidth / 2 - 350, y: 50 });
  const [size, setSize] = useState({ w: 700, h: 700 });
  const isDragging = useRef(false);
  const isResizing = useRef(false);
  const startDragPos = useRef({ x: 0, y: 0, posX: 0, posY: 0 });
  const startResizePos = useRef({ x: 0, y: 0, w: 0, h: 0 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging.current) {
        setPos({
          x: startDragPos.current.posX + (e.clientX - startDragPos.current.x),
          y: Math.max(0, startDragPos.current.posY + (e.clientY - startDragPos.current.y))
        });
      } else if (isResizing.current) {
        setSize({
          w: Math.max(400, startResizePos.current.w + (e.clientX - startResizePos.current.x)),
          h: Math.max(300, startResizePos.current.h + (e.clientY - startResizePos.current.y))
        });
      }
    };
    const handleMouseUp = () => {
      isDragging.current = false;
      isResizing.current = false;
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const inputStyle = { background: 'transparent', border: '1px solid #475569', color: 'white', padding: '4px', borderRadius: '4px' };
  const labelStyle = { fontSize: '10px', color: '#94a3b8', textTransform: 'uppercase' as const };
  const sectionStyle = { background: 'rgba(0,0,0,0.2)', padding: '12px', borderRadius: '8px', border: '1px solid #334155', marginBottom: '16px' };

  return (
    <div style={{
      position: 'absolute', top: `${pos.y}px`, left: `${pos.x}px`, width: `${size.w}px`, height: `${size.h}px`,
      background: '#0f172a', border: '1px solid #475569',
      borderRadius: '8px', zIndex: 100, display: 'flex', flexDirection: 'column',
      boxShadow: '0 20px 40px rgba(0,0,0,0.8)', overflow: 'hidden', color: '#e2e8f0',
      fontFamily: 'system-ui, sans-serif'
    }}>
      {/* Header */}
      <div 
        onMouseDown={(e) => {
          isDragging.current = true;
          startDragPos.current = { x: e.clientX, y: e.clientY, posX: pos.x, posY: pos.y };
        }}
        style={{ padding: '12px 16px', borderBottom: '1px solid #475569', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#1e293b', cursor: 'grab' }}
      >
        <div style={{ display: 'flex', gap: '16px', flex: 1, alignItems: 'center' }}>
          <input 
            type="text" 
            value={character.name} 
            onChange={e => updateCharacter(character.id, { name: e.target.value })}
            readOnly={!isOwner} 
            style={{ ...inputStyle, fontSize: '20px', fontWeight: 'bold', border: 'none', padding: 0, width: '200px' }} 
          />
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span style={labelStyle}>Level</span>
            <input type="number" value={data.level} onChange={e => handleUpdate(['level'], parseInt(e.target.value) || 1)} disabled={!isOwner} style={{ ...inputStyle, width: '40px', textAlign: 'center' }} />
          </div>
          <input type="text" placeholder="Class" value={data.class} onChange={e => handleUpdate(['class'], e.target.value)} disabled={!isOwner} style={{ ...inputStyle, width: '120px' }} />
          <input type="text" placeholder="Species" value={data.species} onChange={e => handleUpdate(['species'], e.target.value)} disabled={!isOwner} style={{ ...inputStyle, width: '120px' }} />
          
          {isGM && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginLeft: 'auto' }}>
              <span style={{...labelStyle, color: '#a78bfa'}}>Owner</span>
              <input 
                type="text" 
                placeholder="GM Only" 
                value={character.ownerName || ''} 
                onChange={e => updateCharacter(character.id, { ownerName: e.target.value || null })} 
                style={{ ...inputStyle, width: '100px', borderColor: '#8b5cf6' }} 
                title="Change Owner (Blank = GM Only)" 
              />
            </div>
          )}
        </div>
        <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '18px' }}>✕</button>
      </div>

      {/* Tabs Navigation */}
      <div style={{ display: 'flex', borderBottom: '1px solid #334155', background: '#1e293b' }}>
        {['core', 'combat', 'magic', 'inventory', 'features'].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab as any)}
            style={{
              padding: '12px 24px', background: 'transparent', border: 'none', cursor: 'pointer',
              color: activeTab === tab ? '#3b82f6' : '#94a3b8', textTransform: 'capitalize',
              borderBottom: activeTab === tab ? '2px solid #3b82f6' : '2px solid transparent'
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Main Content Area */}
      <div style={{ padding: '16px', overflowY: 'auto', flex: 1 }}>
        
        {activeTab === 'core' && (
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '16px' }}>
            {/* Left Column: Stats & Skills */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {/* Attributes & Saves */}
              <div style={sectionStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ fontWeight: 'bold' }}>Ability Scores & Saving Throws</span>
                  <span style={labelStyle}>Prof Bonus: +{profBonus}</span>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(attr => {
                    const score = data.attributes[attr as keyof typeof data.attributes] || 10;
                    const mod = calcMod(score);
                    const isSaveProf = data.savingThrows[attr as keyof typeof data.savingThrows];
                    const saveTotal = mod + (isSaveProf ? profBonus : 0);
                    return (
                      <div key={attr} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', background: '#0f172a', padding: '8px', borderRadius: '6px', border: '1px solid #334155' }}>
                        <span style={labelStyle}>{attr}</span>
                        <input type="number" value={score} onChange={e => handleUpdate(['attributes', attr], parseInt(e.target.value) || 0)} disabled={!isOwner} style={{ ...inputStyle, width: '100%', textAlign: 'center', fontSize: '18px', fontWeight: 'bold', margin: '4px 0', border: 'none' }} />
                        <span 
                          onClick={() => rollToChat(`${attr.toUpperCase()} Check`, mod)}
                          style={{ cursor: 'pointer', color: mod >= 0 ? '#4ade80' : '#f87171', fontSize: '12px' }}
                        >{mod >= 0 ? `+${mod}` : mod}</span>
                        
                        <div style={{ marginTop: '8px', borderTop: '1px solid #334155', paddingTop: '8px', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                          <input type="checkbox" checked={isSaveProf} onChange={e => handleUpdate(['savingThrows', attr], e.target.checked)} disabled={!isOwner} title="Saving Throw Proficiency" />
                          <span 
                            onClick={() => rollToChat(`${attr.toUpperCase()} Save`, saveTotal)}
                            style={{ cursor: 'pointer', fontSize: '12px', marginTop: '2px', fontWeight: 'bold' }}
                          >{saveTotal >= 0 ? `+${saveTotal}` : saveTotal}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Skills */}
              <div style={{ ...sectionStyle, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <span style={{ gridColumn: '1 / -1', fontWeight: 'bold', marginBottom: '8px' }}>Skills</span>
                {Object.entries(data.skills).map(([skill, skillData]: [string, any]) => {
                  // Map skill to stat
                  const skillStats: Record<string, string> = {
                    athletics: 'str', acrobatics: 'dex', sleightOfHand: 'dex', stealth: 'dex',
                    arcana: 'int', history: 'int', investigation: 'int', nature: 'int', religion: 'int',
                    animalHandling: 'wis', insight: 'wis', medicine: 'wis', perception: 'wis', survival: 'wis',
                    deception: 'cha', intimidation: 'cha', performance: 'cha', persuasion: 'cha'
                  };
                  const stat = skillStats[skill] || 'str';
                  const total = calcSkill(stat, skillData.prof, skillData.exp);
                  
                  return (
                    <div key={skill} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                      <input type="checkbox" checked={skillData.prof} onChange={e => handleUpdate(['skills', skill, 'prof'], e.target.checked)} disabled={!isOwner} />
                      <input type="checkbox" checked={skillData.exp} onChange={e => handleUpdate(['skills', skill, 'exp'], e.target.checked)} disabled={!isOwner || !skillData.prof} title="Expertise" />
                      <span 
                        onClick={() => rollToChat(skill.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase()), total)}
                        style={{ width: '24px', textAlign: 'right', fontWeight: 'bold', cursor: 'pointer', color: '#3b82f6' }}
                      >
                        {total >= 0 ? `+${total}` : total}
                      </span>
                      <span style={{ textTransform: 'capitalize' }}>{skill.replace(/([A-Z])/g, ' $1')} <span style={{ color: '#64748b', fontSize: '10px' }}>({stat})</span></span>
                    </div>
                  );
                })}
              </div>

            </div>

            {/* Right Column: Vitals */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              <div style={{ ...sectionStyle, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', textAlign: 'center' }}>
                <div>
                  <span style={labelStyle}>Armor Class</span>
                  <input type="number" value={data.ac} onChange={e => handleUpdate(['ac'], parseInt(e.target.value) || 0)} disabled={!isOwner} style={{ ...inputStyle, width: '100%', fontSize: '24px', textAlign: 'center' }} />
                </div>
                <div>
                  <span style={labelStyle}>Initiative</span>
                  <input type="number" value={data.initiativeBonus} onChange={e => handleUpdate(['initiativeBonus'], parseInt(e.target.value) || 0)} disabled={!isOwner} style={{ ...inputStyle, width: '100%', fontSize: '24px', textAlign: 'center' }} />
                  <span 
                    onClick={() => rollToChat('Initiative', data.initiativeBonus + calcMod(data.attributes.dex))}
                    style={{ cursor: 'pointer', color: '#3b82f6', fontSize: '12px' }}
                  >Roll (+{data.initiativeBonus + calcMod(data.attributes.dex)})</span>
                </div>
                <div>
                  <span style={labelStyle}>Speed (ft)</span>
                  <input type="number" value={data.speed} onChange={e => handleUpdate(['speed'], parseInt(e.target.value) || 0)} disabled={!isOwner} style={{ ...inputStyle, width: '100%', fontSize: '24px', textAlign: 'center' }} />
                </div>
                <div>
                  <span style={labelStyle}>Prof Bonus</span>
                  <div style={{ fontSize: '24px', padding: '4px', color: '#4ade80' }}>+{profBonus}</div>
                </div>
              </div>

              <div style={sectionStyle}>
                <span style={{ ...labelStyle, display: 'block', marginBottom: '8px' }}>Hit Points</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <input type="number" value={data.hp.value} onChange={e => handleUpdate(['hp', 'value'], parseInt(e.target.value) || 0)} disabled={!isOwner} style={{ ...inputStyle, width: '60px', fontSize: '20px', textAlign: 'center' }} />
                  <span>/</span>
                  <input type="number" value={data.hp.max} onChange={e => handleUpdate(['hp', 'max'], parseInt(e.target.value) || 0)} disabled={!isOwner} style={{ ...inputStyle, width: '60px', fontSize: '20px', textAlign: 'center' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={labelStyle}>Temp HP</span>
                  <input type="number" value={data.hp.temp} onChange={e => handleUpdate(['hp', 'temp'], parseInt(e.target.value) || 0)} disabled={!isOwner} style={{ ...inputStyle, width: '60px', textAlign: 'center' }} />
                </div>
              </div>

              <div style={sectionStyle}>
                <span style={{ ...labelStyle, display: 'block', marginBottom: '8px' }}>Passive Senses</span>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                  <span>Perception</span>
                  <span style={{ fontWeight: 'bold' }}>{10 + calcSkill('wis', data.skills.perception.prof, data.skills.perception.exp)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                  <span>Investigation</span>
                  <span style={{ fontWeight: 'bold' }}>{10 + calcSkill('int', data.skills.investigation.prof, data.skills.investigation.exp)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                  <span>Insight</span>
                  <span style={{ fontWeight: 'bold' }}>{10 + calcSkill('wis', data.skills.insight.prof, data.skills.insight.exp)}</span>
                </div>
              </div>

            </div>
          </div>
        )}

        {activeTab === 'combat' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={sectionStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                <span style={{ fontWeight: 'bold' }}>Attacks & Spellcasting</span>
                {isOwner && (
                  <button 
                    onClick={() => handleUpdate(['attacks'], [...data.attacks, { name: 'New Attack', bonus: 0, damage: '1d8', type: 'Slashing' }])}
                    style={{ background: '#3b82f6', border: 'none', color: 'white', borderRadius: '4px', padding: '4px 8px', cursor: 'pointer', fontSize: '12px' }}
                  >+ Add Attack</button>
                )}
              </div>
              <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ fontSize: '12px', color: '#94a3b8', borderBottom: '1px solid #334155' }}>
                    <th style={{ padding: '8px' }}>Name</th>
                    <th style={{ padding: '8px' }}>ATK Bonus</th>
                    <th style={{ padding: '8px' }}>Damage/Type</th>
                    <th style={{ padding: '8px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.attacks.map((atk: any, idx: number) => (
                    <tr key={idx} style={{ borderBottom: '1px solid #1e293b' }}>
                      <td style={{ padding: '8px' }}>
                        <input type="text" value={atk.name} onChange={e => { const newAtks = [...data.attacks]; newAtks[idx].name = e.target.value; handleUpdate(['attacks'], newAtks); }} disabled={!isOwner} style={{ ...inputStyle, width: '100%' }} />
                      </td>
                      <td style={{ padding: '8px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <input type="number" value={atk.bonus} onChange={e => { const newAtks = [...data.attacks]; newAtks[idx].bonus = parseInt(e.target.value)||0; handleUpdate(['attacks'], newAtks); }} disabled={!isOwner} style={{ ...inputStyle, width: '50px', textAlign: 'center' }} />
                          <button onClick={() => rollToChat(`${atk.name} Attack`, atk.bonus)} style={{ cursor: 'pointer', background: 'transparent', border: '1px solid #3b82f6', color: '#3b82f6', borderRadius: '4px', padding: '2px 6px' }}>Roll</button>
                        </div>
                      </td>
                      <td style={{ padding: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <input type="text" value={atk.damage} onChange={e => { const newAtks = [...data.attacks]; newAtks[idx].damage = e.target.value; handleUpdate(['attacks'], newAtks); }} disabled={!isOwner} style={{ ...inputStyle, width: '80px' }} />
                          <button onClick={() => rollDamageToChat(atk.name, atk.damage)} style={{ cursor: 'pointer', background: 'transparent', border: '1px solid #f87171', color: '#f87171', borderRadius: '4px', padding: '2px 6px' }}>Dmg</button>
                        </div>
                      </td>
                      <td style={{ padding: '8px', textAlign: 'center' }}>
                        {isOwner && (
                          <button 
                            onClick={() => { const newAtks = [...data.attacks]; newAtks.splice(idx, 1); handleUpdate(['attacks'], newAtks); }}
                            style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                          >✕</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'magic' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ ...sectionStyle, display: 'flex', gap: '16px', justifyContent: 'space-around' }}>
              <div style={{ textAlign: 'center' }}>
                <span style={labelStyle}>Spellcasting Ability</span>
                <select value={data.spellcasting.ability} onChange={e => handleUpdate(['spellcasting', 'ability'], e.target.value)} disabled={!isOwner} style={{ ...inputStyle, display: 'block', margin: '4px auto' }}>
                  <option value="int">Intelligence</option>
                  <option value="wis">Wisdom</option>
                  <option value="cha">Charisma</option>
                </select>
              </div>
              <div style={{ textAlign: 'center' }}>
                <span style={labelStyle}>Spell Save DC</span>
                <div style={{ fontSize: '24px', fontWeight: 'bold' }}>{8 + profBonus + calcMod(data.attributes[data.spellcasting.ability as keyof typeof data.attributes] || 10)}</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <span style={labelStyle}>Spell Attack Bonus</span>
                <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#3b82f6' }}>+{profBonus + calcMod(data.attributes[data.spellcasting.ability as keyof typeof data.attributes] || 10)}</div>
              </div>
            </div>

            <div style={sectionStyle}>
              <span style={{ fontWeight: 'bold', marginBottom: '8px', display: 'block' }}>Spell List</span>
              <textarea 
                value={typeof data.spells === 'string' ? data.spells : data.spells.join('\n')} 
                onChange={e => handleUpdate(['spells'], e.target.value.split('\n'))}
                disabled={!isOwner}
                placeholder="List your cantrips and spells here..."
                style={{ ...inputStyle, width: '100%', height: '300px', resize: 'vertical' }}
              />
            </div>
          </div>
        )}

        {activeTab === 'inventory' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ ...sectionStyle, display: 'flex', justifyContent: 'space-between' }}>
              {['cp', 'sp', 'ep', 'gp', 'pp'].map(coin => (
                <div key={coin} style={{ textAlign: 'center' }}>
                  <span style={{ ...labelStyle, fontWeight: 'bold', color: coin === 'gp' ? '#fbbf24' : '#94a3b8' }}>{coin}</span>
                  <input type="number" value={data.currency[coin]} onChange={e => handleUpdate(['currency', coin], parseInt(e.target.value)||0)} disabled={!isOwner} style={{ ...inputStyle, width: '60px', display: 'block', margin: '4px auto', textAlign: 'center' }} />
                </div>
              ))}
            </div>

            <div style={sectionStyle}>
              <span style={{ fontWeight: 'bold', marginBottom: '8px', display: 'block' }}>Equipment</span>
              <textarea 
                value={typeof data.inventory === 'string' ? data.inventory : data.inventory.join('\n')} 
                onChange={e => handleUpdate(['inventory'], e.target.value.split('\n'))}
                disabled={!isOwner}
                placeholder="List your items, weight, etc..."
                style={{ ...inputStyle, width: '100%', height: '300px', resize: 'vertical' }}
              />
            </div>
          </div>
        )}

        {activeTab === 'features' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={sectionStyle}>
              <span style={{ fontWeight: 'bold', marginBottom: '8px', display: 'block' }}>Proficiencies & Languages</span>
              <textarea 
                value={data.proficienciesAndLanguages} 
                onChange={e => handleUpdate(['proficienciesAndLanguages'], e.target.value)}
                disabled={!isOwner}
                style={{ ...inputStyle, width: '100%', height: '100px', resize: 'vertical' }}
              />
            </div>
            <div style={sectionStyle}>
              <span style={{ fontWeight: 'bold', marginBottom: '8px', display: 'block' }}>Features & Traits</span>
              <textarea 
                value={typeof data.features === 'string' ? data.features : data.features.join('\n')} 
                onChange={e => handleUpdate(['features'], e.target.value.split('\n'))}
                disabled={!isOwner}
                style={{ ...inputStyle, width: '100%', height: '200px', resize: 'vertical' }}
              />
            </div>
          </div>
        )}

      </div>
      
      {/* Resize Handle */}
      <div 
        onMouseDown={(e) => {
          e.stopPropagation();
          isResizing.current = true;
          startResizePos.current = { x: e.clientX, y: e.clientY, w: size.w, h: size.h };
        }}
        style={{
          position: 'absolute', bottom: 0, right: 0, width: '16px', height: '16px', cursor: 'se-resize',
          background: 'linear-gradient(135deg, transparent 50%, rgba(255,255,255,0.1) 50%)'
        }} 
      />
    </div>
  );
}
