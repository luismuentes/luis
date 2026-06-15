/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Vote, 
  UserCheck, 
  Camera, 
  Smartphone, 
  LogOut, 
  ShieldCheck, 
  MapPin, 
  Activity, 
  CheckCircle,
  TrendingUp,
  CircleDot,
  RefreshCw,
  FileText
} from 'lucide-react';
import { RegistrarData } from './types';
import { ensureSpreadsheetInitialized, googleSignIn, logout, auth, setAccessToken } from './services/google';
import { countPendingItems } from './services/offlineStorage';
import { syncAllData, SyncProgressReport } from './services/offlineSync';
import OperatorAuth from './components/OperatorAuth';
import RegisterMember from './components/RegisterMember';
import RegisterVote from './components/RegisterVote';
import ScanRecord from './components/ScanRecord';
import InstallGuide from './components/InstallGuide';
import ReportsAndComms from './components/ReportsAndComms';

type TabType = 'members' | 'votes' | 'scan' | 'install' | 'reports';

export default function App() {
  const [operator, setOperator] = useState<RegistrarData | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>('members');
  const [apiIsInitializing, setApiIsInitializing] = useState(false);

  // Statistics for Operator Session Dashboard
  const [sessionMembersCount, setSessionMembersCount] = useState(0);
  const [sessionVotesCount, setSessionVotesCount] = useState(0);
  const [sessionScansCount, setSessionScansCount] = useState(0);

  // Offline and Sychronization Status State Engine
  const [isOnline, setIsOnline] = useState(true);
  const [pendingTotals, setPendingTotals] = useState({ members: 0, votes: 0, scans: 0, total: 0 });
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncReport, setSyncReport] = useState<SyncProgressReport | null>(null);

  // Check storage on load
  useEffect(() => {
    const savedOp = localStorage.getItem('control_electoral_operator');
    if (savedOp) {
      try {
        const parsedOp = JSON.parse(savedOp);
        setOperator(parsedOp);

        // Auto-login directly without Google prompt if there is a saved operator identity
        const savedToken = localStorage.getItem('control_electoral_google_token') || 'OFFLINE_MODE';
        setGoogleToken(savedToken);
        setAccessToken(savedToken);

        if (savedToken !== 'OFFLINE_MODE') {
          setApiIsInitializing(true);
          ensureSpreadsheetInitialized(savedToken)
            .catch((err: any) => {
              const errMsg = err?.message || String(err);
              const isAuthError = errMsg.includes('401') || errMsg.includes('403');
              if (isAuthError) {
                console.warn('Auto spreadsheet initialization token expired:', errMsg);
                alert('Su sesión de vinculación con Google G-Suite ha expirado o no es válida. El sistema continuará operativo en MODO OFFLINE para registrar datos de manera local y segura. Podrá volver a vincular su cuenta Google en cualquier momento para sincronizar con un solo clic.');
              } else {
                console.error('Auto spreadsheet initialization failed:', err);
                alert(`Error al conectar con Google Sheets: ${errMsg}\nLa aplicación iniciará en MODO OFFLINE de respaldo.`);
              }
              // Switch securely to local offline mode to let the operator work
              setGoogleToken('OFFLINE_MODE');
              setAccessToken('OFFLINE_MODE');
              localStorage.setItem('control_electoral_google_token', 'OFFLINE_MODE');
            })
            .finally(() => setApiIsInitializing(false));
        }
      } catch (e) {
        console.error('Failed to parse operator:', e);
      }
    }
  }, []);

  // Update counters based on localStorage changes (from files)
  const refreshStats = () => {
    try {
      const scansStr = localStorage.getItem('control_electoral_acts_scans') || '[]';
      const scans = JSON.parse(scansStr);
      setSessionScansCount(scans.length);
    } catch (e) {
      console.error(e);
    }
  };

  const refreshPendingCounts = async () => {
    const counts = await countPendingItems();
    setPendingTotals(counts);
  };

  useEffect(() => {
    refreshStats();
    refreshPendingCounts();

    const handleOnlineStatus = () => setIsOnline(true);
    const handleOfflineStatus = () => setIsOnline(false);

    window.addEventListener('online', handleOnlineStatus);
    window.addEventListener('offline', handleOfflineStatus);

    // Active connection probe to ensure false negatives are bypassed
    const checkActualOnlineStatus = async () => {
      try {
        await fetch(`/?cb=${Date.now()}`, { method: 'HEAD', cache: 'no-store' });
        setIsOnline(true);
      } catch (err) {
        // If fetch fails but raw navigator.onLine is true, we keep it as true.
        // If navigator states offline, then we consider it offline.
        if (!navigator.onLine) {
          setIsOnline(false);
        }
      }
    };

    // Run active probe on mount
    checkActualOnlineStatus();

    // Refresh stats and probe connection periodically
    const timer = setInterval(() => {
      refreshStats();
      refreshPendingCounts();
      checkActualOnlineStatus();
    }, 4500);

    return () => {
      window.removeEventListener('online', handleOnlineStatus);
      window.removeEventListener('offline', handleOfflineStatus);
      clearInterval(timer);
    };
  }, []);

  // On operator and google account success
  const handleAuthSuccess = async (newOperator: RegistrarData, token: string) => {
    setOperator(newOperator);
    setGoogleToken(token);
    setAccessToken(token);

    // Save operator and token to localStorage for subsequent sessions
    localStorage.setItem('control_electoral_operator', JSON.stringify(newOperator));
    localStorage.setItem('control_electoral_google_token', token);

    if (token === 'OFFLINE_MODE') {
      // In offline bypass mode, skip standard spreadsheet worksheets initialization
      return;
    }

    // Initialize spreadsheet worksheets "Miembros JRV" and "Votos" asynchronously
    setApiIsInitializing(true);
    try {
      await ensureSpreadsheetInitialized(token);
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      if (errMsg.includes('401') || errMsg.includes('403')) {
        console.warn('Spreadsheet initialization warned (Token expired):', errMsg);
        // Prompt fallback to offline securely so they can work
        setGoogleToken('OFFLINE_MODE');
        setAccessToken('OFFLINE_MODE');
        localStorage.setItem('control_electoral_google_token', 'OFFLINE_MODE');
        alert('No se pudo establecer conexión completa con su cuenta de Google G-Suite. El sistema operará temporalmente en MODO OFFLINE de respaldo.');
      } else {
        console.error('Spreadsheet initialization failed:', err);
      }
    } finally {
      setApiIsInitializing(false);
    }
  };

  // Secure sign out
  const handleSignOut = async () => {
    const confirmSignOut = window.confirm('¿Está seguro de cerrar sesión y salir del sistema?');
    if (!confirmSignOut) return;

    await logout();
    setOperator(null);
    setGoogleToken(null);
    localStorage.removeItem('control_electoral_operator');
    localStorage.removeItem('control_electoral_google_token');
  };

  // Trigger manual synchronization function
  const handleManualSync = async () => {
    if (!googleToken || googleToken === 'OFFLINE_MODE') {
      alert('Debe vincular su cuenta de Google G-Suite para sincronizar los datos locales al servidor.');
      return;
    }

    if (pendingTotals.total === 0) {
      alert('No hay registros locales pendientes por subir.');
      return;
    }

    setIsSyncing(true);
    try {
      const results = await syncAllData(googleToken, (progress) => {
        setSyncReport(progress);
      });
      await refreshPendingCounts();
      setTimeout(() => {
        setIsSyncing(false);
        setSyncReport(null);
        alert(`Sincronización Completada:\n\n• Miembros JRV: ${results.membersSuccessful} de ${results.membersProcessed} sincronizados.\n• Votos Registrados: ${results.votesSuccessful} de ${results.votesProcessed} sincronizados.\n• Actas Escaneadas: ${results.scansSuccessful} de ${results.scansProcessed} cargados.`);
      }, 1000);
    } catch (err: any) {
      console.error(err);
      alert(`Error durante la sincronización: ${err.message || 'Error desconocido'}`);
      setIsSyncing(false);
      setSyncReport(null);
    }
  };

  // Automated background sync trigger on connectivity detection
  useEffect(() => {
    if (isOnline && pendingTotals.total > 0 && googleToken && googleToken !== 'OFFLINE_MODE' && !isSyncing) {
      console.log('[Background Sync Triggered] Network connection is active, running automatic queue flush...');
      const runAutoSync = async () => {
        try {
          setIsSyncing(true);
          await syncAllData(googleToken);
          await refreshPendingCounts();
        } catch (e) {
          console.error('[Background Sync Fail] Failed automatic push:', e);
        } finally {
          setIsSyncing(false);
          setSyncReport(null);
        }
      };
      runAutoSync();
    }
  }, [isOnline, pendingTotals.total, googleToken]);

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 font-sans selection:bg-indigo-100 selection:text-indigo-900">
      
      {/* 1. VISITOR / GUEST LANDING SCREEN */}
      {!operator || !googleToken ? (
        <div className="min-h-screen py-16 px-4 flex flex-col justify-center items-center">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="w-full max-w-lg"
          >
            <OperatorAuth onSuccess={handleAuthSuccess} />
          </motion.div>
        </div>
      ) : (
        /* 2. AUTHENTICATED OPERATOR AREA */
        <div className="flex flex-col min-h-screen">
          
          {/* Main Top Header */}
          <header className="bg-slate-900 text-white sticky top-0 z-40 shadow-md">
            <div className="max-w-7xl mx-auto px-4 md:px-8 py-4 flex flex-col sm:flex-row justify-between items-center gap-4">
              
              {/* App Brand */}
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-indigo-600 rounded-xl">
                  <Vote className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="font-extrabold text-base tracking-tight leading-none select-none">
                    Control Electoral LM
                  </h1>
                  <span className="text-[10px] text-indigo-300 font-bold tracking-wider uppercase">
                    Módulo de Operador Activo
                  </span>
                </div>
              </div>

              {/* Operator details and badge */}
              <div className="flex items-center gap-4 flex-wrap justify-center">
                
                {/* ID Card */}
                <div className="text-right sm:text-right flex items-center gap-3 bg-slate-800 px-4 py-2 rounded-xl border border-slate-700">
                  <div className="hidden xs:block text-left select-none">
                    <p className="text-xs font-bold text-slate-100">{operator.nombres}</p>
                    <div className="flex items-center gap-1 text-[10px] text-slate-400 font-medium">
                      <MapPin className="w-3 h-3 text-indigo-400" />
                      <span>{operator.parroquia}, {operator.canton}</span>
                    </div>
                  </div>
                  
                  {/* Real-time Connection State badges */}
                  {!isOnline ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-rose-950/80 text-rose-300 font-bold rounded-lg text-[10px] border border-rose-900/50 select-none">
                      <CircleDot className="w-2 h-2 text-rose-500 fill-rose-500 animate-pulse shrink-0" />
                      <span>Sin Conexión</span>
                    </div>
                  ) : googleToken === 'OFFLINE_MODE' ? (
                    <button
                      onClick={async () => {
                        setIsSyncing(true);
                        try {
                          const result = await googleSignIn();
                          if (result) {
                            setGoogleToken(result.accessToken);
                            setAccessToken(result.accessToken);
                            localStorage.setItem('control_electoral_google_token', result.accessToken);
                            setApiIsInitializing(true);
                            await ensureSpreadsheetInitialized(result.accessToken);
                            alert('¡Cuenta de Google vinculada con éxito!');
                          } else {
                            alert('No se pudo vincular la cuenta de Google.');
                          }
                        } catch (err: any) {
                          console.error(err);
                          alert(err.message || 'Error al conectar con Google.');
                        } finally {
                          setIsSyncing(false);
                          setApiIsInitializing(false);
                        }
                      }}
                      disabled={isSyncing}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-amber-950/80 hover:bg-amber-900/80 text-amber-300 font-bold rounded-lg text-[10px] border border-amber-900/50 transition cursor-pointer select-none"
                      title="Haga clic para vincular su cuenta de Google"
                    >
                      <CircleDot className="w-2 h-2 text-amber-500 fill-amber-500 shrink-0" />
                      <span>Vincular Google</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-950/80 text-emerald-300 font-bold rounded-lg text-[10px] border border-emerald-900/40 select-none">
                      <CircleDot className="w-2 h-2 text-emerald-450 animate-pulse fill-emerald-450 shrink-0" />
                      <span>Conectado G-Suite</span>
                    </div>
                  )}
                </div>

                {/* Sign out */}
                <button
                  onClick={handleSignOut}
                  className="p-2.5 text-slate-300 hover:text-white hover:bg-slate-850 rounded-xl transition cursor-pointer"
                  title="Cerrar Sesión"
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>

            </div>
          </header>

          {/* Main App Content Area */}
          <main className="flex-1 max-w-7xl mx-auto w-full px-4 md:px-8 py-8 space-y-8">
            
            {/* Operator Stat Row */}
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-4 select-none"
            >
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
                <div className={`p-3 rounded-xl ${
                  pendingTotals.total > 0 ? 'bg-amber-50 text-amber-600 animate-pulse' : 'bg-emerald-50 text-emerald-600'
                }`}>
                  <Activity className="w-5 h-5 animate-pulse" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-450 uppercase font-bold font-semibold">Estado Cola Local</p>
                  <h4 className="text-xs font-bold text-slate-850 mt-0.5">
                    {pendingTotals.total > 0 
                      ? `${pendingTotals.total} pendientes` 
                      : 'Descargado / Al día'}
                  </h4>
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
                <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-450 uppercase font-bold">Inscripciones Offline</p>
                  <h4 className="text-sm font-extrabold text-slate-800 mt-0.5 font-mono">
                    {pendingTotals.members} en cola
                  </h4>
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
                <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-450 uppercase font-bold font-semibold">Registros locales</p>
                  <h4 className="text-sm font-extrabold text-slate-800 mt-0.5 font-mono">
                    {pendingTotals.votes} votos + {pendingTotals.scans} actas
                  </h4>
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
                <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-450 uppercase font-bold">Zona Electoral</p>
                  <h4 className="text-xs font-extrabold text-slate-850 truncate max-w-[130px] mt-0.5" title={operator.parroquia}>
                    {operator.parroquia}
                  </h4>
                </div>
              </div>
            </motion.div>

            {/* Offline Sync Panel Display */}
            {pendingTotals.total > 0 && (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-slate-900 text-white rounded-3xl p-6 border border-slate-800 flex flex-col md:flex-row justify-between items-center gap-6 shadow-md"
              >
                <div className="flex items-start gap-4">
                  <div className="p-3 bg-amber-500/10 text-amber-500 rounded-2xl border border-amber-500/20 my-auto">
                    <RefreshCw className={`w-6 h-6 ${isSyncing ? 'animate-spin' : 'animate-pulse'}`} />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-sm tracking-tight text-amber-400">Hay registros respaldados localmente</h4>
                    <p className="text-slate-300 text-xs mt-1 leading-relaxed max-w-xl">
                      Existen <strong>{pendingTotals.members} miembros</strong>, <strong>{pendingTotals.votes} votos</strong> y <strong>{pendingTotals.scans} actas electorales</strong> guardadas con seguridad en IndexedDB.
                      {googleToken === 'OFFLINE_MODE' 
                        ? ' Para sincronizarlos, cierre sesión y vincule su cuenta G-Suite cuando tenga conexión activa.' 
                        : isOnline 
                          ? ' Su conexión está en línea. Sincronice para subir la cola.' 
                          : ' Dispositivo sin internet. La sincronización se ejecutará automáticamente en segundo plano cuando la señal se restaure.'}
                    </p>
                    {isSyncing && syncReport && (
                      <div className="mt-3.5 bg-slate-950 p-2 text-[10px] font-mono text-indigo-300 rounded border border-slate-850">
                        Procesando miembros: {syncReport.membersSuccessful}/{syncReport.membersProcessed} | Votos: {syncReport.votesSuccessful}/{syncReport.votesProcessed} | Actas: {syncReport.scansSuccessful}/{syncReport.scansProcessed}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex gap-3 w-full md:w-auto self-stretch md:self-center">
                  {googleToken === 'OFFLINE_MODE' ? (
                    <button
                      onClick={async () => {
                        setIsSyncing(true);
                        try {
                          const result = await googleSignIn();
                          if (result) {
                            setGoogleToken(result.accessToken);
                            setAccessToken(result.accessToken);
                            localStorage.setItem('control_electoral_google_token', result.accessToken);
                            setApiIsInitializing(true);
                            await ensureSpreadsheetInitialized(result.accessToken);
                            alert('¡Cuenta de Google vinculada con éxito!');
                          } else {
                            alert('No se pudo vincular la cuenta de Google.');
                          }
                        } catch (err: any) {
                          console.error(err);
                          alert(err.message || 'Error al conectar con Google.');
                        } finally {
                          setIsSyncing(false);
                          setApiIsInitializing(false);
                        }
                      }}
                      disabled={isSyncing}
                      className="flex-1 md:flex-initial bg-indigo-650 hover:bg-indigo-750 text-white font-bold text-xs px-5 py-3 rounded-2xl shadow transition whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      {isSyncing ? 'Conectando...' : 'Vincular G-Suite'}
                    </button>
                  ) : (
                    <button
                      onClick={handleManualSync}
                      disabled={isSyncing || !isOnline}
                      className={`flex-1 md:flex-initial flex items-center justify-center gap-2 font-extrabold text-xs px-5 py-3 rounded-2xl shadow transition whitespace-nowrap ${
                        isOnline && !isSyncing
                          ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 cursor-pointer animate-pulse' 
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                      {isSyncing ? 'Sincronizando...' : 'Sincronizar Ahora'}
                    </button>
                  )}
                </div>
              </motion.div>
            )}

            {/* Dashboard Navigation Grid Icons - EXACT REQUESTED SECTIONS OUTLINED AS ICON TILES */}
            <div className="bg-white rounded-3xl shadow-xxs border border-slate-150 p-6 space-y-4">
              <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider select-none">
                Módulos de Control Electoral
              </h3>
              
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                
                {/* Icon Item 1: Miembro JRV */}
                <button
                  onClick={() => setActiveTab('members')}
                  className={`p-5 rounded-2xl border text-left transition relative overflow-hidden group flex flex-col justify-between h-36 ${
                    activeTab === 'members'
                      ? 'border-indigo-650 bg-indigo-50/20 text-indigo-900 shadow-xs'
                      : 'border-slate-150 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl w-fit group-hover:scale-105 transition-transform">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs">Miembros de JRV</h4>
                    <p className="text-[10px] text-slate-400 mt-1 max-w-[180px] leading-snug">
                      Inscribir miembros y carga de bases masivas Excel
                    </p>
                  </div>
                  {activeTab === 'members' && (
                    <div className="absolute top-3 right-3 w-2 h-2 rounded-full bg-indigo-600" />
                  )}
                </button>

                {/* Icon Item 2: Registrar Voto */}
                <button
                  onClick={() => setActiveTab('votes')}
                  className={`p-5 rounded-2xl border text-left transition relative overflow-hidden group flex flex-col justify-between h-36 ${
                    activeTab === 'votes'
                      ? 'border-indigo-650 bg-indigo-50/20 text-indigo-900 shadow-xs'
                      : 'border-slate-150 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl w-fit group-hover:scale-105 transition-transform">
                    <Vote className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs">Registrar Voto</h4>
                    <p className="text-[10px] text-slate-400 mt-1 max-w-[180px] leading-snug">
                      Ingreso de conteo certificado a Google Sheets
                    </p>
                  </div>
                  {activeTab === 'votes' && (
                    <div className="absolute top-3 right-3 w-2 h-2 rounded-full bg-amber-500" />
                  )}
                </button>

                {/* Icon Item 3: Escanear Acta */}
                <button
                  onClick={() => setActiveTab('scan')}
                  className={`p-5 rounded-2xl border text-left transition relative overflow-hidden group flex flex-col justify-between h-36 ${
                    activeTab === 'scan'
                      ? 'border-indigo-650 bg-indigo-50/20 text-indigo-900 shadow-xs'
                      : 'border-slate-150 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl w-fit group-hover:scale-105 transition-transform">
                    <Camera className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs">Escanear Acta</h4>
                    <p className="text-[10px] text-slate-400 mt-1 max-w-[180px] leading-snug">
                      Cargar foto del acta oficial a Google Drive (JPEG)
                    </p>
                  </div>
                  {activeTab === 'scan' && (
                    <div className="absolute top-3 right-3 w-2 h-2 rounded-full bg-emerald-555" />
                  )}
                </button>

                {/* Icon Item 4: Informes e Gmail (Docs & Gmail) */}
                <button
                  onClick={() => setActiveTab('reports')}
                  className={`p-5 rounded-2xl border text-left transition relative overflow-hidden group flex flex-col justify-between h-36 ${
                    activeTab === 'reports'
                      ? 'border-indigo-650 bg-indigo-50/20 text-indigo-900 shadow-xs'
                      : 'border-slate-150 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl w-fit group-hover:scale-105 transition-transform">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs">Informes y Gmail</h4>
                    <p className="text-[10px] text-slate-400 mt-1 max-w-[180px] leading-snug">
                      Exportar actas a Google Docs y auditoría vía correo
                    </p>
                  </div>
                  {activeTab === 'reports' && (
                    <div className="absolute top-3 right-3 w-2 h-2 rounded-full bg-blue-600" />
                  )}
                </button>

                {/* Icon Item 5: Instalar en Móvil */}
                <button
                  onClick={() => setActiveTab('install')}
                  className={`p-5 rounded-2xl border text-left transition relative overflow-hidden group flex flex-col justify-between h-36 ${
                    activeTab === 'install'
                      ? 'border-indigo-650 bg-indigo-50/20 text-indigo-900 shadow-xs'
                      : 'border-slate-150 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl w-fit group-hover:scale-105 transition-transform">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs">Instalar en Móvil</h4>
                    <p className="text-[10px] text-slate-400 mt-1 max-w-[180px] leading-snug">
                      Instalar accesos directos en Android y iPhone
                    </p>
                  </div>
                  {activeTab === 'install' && (
                    <div className="absolute top-3 right-3 w-2 h-2 rounded-full bg-purple-600" />
                  )}
                </button>

              </div>
            </div>

            {/* Render selected Section/Tab content securely */}
            <div className="mt-8">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ duration: 0.25, ease: 'easeInOut' }}
                >
                  {activeTab === 'members' && <RegisterMember token={googleToken} />}
                  {activeTab === 'votes' && <RegisterVote token={googleToken} />}
                  {activeTab === 'scan' && <ScanRecord token={googleToken} />}
                  {activeTab === 'reports' && <ReportsAndComms token={googleToken} />}
                  {activeTab === 'install' && <InstallGuide />}
                </motion.div>
              </AnimatePresence>
            </div>

          </main>

          {/* Footer information */}
          <footer className="bg-slate-100 border-t border-slate-200 mt-16 text-slate-400 text-xs py-6 select-none font-medium">
            <div className="max-w-7xl mx-auto px-4 md:px-8 flex flex-col sm:flex-row justify-between items-center gap-4">
              <p>© 2026 Control Electoral LM • Todos los derechos reservados.</p>
              <div className="flex gap-4">
                <span>Google Drive Folder Active</span>
                <span>•</span>
                <span>Google Sheets DB Active</span>
              </div>
            </div>
          </footer>

        </div>
      )}

    </div>
  );
}
