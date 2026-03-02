import React, { useState, useEffect, useRef } from 'react';
import { 
  Shield, Box, Layers, RotateCcw, Activity, CheckCircle2, 
  AlertTriangle, Hash, Cpu, History, Users, XCircle, Gavel, 
  TrendingUp, TrendingDown, Timer, Search, Map, Radar,
  Info, Settings, Server, Globe, Database
} from 'lucide-react';

/**
 * EVALUATION PARAMETERS (v8.8)
 * ----------------------------
 * SECTORS: 8 distinct geographical zones
 * VALIDATORS: 20 per sector (160 total)
 * SENSORS: 100 per sector (800 total)
 * RADIUS UNITS (RU): 23 tracked targets
 * WINDOW: 10 blocks for finality
 */
const BLOCKS_TO_FINALITY = 10;
const K_ATTEST = 3; // Required consensus threshold
const TXS_PER_BLOCK = 64; 
const NUM_RUS = 23;
const NUM_SECTORS = 8;
const VAL_PER_SECTOR = 20;
const SENS_PER_SECTOR = 100;
const BLOCK_TIME_LIMIT = 4000; 

export default function App() {
  // --- UI & Navigation ---
  const [activeTab, setActiveTab] = useState('network'); 
  const [isAutomated, setIsAutomated] = useState(false);
  const [selectedBlock, setSelectedBlock] = useState(null);

  // --- Blockchain Ledger State ---
  const [blocks, setBlocks] = useState([]);
  const [mempool, setMempool] = useState([]);
  const [currentHeight, setCurrentHeight] = useState(1000);
  const lastBlockTime = useRef(Date.now());
  
  // --- Protocol Audit State ---
  const [ruState, setRuState] = useState({}); 
  const [protocolOutcomes, setProtocolOutcomes] = useState([]); 
  const [failedAudits, setFailedAudits] = useState([]); 
  const [logicRejections, setLogicRejections] = useState(0);
  const [logs, setLogs] = useState([]);

  // --- Summary Metrics ---
  const [stats, setStats] = useState({
    totalSubmissions: 0,
    successfulVerifications: 0,
    suppressedEvidence: 0,
    totalBlocks: 0
  });

  const getUid = () => `${Math.random().toString(36).substring(2, 11)}-${Date.now()}`;

  const addLog = (msg, type = 'info') => {
    setLogs(prev => [{ id: getUid(), msg, type, height: currentHeight }, ...prev].slice(0, 6));
  };

  // --- MINING ENGINE ---
  const mineBlock = (transactions) => {
    if (transactions.length === 0) return;

    const newHeight = currentHeight + 1;
    const blockHash = "0x" + [...Array(40)].map(() => Math.floor(Math.random() * 16).toString(16)).join('');
    
    const newBlock = {
      height: newHeight,
      hash: blockHash,
      timestamp: new Date().toLocaleTimeString(),
      txs: [...transactions],
      containsDispute: transactions.some(tx => tx.type === 'CHALLENGE')
    };

    setBlocks(prev => [newBlock, ...prev].slice(0, 15));
    setCurrentHeight(newHeight);
    setMempool([]); 
    lastBlockTime.current = Date.now();
    setStats(s => ({ ...s, totalBlocks: s.totalBlocks + 1 }));
    
    addLog(`Block #${newHeight} sealed with ${transactions.length} batched signals`, 'success');

    // Process transactions sequentially (Smart Contract Logic Emulation)
    transactions.forEach(tx => {
      if (tx.type === 'SUBMISSION') {
        const existing = ruState[tx.ruId];
        // Implements Equation 15: Reject if area is not strictly smaller
        if (existing && parseFloat(tx.data.area) >= parseFloat(existing.area)) {
          setLogicRejections(c => c + 1);
          return;
        }

        setRuState(prev => ({
          ...prev,
          [tx.ruId]: {
            ...tx.data,
            submittedAt: newHeight,
            attestations: 0,
            challenged: false,
            status: 'PROVISIONAL',
            id: tx.ruId,
            winnerAddr: tx.sender,
            winnerSector: tx.sector
          }
        }));
      } else if (tx.type === 'ATTESTATION') {
        setRuState(prev => {
          const s = prev[tx.ruId];
          if (s) return { ...prev, [tx.ruId]: { ...s, attestations: s.attestations + 1 } };
          return prev;
        });
      } else if (tx.type === 'CHALLENGE') {
        setRuState(prev => {
          const s = prev[tx.ruId];
          if (s) {
            const updated = { ...s, challenged: true, status: 'DISPUTED' };
            setFailedAudits(f => [{...updated, failId: getUid(), at: newHeight}, ...f].slice(0, 5));
            return { ...prev, [tx.ruId]: updated };
          }
          return prev;
        });
      }
    });
  };

  // Mining Liveness Watcher
  useEffect(() => {
    const timer = setInterval(() => {
      if (mempool.length > 0 && Date.now() - lastBlockTime.current > BLOCK_TIME_LIMIT) {
        mineBlock(mempool);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [mempool, currentHeight, ruState]);

  const createTx = (type, ruId, data = {}) => {
    const sector = 1 + Math.floor(Math.random() * NUM_SECTORS);
    const valIndex = 1 + Math.floor(Math.random() * VAL_PER_SECTOR);
    
    const tx = {
      id: getUid(),
      type,
      ruId,
      data,
      sector: sector,
      sender: `VAL-S${sector}-${valIndex.toString().padStart(2, '0')}`,
    };

    setMempool(prev => {
      const updatedMempool = [...prev, tx];
      if (updatedMempool.length >= TXS_PER_BLOCK) {
        mineBlock(updatedMempool);
        return [];
      }
      return updatedMempool;
    });
  };

  // --- FINALIZATION ENGINE (Eq. 16) ---
  useEffect(() => {
    const settledInRound = [];
    Object.keys(ruState).forEach(id => {
      const state = ruState[id];
      const age = currentHeight - state.submittedAt;
      
      if (age >= BLOCKS_TO_FINALITY) {
        let decision = "";
        let finalStatus = "";

        if (state.challenged) {
            decision = "EVIDENCE_SUPPRESSED";
            finalStatus = "DISPUTE_FINALIZED";
            setStats(s => ({ ...s, suppressedEvidence: s.suppressedEvidence + 1 }));
        } else if (state.attestations < K_ATTEST) {
            decision = "LIVENESS_TIMEOUT";
            finalStatus = "STALLED";
        } else {
            decision = "PENALTY_ENFORCED";
            finalStatus = "VERIFIED";
            setStats(s => ({ ...s, successfulVerifications: s.successfulVerifications + 1 }));
        }

        settledInRound.push({ ...state, decision, finalStatus, finalizedAt: currentHeight, outcomeId: getUid() });
        setRuState(prev => {
          const { [id]: removed, ...rest } = prev;
          return rest;
        });
      }
    });

    if (settledInRound.length > 0) {
      setProtocolOutcomes(prev => [...settledInRound, ...prev].slice(0, 50));
    }
  }, [currentHeight]);

  // --- TRAFFIC ENGINE ---
  useEffect(() => {
    let interval;
    if (isAutomated) {
      interval = setInterval(() => {
        const types = ['SUBMISSION', 'ATTESTATION', 'ATTESTATION', 'ATTESTATION', 'CHALLENGE'];
        const weights = [0.15, 0.20, 0.20, 0.40, 0.05]; 
        
        let cumulative = 0;
        const rand = Math.random();
        let selectedType = 'ATTESTATION';
        for (let i = 0; i < weights.length; i++) {
            cumulative += weights[i];
            if (rand < cumulative) {
                selectedType = types[i];
                break;
            }
        }

        const randomRU = 101 + Math.floor(Math.random() * NUM_RUS); 
        
        if (selectedType === 'SUBMISSION') {
          setStats(s => ({...s, totalSubmissions: s.totalSubmissions + 1}));
          createTx('SUBMISSION', randomRU, { area: (10 + Math.random() * 20).toFixed(2) });
        } else if (selectedType === 'CHALLENGE') {
          const keys = Object.keys(ruState);
          if (keys.length > 0 && Math.random() > 0.7) createTx('CHALLENGE', keys[Math.floor(Math.random() * keys.length)]);
        } else {
          createTx('ATTESTATION', randomRU);
        }
      }, 120); 
    }
    return () => clearInterval(interval);
  }, [isAutomated, currentHeight, ruState]);

  const integrityRate = stats.totalSubmissions > 0 
    ? ((stats.successfulVerifications / (stats.successfulVerifications + stats.suppressedEvidence || 1)) * 100).toFixed(1)
    : "100.0";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 p-4 md:p-8 font-sans selection:bg-indigo-500/30">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* Navigation Header */}
        <header className="flex flex-col md:flex-row justify-between items-center bg-slate-900 border border-slate-800 p-8 rounded-[2.5rem] shadow-2xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-600/10 blur-[100px] pointer-events-none" />
          <div className="flex items-center gap-6 z-10">
            <div className="p-4 bg-indigo-600 rounded-3xl shadow-[0_0_30px_rgba(79,70,229,0.3)]">
              <Shield size={32} className="text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-black uppercase tracking-tight text-white leading-none mb-2">BSLR Audit Node</h1>
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => setActiveTab('network')}
                  className={`text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 px-4 py-1.5 rounded-full transition-all ${activeTab === 'network' ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
                >
                  <Globe size={12} /> Dashboard
                </button>
                <button 
                  onClick={() => setActiveTab('config')}
                  className={`text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 px-4 py-1.5 rounded-full transition-all ${activeTab === 'config' ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
                >
                  <Settings size={12} /> Parameters
                </button>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4 z-10">
            <button onClick={() => setIsAutomated(!isAutomated)} className={`px-10 py-3 rounded-2xl font-black text-xs uppercase tracking-widest transition-all border ${isAutomated ? 'bg-amber-500/10 border-amber-500/50 text-amber-500 shadow-[0_0_20px_rgba(245,158,11,0.2)]' : 'bg-indigo-600 border-indigo-500 text-white shadow-xl hover:scale-105 active:scale-95'}`}>
              {isAutomated ? 'STOP ENGINE' : 'START SIMULATION'}
            </button>
            <button onClick={() => window.location.reload()} className="p-3 bg-slate-800 rounded-2xl border border-slate-700 hover:text-white transition-colors"><RotateCcw size={20} /></button>
          </div>
        </header>

        {activeTab === 'network' ? (
          <main className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-in fade-in duration-500">
            
            {/* Sidebar Column */}
            <div className="lg:col-span-4 space-y-8">
              <section className="bg-slate-900 border border-slate-800 rounded-[2rem] p-8 shadow-xl">
                <div className="flex justify-between items-center mb-6 border-b border-slate-800 pb-4">
                  <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.25em] flex items-center gap-2">
                      <Activity size={16} className="text-indigo-400" /> Operational Health
                  </h3>
                  <div className="flex flex-col items-end">
                    <span className="text-indigo-400 font-black text-lg">{integrityRate}%</span>
                    <span className="text-[8px] font-bold text-slate-600 uppercase">Integrity Score</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 text-center">
                    <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800">
                        <p className="text-[9px] font-bold text-slate-500 uppercase mb-1">Mined Blocks</p>
                        <p className="text-xl font-black text-white">{stats.totalBlocks}</p>
                    </div>
                    <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800">
                        <p className="text-[9px] font-bold text-emerald-500 uppercase mb-1">Verified</p>
                        <p className="text-xl font-black text-emerald-500">{stats.successfulVerifications}</p>
                    </div>
                    <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800">
                        <p className="text-[9px] font-bold text-red-500 uppercase mb-1">Suppressed</p>
                        <p className="text-xl font-black text-red-500">{stats.suppressedEvidence}</p>
                    </div>
                    <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 text-indigo-400">
                        <p className="text-[9px] font-bold text-indigo-500/70 uppercase mb-1">Logic Rejects</p>
                        <p className="text-xl font-black">{logicRejections}</p>
                    </div>
                </div>
              </section>

              <section className="bg-slate-900 border border-slate-800 rounded-[2rem] p-8 shadow-xl">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.25em] flex items-center gap-2">
                    <Cpu size={16} className="text-indigo-400" /> L1 Mempool
                  </h3>
                  <span className="text-[10px] font-black text-indigo-400 bg-indigo-500/10 px-3 py-1 rounded-full border border-indigo-500/20">{mempool.length}/{TXS_PER_BLOCK}</span>
                </div>
                <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden mb-6">
                  <div className="bg-indigo-500 h-full transition-all duration-300" style={{ width: `${(mempool.length / TXS_PER_BLOCK) * 100}%` }} />
                </div>
                <div className="space-y-2">
                  {mempool.slice(-4).map((tx) => (
                    <div key={tx.id} className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex justify-between items-center">
                      <div>
                          <span className={`text-[8px] font-black uppercase block ${tx.type === 'CHALLENGE' ? 'text-red-400' : 'text-indigo-400'}`}>{tx.type}</span>
                          <span className="text-[10px] font-black text-white">RU-{tx.ruId}</span>
                      </div>
                      <div className="text-right">
                          <span className="text-[9px] font-mono text-slate-500 block uppercase">{tx.sender}</span>
                          <span className="text-[8px] font-bold text-slate-600 uppercase">Sector {tx.sector}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Main Ledger Content */}
            <div className="lg:col-span-8 space-y-8">
              <section className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-8 shadow-2xl relative overflow-hidden">
                <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] mb-8 flex items-center gap-2 border-b border-slate-800 pb-4">
                  <Layers size={16} className="text-indigo-400" /> Real-Time Distributed Ledger
                </h3>

                <div className="flex gap-4 overflow-x-auto pb-8 snap-x custom-scrollbar">
                  {blocks.map((block) => {
                    const isFinal = currentHeight - block.height >= BLOCKS_TO_FINALITY;
                    const isSelected = selectedBlock?.height === block.height;
                    return (
                      <button key={block.height} onClick={() => setSelectedBlock(block)} className={`flex-shrink-0 w-36 h-48 rounded-[2rem] border-2 transition-all flex flex-col items-center justify-between p-6 relative snap-center ${isFinal ? 'border-emerald-500/40 bg-emerald-500/5 hover:bg-emerald-500/10' : 'border-amber-500/40 bg-amber-500/5 hover:bg-amber-500/10'} ${isSelected ? 'scale-105 border-white ring-4 ring-white/10 bg-slate-800 z-20 shadow-2xl' : ''}`}>
                        <div className={`absolute top-0 left-0 right-0 h-1.5 rounded-full mx-6 mt-1 ${isFinal ? 'bg-emerald-500' : 'bg-amber-500'} ${block.containsDispute ? 'bg-red-500 animate-pulse' : ''}`} />
                        {block.containsDispute ? <AlertTriangle size={24} className="text-red-500" /> : <Box size={24} className={isFinal ? 'text-emerald-500' : 'text-amber-500'} />}
                        <div className="text-center">
                          <p className="text-[10px] font-black text-white mb-1">#{block.height}</p>
                          <p className="text-[8px] font-bold text-slate-500 uppercase tracking-widest">{block.txs.length} Signals</p>
                        </div>
                        <div className={`text-[8px] font-black px-2 py-0.5 rounded border uppercase tracking-tighter ${isFinal ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/10 text-amber-500 border-amber-500/30'}`}>
                          {isFinal ? 'SECURED' : 'PROV'}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selectedBlock && (
                  <div className="mt-4 p-8 bg-black rounded-[2.5rem] border border-slate-800 animate-in slide-in-from-top-4 duration-300">
                    <div className="flex justify-between items-start mb-6 border-b border-slate-800 pb-6">
                      <div>
                        <h4 className="text-xs font-black text-indigo-400 uppercase tracking-widest mb-2 flex items-center gap-2"><Search size={14}/> Batch Inspector: {selectedBlock.height}</h4>
                        <div className="text-[10px] font-mono text-slate-600 uppercase truncate max-w-[400px] tracking-tighter leading-none"><Hash size={10} className="inline mr-1"/> {selectedBlock.hash}</div>
                      </div>
                      <button onClick={() => setSelectedBlock(null)} className="text-slate-600 hover:text-white transition-colors">&times;</button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                      {selectedBlock.txs.map((tx) => (
                        <div key={tx.id} className={`p-5 rounded-3xl border transition-all ${tx.type === 'CHALLENGE' ? 'bg-red-500/5 border-red-500/30' : 'bg-slate-900/50 border-slate-800 hover:border-indigo-500/50'}`}>
                          <div className="flex justify-between text-[8px] mb-4 font-black uppercase tracking-widest border-b border-slate-800 pb-2">
                             <span className={tx.type === 'CHALLENGE' ? 'text-red-400' : 'text-indigo-400'}>{tx.type}</span>
                             <span className="text-slate-500 font-mono">VAL: {tx.sender}</span>
                          </div>
                          <div className="flex justify-between items-end">
                              <div>
                                  <p className="text-[9px] font-bold text-slate-600 uppercase mb-1">Target RU</p>
                                  <p className="text-xs font-black text-white uppercase tracking-wider">RU-#{tx.ruId}</p>
                              </div>
                              <div className="text-right">
                                  <p className="text-[9px] font-bold text-slate-600 uppercase mb-1">Sector</p>
                                  <p className="text-xs font-black text-indigo-400 uppercase leading-none">Sector {tx.sector}</p>
                              </div>
                          </div>
                          {tx.data.area && (
                              <div className="mt-4 pt-3 border-t border-slate-800/50 flex justify-between items-center">
                                  <span className="text-[9px] font-bold text-slate-600 uppercase">BSLR Area</span>
                                  <span className="text-[11px] font-black text-white italic">{tx.data.area} m²</span>
                              </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Archive Table */}
              <section className="bg-slate-900 border border-slate-800 rounded-[2.5rem] overflow-hidden shadow-xl">
                <div className="p-8 border-b border-slate-800 bg-slate-950/50 flex justify-between items-center">
                  <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.25em] flex items-center gap-2">
                      <Gavel size={18} className="text-indigo-400" /> Immutable Decision Archive
                  </h3>
                  <span className="text-[9px] font-bold text-slate-600 uppercase italic tracking-tighter leading-none">Finalized Results</span>
                </div>
                <div className="max-h-96 overflow-y-auto custom-scrollbar text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-950 border-b border-slate-800 text-[10px] text-slate-500 font-black uppercase tracking-[0.2em] sticky top-0 z-10">
                      <tr>
                        <th className="px-8 py-5">RU Entity</th>
                        <th className="px-8 py-5 text-center">Validator Node</th>
                        <th className="px-8 py-5 text-center">Verdict</th>
                        <th className="px-8 py-5 text-right">Block</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50">
                      {protocolOutcomes.map((h) => (
                        <tr key={h.outcomeId} className={`hover:bg-slate-800/50 transition-colors animate-in fade-in duration-700 ${h.finalStatus === 'DISPUTE_FINALIZED' ? 'bg-red-500/[0.02]' : ''}`}>
                          <td className="px-8 py-6 font-mono font-black text-indigo-400 uppercase tracking-widest leading-none">RU-#{h.id}</td>
                          <td className="px-8 py-6 text-center">
                             <div className="text-[10px] font-mono text-slate-400 uppercase tracking-tighter leading-none mb-1">{h.winnerAddr}</div>
                             <div className="text-[10px] font-black text-white leading-none">Sector {h.winnerSector} // {h.area} m²</div>
                          </td>
                          <td className="px-8 py-6 text-center">
                             <div className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest inline-block border ${
                               h.finalStatus === 'VERIFIED' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.1)]' :
                               h.finalStatus === 'DISPUTE_FINALIZED' ? 'bg-red-500/10 border-red-500/30 text-red-400' :
                               'bg-amber-500/10 border-amber-500/30 text-amber-500'
                             }`}>
                                {h.decision.replace(/_/g, ' ')}
                             </div>
                             <div className="mt-2 text-[9px] font-bold text-slate-600 uppercase flex items-center justify-center gap-1.5 leading-none">
                                <Users size={12}/> {h.attestations} Nodes
                             </div>
                          </td>
                          <td className="px-8 py-6 text-right font-mono text-slate-600 font-bold tracking-tighter uppercase leading-none">B#{h.finalizedAt}</td>
                        </tr>
                      ))}
                      {protocolOutcomes.length === 0 && (
                        <tr><td colSpan="4" className="px-8 py-20 text-center text-slate-700 font-black uppercase tracking-[0.4em] opacity-40 italic">Awaiting settlement cycle (10 Blocks)...</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </main>
        ) : (
          /* CONFIGURATION / METADATA TAB */
          <main className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-in slide-in-from-bottom-4 duration-500">
            <div className="lg:col-span-6 space-y-8">
              <section className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-8 shadow-2xl">
                <h3 className="text-sm font-black text-white uppercase tracking-widest mb-8 flex items-center gap-3">
                  <Server size={20} className="text-indigo-400" /> Evaluation Environment
                </h3>
                <div className="space-y-4">
                   {[
                     { label: "RU Population", value: `${NUM_RUS} Unique Units`, desc: "Radio Units monitored within the evaluation scope" },
                     { label: "Validator Scale", value: `${NUM_SECTORS * VAL_PER_SECTOR} Total`, desc: "Distributed validator nodes (20 per Sector)" },
                     { label: "Sensor Fabric", value: `${NUM_SECTORS * SENS_PER_SECTOR} Nodes`, desc: "Signal collection points (100 per Sector)" },
                     { label: "Sectors Partitioned", value: `${NUM_SECTORS} Quadrants`, desc: "Geographical regions partitioned for audit" },
                     { label: "Optimistic Window", value: `${BLOCKS_TO_FINALITY} Blocks`, desc: "Temporal threshold before audit finalization (Eq. 16)" },
                     { label: "Consensus Threshold", value: `${K_ATTEST} Attestations`, desc: "Minimum unique signatures required for enforcement" }
                   ].map((item, idx) => (
                     <div key={idx} className="flex justify-between items-center p-5 bg-slate-950 rounded-3xl border border-slate-800 group hover:border-indigo-500/50 transition-colors">
                        <div>
                            <p className="text-[11px] font-black text-indigo-400 uppercase mb-1">{item.label}</p>
                            <p className="text-[10px] text-slate-500 font-bold leading-none">{item.desc}</p>
                        </div>
                        <span className="text-lg font-black text-white font-mono">{item.value}</span>
                     </div>
                   ))}
                </div>
              </section>
            </div>

            <div className="lg:col-span-6 space-y-8">
              <section className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-8 shadow-2xl">
                <h3 className="text-sm font-black text-white uppercase tracking-widest mb-8 flex items-center gap-3">
                  <Info size={20} className="text-indigo-400" /> Protocol Fidelity Metadata
                </h3>
                
                <div className="space-y-8">
                    <div>
                        <p className="text-xs font-black text-emerald-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                           <CheckCircle2 size={14}/> Active Simulations (Procedural)
                        </p>
                        <ul className="space-y-3 text-[11px] font-bold text-slate-400 list-disc list-inside px-2 uppercase leading-relaxed">
                            <li>Minimum-Area Selection Engine (Implements Eq. 15)</li>
                            <li>Temporal Block Finality (Implements Eq. 16)</li>
                            <li>Distributed Consensus Counting ($K_{ATTEST}$ Logic)</li>
                            <li>Adversarial Challenge Injection (5% Stochastic Window)</li>
                            <li>Multi-Sector Identity Mapping and Metadata Tracking</li>
                        </ul>
                    </div>

                    <div className="pt-6 border-t border-slate-800">
                        <p className="text-xs font-black text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                           <XCircle size={14}/> Abstracted Mocks
                        </p>
                        <ul className="space-y-3 text-[11px] font-bold text-slate-600 list-disc list-inside px-2 uppercase leading-relaxed">
                            <li>Radio Propagation Physics (Randomized m² result)</li>
                            <li>P2P Network Latency (Fixed Internal mining loops)</li>
                            <li>Cryptographic Key Generation (Simulated via ID strings)</li>
                        </ul>
                    </div>
                </div>
              </section>
            </div>
          </main>
        )}

        <footer className="bg-slate-900 border border-slate-800 p-8 rounded-[2.5rem] flex flex-col md:flex-row justify-between items-center text-slate-600 shadow-xl gap-4">
           <div className="flex items-center gap-10">
              <div className="flex items-center gap-3">
                <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_15px_rgba(16,185,129,0.6)]" />
                <span className="text-[11px] font-black uppercase tracking-[0.25em] text-slate-400">Mainnet Status: Synchronized</span>
              </div>
              <div className="hidden md:flex gap-6 border-l border-slate-800 pl-6 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                 <div className="flex items-center gap-2"><Map size={14}/> 8 Sectors</div>
                 <div className="flex items-center gap-2"><Users size={14}/> 160 Validators</div>
                 <div className="flex items-center gap-2"><Radar size={14}/> 800 Sensors</div>
              </div>
           </div>
           <p className="text-[10px] font-bold uppercase tracking-[0.3em] italic opacity-40">BSLR EVALUATION FRAMEWORK // v8.8</p>
        </footer>
      </div>
    </div>
  );
}