/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Smartphone, Download, Share, Plus, HelpCircle, CheckCircle2, Monitor, QrCode, Copy, ExternalLink, Link, Check } from 'lucide-react';
import QRCode from 'qrcode';

export default function InstallGuide() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installUrl, setInstallUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
  const [qrColor, setQrColor] = useState('#0f172a'); // Default Classic Slate Black

  useEffect(() => {
    if (installUrl) {
      QRCode.toDataURL(installUrl, {
        width: 400,
        margin: 1.5,
        color: {
          dark: qrColor,
          light: '#ffffff'
        },
        errorCorrectionLevel: 'Q' // High-quality error correction
      })
        .then(url => {
          setQrCodeDataUrl(url);
        })
        .catch(err => {
          console.error('Error al generar el código QR:', err);
        });
    }
  }, [installUrl, qrColor]);

  useEffect(() => {
    // Detect URL safely in the client browser and guarantee public access url without 403 or 404
    if (typeof window !== 'undefined') {
      let currentOrigin = window.location.origin;
      
      // We ALWAYS default to the Shared App URL (ais-pre-...) because it is public
      // and lets any device or operator scan and open the app without login errors or 404 blocks.
      if (currentOrigin.includes('34yfe7meo3qh2dequra4oi') || currentOrigin.includes('320094877640') || currentOrigin.includes('localhost') || currentOrigin.includes('127.0.0.1')) {
        currentOrigin = 'https://ais-pre-34yfe7meo3qh2dequra4oi-320094877640.us-east5.run.app';
      } else {
        // Strip out proxy port prefixes and any port numbers safely for vanilla environments
        currentOrigin = currentOrigin.replace(/^(https?:\/\/)\d+-/, '$1');
        currentOrigin = currentOrigin.replace(/:\d+$/, '');
        // Always force pre-production domain if it's the build applet to ensure general public access
        if (currentOrigin.includes('ais-dev-')) {
          currentOrigin = currentOrigin.replace('ais-dev-', 'ais-pre-');
        }
      }
      
      setInstallUrl(currentOrigin);
    }

    // Check if app is already running in standalone (PWA) mode
    if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone) {
      setIsInstalled(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      // Prevent browser's default bar prompt so we can show our clean button
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      console.log('Control Electoral LM fue instalada con éxito.');
    };

    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    
    // Show native installation prompt dialog
    deferredPrompt.prompt();
    
    // Wait for the user to respond to the prompt
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`User installation decision: ${outcome}`);
    
    // Clear prompt state regardless of choice
    setDeferredPrompt(null);
  };

  const handleCopyLink = () => {
    if (!installUrl) return;
    navigator.clipboard.writeText(installUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 md:p-8" id="install-guide-section">
      <div className="max-w-3xl mx-auto">
        
        {/* Core Header */}
        <div className="text-center mb-10">
          <div className="inline-flex p-3 bg-indigo-50 text-indigo-600 rounded-2xl mb-4">
            <Smartphone className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-slate-800 tracking-tight">
            Apunte y Configuración del APP
          </h2>
          <p className="text-slate-500 mt-2 text-sm max-w-lg mx-auto">
            Escanee el código QR o use el enlace único para iniciar el apunte directo de datos electorales y realizar la instalación nativa de la aplicación.
          </p>
        </div>

        {/* PREMIUM SCANNER CARD & MULTIPLATFORM INSTALL OVERVIEW */}
        <div className="mb-10 bg-[#f8fafc] border border-slate-200/80 rounded-3xl p-6 md:p-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-stretch" id="premium-qr-panel">
          
          {/* Left: Beautiful Scan Station Visual Frame */}
          <div className="md:col-span-5 flex flex-col items-center justify-between text-center bg-white p-6 rounded-2xl border border-slate-100 shadow-xs relative group">
            <div className="absolute top-3 left-3 flex items-center gap-1.5 text-[9px] uppercase font-bold tracking-wider text-indigo-650 bg-indigo-50 px-2 py-0.5 rounded-full select-none">
              <QrCode className="w-3 h-3" />
              Código QR Autogenerado
            </div>
            
            <div className="w-48 h-48 bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-center shadow-xxs mt-6 relative overflow-hidden">
              {qrCodeDataUrl ? (
                <img
                  src={qrCodeDataUrl}
                  alt="QR Code de Operación"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain select-none shadow-xxs transition-transform duration-200 hover:scale-105"
                  title="Código QR listo para captura o escaneo"
                />
              ) : (
                <div className="animate-pulse bg-slate-100 w-full h-full rounded-md" />
              )}
            </div>

            {/* QR Customizer & Download Panel */}
            <div className="w-full mt-4 space-y-3">
              <div className="flex items-center justify-center gap-2">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Color:</span>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => setQrColor('#0f172a')}
                    className={`w-4 h-4 rounded-full bg-slate-900 border ${qrColor === '#0f172a' ? 'scale-125 ring-2 ring-indigo-500 ring-offset-1' : 'opacity-80'}`}
                    title="Negro Pizarra"
                  />
                  <button
                    onClick={() => setQrColor('#1e1b4b')}
                    className={`w-4 h-4 rounded-full bg-indigo-900 border ${qrColor === '#1e1b4b' ? 'scale-125 ring-2 ring-indigo-500 ring-offset-1' : 'opacity-80'}`}
                    title="Azul Índigo"
                  />
                  <button
                    onClick={() => setQrColor('#047857')}
                    className={`w-4 h-4 rounded-full bg-emerald-700 border ${qrColor === '#047857' ? 'scale-125 ring-2 ring-indigo-500 ring-offset-1' : 'opacity-80'}`}
                    title="Verde Esmeralda"
                  />
                  <button
                    onClick={() => setQrColor('#be123c')}
                    className={`w-4 h-4 rounded-full bg-rose-700 border ${qrColor === '#be123c' ? 'scale-125 ring-2 ring-indigo-500 ring-offset-1' : 'opacity-80'}`}
                    title="Rojo Carmesí"
                  />
                </div>
              </div>

              {qrCodeDataUrl && (
                <a
                  href={qrCodeDataUrl}
                  download="Control_Electoral_Codigo_QR.png"
                  className="inline-flex w-full items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-850 text-white rounded-xl px-3 py-2 text-[11px] font-bold transition shadow-xs cursor-pointer select-none"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar Imagen QR
                </a>
              )}
            </div>
          </div>

          {/* Right: Dynamic URL controllers & install trigger */}
          <div className="md:col-span-7 flex flex-col justify-between space-y-5 text-left">
            <div>
              <h3 className="font-extrabold text-slate-850 text-sm tracking-tight flex items-center gap-1.5">
                <Link className="w-4 h-4 text-indigo-650" />
                Configurar Enlace y QR de Instalación
              </h3>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                El enlace cargado determina a dónde se conectarán tanto el escáner QR como los accesos rápidos guardados en el celular. Puede configurar el enlace en tiempo real:
              </p>
              
              {/* Preset Link Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <button
                  type="button"
                  onClick={() => setInstallUrl('https://ais-pre-34yfe7meo3qh2dequra4oi-320094877640.us-east5.run.app')}
                  className={`p-3 rounded-xl border text-left transition relative cursor-pointer select-none ${
                    installUrl === 'https://ais-pre-34yfe7meo3qh2dequra4oi-320094877640.us-east5.run.app'
                      ? 'bg-indigo-50/70 border-indigo-300 text-indigo-950 font-semibold shadow-xs ring-2 ring-indigo-500/20'
                      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="text-[10px] uppercase font-extrabold text-indigo-650">Canal Público (Pre)</div>
                    <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 text-[8px] font-bold rounded-md">RECOMENDADO</span>
                  </div>
                  <div className="text-[9px] font-mono truncate text-slate-500 mt-1">ais-pre-34yfe7meo3qh2dequra4oi...</div>
                  <div className="text-[9px] text-emerald-600 font-semibold mt-1">✓ Funciona en cualquier celular</div>
                  {installUrl === 'https://ais-pre-34yfe7meo3qh2dequra4oi-320094877640.us-east5.run.app' && (
                    <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-indigo-600 animate-ping" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setInstallUrl('https://ais-dev-34yfe7meo3qh2dequra4oi-320094877640.us-east5.run.app')}
                  className={`p-3 rounded-xl border text-left transition relative cursor-pointer select-none ${
                    installUrl === 'https://ais-dev-34yfe7meo3qh2dequra4oi-320094877640.us-east5.run.app'
                      ? 'bg-amber-50/70 border-amber-350 text-amber-955 font-semibold shadow-xs ring-2 ring-amber-550/20'
                      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="text-[10px] uppercase font-extrabold text-amber-650">Canal de Pruebas (Dev)</div>
                    <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[8px] font-bold rounded-md">PRIVADO</span>
                  </div>
                  <div className="text-[9px] font-mono truncate text-slate-500 mt-1">ais-dev-34yfe7meo3qh2dequra4oi...</div>
                  <div className="text-[9px] text-rose-600 font-medium mt-1">⚠ Da error 404 en otros celulares</div>
                  {installUrl === 'https://ais-dev-34yfe7meo3qh2dequra4oi-320094877640.us-east5.run.app' && (
                    <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Enlace Personalizado u Oficial</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={installUrl}
                  onChange={(e) => setInstallUrl(e.target.value)}
                  placeholder="https://su-aplicacion.web.app"
                  className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-mono text-slate-700 focus:outline-hidden focus:border-indigo-650 shadow-xxs font-bold"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={`px-4.5 rounded-xl border flex items-center justify-center gap-1.5 transition text-xs font-extrabold cursor-pointer select-none ${
                    copied
                      ? 'bg-emerald-50 text-emerald-750 border-emerald-200'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                  title="Copiar enlace"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copiado' : 'Copiar'}
                </button>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href={installUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-indigo-650 hover:text-indigo-800 hover:underline transition"
                >
                  Ir al enlace directo
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* Quick helper note */}
            <div className="p-4 bg-slate-50 border border-slate-150 rounded-2xl">
              <p className="text-xs text-slate-650 leading-relaxed">
                🚀 <strong>Instrucción rápida:</strong> Configure su enlace preferido arriba (Canal Público recomendado para Operadores), escanee el código QR con su iPhone u Android para sincronizar, y luego instale la PWA para soporte offline autónomo.
              </p>
            </div>
          </div>

        </div>

        {/* Dynamic Native PWA Installer Banner */}
        {deferredPrompt && (
          <div className="mb-10 bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-indigo-600 text-white rounded-xl shadow-md shrink-0">
                <Download className="w-6 h-6 animate-bounce" />
              </div>
              <div className="text-left">
                <h4 className="font-extrabold text-indigo-950 text-sm">Instalador Directo Listo</h4>
                <p className="text-slate-600 text-xs mt-0.5">
                  Su dispositivo es totalmente compatible. Instale la aplicación con un solo clic como aplicación nativa.
                </p>
              </div>
            </div>
            <button
              onClick={handleInstallClick}
              className="w-full md:w-auto bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold py-3 px-6 rounded-xl text-xs transition shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4" />
              Instalar Aplicación Ahora
            </button>
          </div>
        )}

        {isInstalled && (
          <div className="mb-10 bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-center flex items-center justify-center gap-2 text-emerald-800 text-xs font-semibold">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            ¡Felicidades! Ya está ejecutando la aplicación desde el Lanzador Instalado del dispositivo en modo nativo.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-10">
          {/* iOS Section */}
          <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 relative overflow-hidden flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <span className="text-2xl">🍏</span>
                <h3 className="font-semibold text-slate-800 text-lg">Instrucciones para iPhone / iPad</h3>
              </div>
              <p className="text-sm text-slate-600 mb-6">
                En iOS, el navegador Safari le permite guardar cualquier sitio web como una aplicación en su pantalla de inicio en segundos:
              </p>

              <ol className="space-y-4 text-sm text-slate-600">
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 font-medium text-xs flex items-center justify-center">1</span>
                  <span>Abra esta aplicación en el navegador <strong>Safari</strong> de su iPhone.</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 font-medium text-xs flex items-center justify-center">2</span>
                  <span className="flex items-center gap-1.5 flex-wrap">
                    Presione el botón de <strong className="inline-flex items-center gap-1 bg-white px-1.5 py-0.5 rounded border border-slate-200 text-xs"><Share className="w-3.5 h-3.5 text-indigo-600" /> Compartir</strong> en la barra de menú inferior.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 font-medium text-xs flex items-center justify-center">3</span>
                  <span className="flex items-center gap-1.5 flex-wrap">
                    Deslice hacia abajo y seleccione la opción <strong className="inline-flex items-center gap-1 bg-white px-1.5 py-0.5 rounded border border-slate-200 text-xs"><Plus className="w-3.5 h-3.5 text-indigo-600" /> Agregar a Inicio</strong>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 font-medium text-xs flex items-center justify-center">4</span>
                  <span>Pulse <strong>Agregar</strong> en la esquina superior derecha para confirmar la instalación.</span>
                </li>
              </ol>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-200/60 bg-white/50 -mx-6 -mb-6 p-6 flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              <span className="text-xs text-slate-500 font-medium">Compatible con todas las versiones de iOS y Safari.</span>
            </div>
          </div>

          {/* Android Section */}
          <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 relative overflow-hidden flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <span className="text-2xl">🤖</span>
                <h3 className="font-semibold text-slate-800 text-lg">Instrucciones para Android</h3>
              </div>
              <p className="text-sm text-slate-600 mb-6">
                En Android, Google Chrome u otros navegadores le permiten instalar la aplicación de inmediato con estos pasos:
              </p>

              <ol className="space-y-4 text-sm text-slate-600">
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 font-medium text-xs flex items-center justify-center">1</span>
                  <span>Abra esta aplicación en el navegador <strong>Google Chrome</strong> de su dispositivo.</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 font-medium text-xs flex items-center justify-center">2</span>
                  <span>Presione el botón de menú de tres puntos <strong className="bg-white px-1.5 py-0.5 rounded border border-slate-200 text-xs">⋮</strong> en la parte superior derecha.</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 font-medium text-xs flex items-center justify-center">3</span>
                  <span className="flex items-center gap-1.5 flex-wrap">
                    Seleccione la opción <strong className="inline-flex items-center gap-1 bg-white px-1.5 py-0.5 rounded border border-slate-200 text-xs"><Download className="w-3.5 h-3.5 text-indigo-600" /> Instalar aplicación</strong> o <strong>Agregar a la pantalla principal</strong>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 font-medium text-xs flex items-center justify-center">4</span>
                  <span>Presione <strong>Instalar</strong> en el cuadro de diálogo para finalizar.</span>
                </li>
              </ol>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-200/60 bg-white/50 -mx-6 -mb-6 p-6 flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              <span className="text-xs text-slate-500 font-medium">Compatible con Chrome, Edge, Firefox y navegadores nativos.</span>
            </div>
          </div>
        </div>

        {/* Benefits banner */}
        <div className="mt-8 bg-indigo-900 text-white rounded-2xl p-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 transform translate-x-12 -translate-y-6 opacity-10">
            <Smartphone className="w-64 h-64" />
          </div>
          <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <h4 className="font-semibold text-lg">Beneficios de la instalación táctil</h4>
              <p className="text-indigo-200 text-sm mt-1 max-w-xl">
                La aplicación funcionará a pantalla completa, ocultará las barras de navegación del navegador, cargará mucho más rápido y proporcionará accesos rápidos inmediatos desde su escritorio móvil.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 bg-indigo-800 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider select-none border border-indigo-700">
              <Download className="w-4 h-4 text-indigo-400" /> PWA Listo
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
