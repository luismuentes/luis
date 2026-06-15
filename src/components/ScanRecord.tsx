/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { Camera, Upload, CheckCircle2, AlertCircle, RefreshCw, FileText, ExternalLink, Image as ImageIcon } from 'lucide-react';
import { uploadFileToDrive } from '../services/google';
import { queueScan } from '../services/offlineStorage';

interface ScanRecordProps {
  token: string;
}

interface ScannedAct {
  id: string;
  fileName: string;
  driveUrl: string;
  timestamp: string;
}

export default function ScanRecord({ token }: ScanRecordProps) {
  const [useCamera, setUseCamera] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [recinto, setRecinto] = useState('');
  const [mesa, setMesa] = useState('');
  
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [scanHistory, setScanHistory] = useState<ScannedAct[]>([]);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [shutterFlash, setShutterFlash] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load Scan History from LocalStorage
  useEffect(() => {
    const saved = localStorage.getItem('control_electoral_acts_scans');
    if (saved) {
      try {
        setScanHistory(JSON.parse(saved));
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  // Sync state to local storage
  const saveToHistory = (newAct: ScannedAct) => {
    const updated = [newAct, ...scanHistory];
    setScanHistory(updated);
    localStorage.setItem('control_electoral_acts_scans', JSON.stringify(updated));
  };

  // Start Camera Stream
  const startCamera = async (facing: 'environment' | 'user' = cameraFacing) => {
    setErrorMsg(null);
    setUploadSuccess(null);
    
    // Stop any existing stream before starting a new one
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { 
          facingMode: { ideal: facing }, 
          width: { ideal: 1280 }, 
          height: { ideal: 720 } 
        }
      });
      setStream(mediaStream);
      setUseCamera(true);
      setCameraFacing(facing);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err: any) {
      console.warn('Fallo con facingMode ideal, intentando con cámara por defecto:', err);
      try {
        // Fallback to any camera
        const mediaStream = await navigator.mediaDevices.getUserMedia({ video: true });
        setStream(mediaStream);
        setUseCamera(true);
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }
      } catch (fallbackErr: any) {
        console.error('All camera attempts failed:', fallbackErr);
        setErrorMsg('No se pudo acceder a la cámara. Verifique que otorgó los permisos e intente nuevamente.');
        setUseCamera(false);
      }
    }
  };

  // Stop Camera Stream
  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    setStream(null);
    setUseCamera(false);
  };

  // Capture Photo from Camera Live Feed
  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        // Trigger a nice physical-shutter flash visual effect
        setShutterFlash(true);
        setTimeout(() => setShutterFlash(false), 200);

        // Set canvas to match video actual resolution
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        
        // Draw the current frame
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        // Convert to blob
        canvas.toBlob(
          (blob) => {
            if (blob) {
              setImageBlob(blob);
              const url = URL.createObjectURL(blob);
              setPreviewUrl(url);
              
              // Pre-fill filename based on inputs if they exist
              const calculatedName = `Acta_${recinto.trim().replace(/\s+/g, '_') || 'Recinto'}_Mesa_${mesa.trim() || 'X'}_${Date.now()}.jpg`;
              setFileName(calculatedName);
              
              // Introduce a tiny delay so the user experiences the shutter visual feedback before camera interface closes
              setTimeout(() => {
                stopCamera();
              }, 120);
            }
          },
          'image/jpeg',
          0.85
        );
      }
    }
  };

  // Handle Drag / Drop File upload
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setImageBlob(file);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      
      const calculatedName = `Acta_${recinto.trim().replace(/\s+/g, '_') || 'Recinto'}_Mesa_${mesa.trim() || 'X'}_${Date.now()}_${file.name}`;
      setFileName(calculatedName);
      
      setErrorMsg(null);
      setUploadSuccess(null);
    }
  };

  // Trigger file selection input
  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  // Upload to Google Drive Folder
  const handleUploadToDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    const isOffline = !navigator.onLine || token === 'OFFLINE_MODE';

    if (!imageBlob || (!token && !isOffline)) {
      setErrorMsg('Seleccione un archivo o capture una foto del acta antes de subir.');
      return;
    }

    if (!recinto || !mesa) {
      setErrorMsg('Por favor complete los datos de Recinto Electoral y Número de Mesa.');
      return;
    }

    setIsUploading(true);
    setErrorMsg(null);
    setUploadSuccess(null);

    try {
      if (isOffline) {
        // Queue the scan in IndexedDB
        await queueScan(recinto.trim(), mesa.trim(), fileName, imageBlob);
        
        setUploadSuccess('OFFLINE_QUEUED');

        // Save a placeholder to local history showing it is offline pending
        const newAct: ScannedAct = {
          id: 'offline_' + Date.now().toString(),
          fileName: fileName,
          driveUrl: '#offline',
          timestamp: new Date().toLocaleString() + ' (Offline - Pendiente)'
        };
        saveToHistory(newAct);

        // Reset Form Fields
        setImageBlob(null);
        setPreviewUrl(null);
        setRecinto('');
        setMesa('');
      } else {
        // Online standard flow
        const driveUrl = await uploadFileToDrive(token, imageBlob, fileName, 'image/jpeg');
        
        if (driveUrl) {
          setUploadSuccess(driveUrl);
          
          // Save to History
          const newAct: ScannedAct = {
            id: Date.now().toString(),
            fileName: fileName,
            driveUrl: driveUrl,
            timestamp: new Date().toLocaleString()
          };
          saveToHistory(newAct);

          // Reset Form Fields
          setImageBlob(null);
          setPreviewUrl(null);
          setRecinto('');
          setMesa('');
        } else {
          setErrorMsg('Error al cargar al folder de Google Drive. Por favor intente nuevamente.');
        }
      }
    } catch (err: any) {
      console.error('Drive upload failed:', err);
      setErrorMsg(`Fallo de subida: ${err.message || 'Error desconocido'}`);
    } finally {
      setIsUploading(false);
    }
  };

  // Clean-up camera stream on unmount
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [stream]);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 md:p-8" id="scan-acts-view">
      <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Column: Capture and Upload Form */}
        <div className="lg:col-span-7 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <Camera className="w-5 h-5 text-indigo-600 animate-pulse" />
              Escanear y Subir Acta Electoral
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Escanee su acta electoral usando la cámara o cargue una foto en formato JPG directamente a la carpeta de Google Drive.
            </p>
          </div>

          <form onSubmit={handleUploadToDrive} className="space-y-4">
            {/* Input Data Required before scanner for naming consistency */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                  Recinto Electoral *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Colegio Nacional"
                  value={recinto}
                  onChange={(e) => setRecinto(e.target.value)}
                  className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                  Número de Mesa *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Mesa 12 Femenino"
                  value={mesa}
                  onChange={(e) => setMesa(e.target.value)}
                  className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition"
                />
              </div>
            </div>

            {/* Photo Viewfinder & Capture */}
            <div className="bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200 overflow-hidden relative min-h-[340px] flex flex-col justify-center items-center p-4">
              
              {/* Inject self-contained, high-fidelity scanner animations safely */}
              <style>{`
                @keyframes scannerLineHorizontal {
                  0% { top: 10%; }
                  50% { top: 90%; }
                  100% { top: 10%; }
                }
                .laser-scan-line {
                  animation: scannerLineHorizontal 3s infinite ease-in-out;
                }
              `}</style>

              {/* 1. Camera Selector Viewfinder */}
              {useCamera && (
                <div className="absolute inset-0 bg-black flex flex-col justify-between z-10 transition-all duration-300">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  
                  {/* Visual laser scan line overlay */}
                  <div className="absolute inset-x-0 h-1 bg-emerald-400 laser-scan-line shadow-[0_0_12px_rgba(52,211,153,1)] pointer-events-none z-5" />

                  {/* Physical Shutter Screen Flash Overlay */}
                  {shutterFlash && (
                    <div className="absolute inset-0 bg-white z-20 transition-opacity duration-100 opacity-100" />
                  )}

                  {/* Framing visual markers & guide box */}
                  <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-4 z-10">
                    
                    {/* Top Guide Status Control Panel (Toggles facing mode) */}
                    <div className="flex justify-between items-center w-full">
                      <div className="flex items-center gap-1.5 bg-slate-900/85 backdrop-blur-sm text-emerald-400 text-[10px] font-extrabold uppercase tracking-widest px-3 py-1.5 rounded-full border border-emerald-500/35">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                        CÁMARA ACTIVA
                      </div>
                      
                      <button
                        type="button"
                        onClick={() => {
                          const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
                          startCamera(nextFacing);
                        }}
                        className="pointer-events-auto bg-slate-900/85 hover:bg-slate-950 text-white text-[11px] font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5 border border-slate-700/60 transition shadow-md active:scale-95"
                        title="Cambiar Cámara Activa"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-indigo-400" />
                        Cambiar Cámara ({cameraFacing === 'environment' ? 'Trasera' : 'Frontal'})
                      </button>
                    </div>

                    {/* Scanning align corner box */}
                    <div className="relative w-full max-w-sm aspect-video sm:aspect-square mx-auto flex-1 my-6 flex items-center justify-center">
                      <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-emerald-500 rounded-tl-xl" />
                      <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-emerald-500 rounded-tr-xl" />
                      <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-emerald-500 rounded-bl-xl" />
                      <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-emerald-500 rounded-br-xl" />
                      
                      {/* Live feedback guide status */}
                      <div className="bg-slate-905/90 text-center max-w-xs px-4 py-2.5 rounded-2xl border border-slate-800 shadow-xl backdrop-blur-xs">
                        <p className="text-white font-extrabold text-xs">Apunte al Acta de Votación</p>
                        <p className="text-[10px] text-emerald-450 font-medium mt-0.5">Encuadre las esquinas y capture el documento</p>
                      </div>
                    </div>

                    {/* Viewfinder Capture Trigger & Cancel controls */}
                    <div className="flex justify-center gap-2.5 w-full pointer-events-auto">
                      <button
                        type="button"
                        onClick={capturePhoto}
                        className="bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold px-6 py-3 rounded-xl text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/30 grow max-w-xs justify-center transition select-none active:scale-95"
                      >
                        <Camera className="w-4.5 h-4.5 animate-pulse" /> Capturar Acta Electoral
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="bg-slate-900 text-slate-300 hover:bg-slate-800 font-bold px-4 py-3 rounded-xl text-xs transition"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Hidden Canvas helper for snapshot generation */}
              <canvas ref={canvasRef} className="hidden" />

              {/* 2. Uploaded Preview View */}
              {previewUrl ? (
                <div className="w-full h-full max-h-[340px] flex flex-col items-center">
                  <img
                    src={previewUrl}
                    alt="Vista Previa de Acta"
                    className="max-h-[260px] rounded-lg border border-slate-200 object-contain shadow-sm"
                  />
                  <div className="mt-3 flex gap-2 w-full justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setImageBlob(null);
                        setPreviewUrl(null);
                        setFileName('');
                      }}
                      className="text-xs font-semibold text-rose-500 hover:text-rose-600 flex items-center gap-1 px-3 py-1.5 bg-rose-50 rounded-lg"
                    >
                      Eliminar Imagen
                    </button>
                    <button
                      type="button"
                      onClick={startCamera}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 px-3 py-1.5 bg-indigo-50 rounded-lg"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Re-capturar
                    </button>
                  </div>
                </div>
              ) : (
                /* 3. Empty State Selector Buttons */
                <div className="text-center p-6 space-y-4">
                  <div className="w-12 h-12 bg-indigo-50 rounded-full flex items-center justify-center mx-auto text-indigo-600">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-700 text-sm">Escanee o seleccione su acta</h3>
                    <p className="text-xs text-slate-400 mt-1">Recomendado archivo JPG/JPEG</p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                    <button
                      type="button"
                      onClick={startCamera}
                      className="bg-indigo-600 hover:bg-indigo-750 text-white text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-sm transition"
                    >
                      <Camera className="w-4 h-4" /> Usar Cámara del Móvil
                    </button>
                    
                    <button
                      type="button"
                      onClick={triggerFileSelect}
                      className="bg-slate-150 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 transition"
                    >
                      <Upload className="w-4 h-4" /> Cargar desde Galería
                    </button>
                  </div>

                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="image/jpeg,image/png,image/jpg"
                    className="hidden"
                  />
                </div>
              )}
            </div>

            {/* Filename Field (Visible when image is loaded/captured) */}
            {previewUrl && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                  Nombre de Archivo a Guardar
                </label>
                <input
                  type="text"
                  required
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  className="w-full text-slate-700 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 outline-none"
                />
              </div>
            )}

            {/* Error Message Box */}
            {errorMsg && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-start gap-2.5 text-xs">
                <AlertCircle className="w-4.5 h-4.5 text-rose-500 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Success Message Box */}
            {uploadSuccess && uploadSuccess === 'OFFLINE_QUEUED' && (
              <div className="p-4 bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl flex flex-col gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-indigo-605 shrink-0" />
                  <span className="font-extrabold text-indigo-950">¡Guardado en Cola Offline!</span>
                </div>
                <p className="text-indigo-850 pl-7 leading-relaxed">
                  Su fotografía ha sido guardada de forma segura en la base de datos local de su dispositivo. Se cargará automáticamente en su carpeta de Google Drive la próxima vez que se detecte una conexión activa a internet. En la lista de la derecha puede comprobar el listado de documentos pendientes.
                </p>
              </div>
            )}

            {uploadSuccess && uploadSuccess !== 'OFFLINE_QUEUED' && (
              <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex flex-col gap-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  <span className="font-semibold">¡Acta guardada correctamente en Google Drive!</span>
                </div>
                <p className="text-slate-600 pl-7 text-[11px] font-mono leading-relaxed truncate">
                  {fileName}
                </p>
                <a
                  href={uploadSuccess}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-emerald-600 hover:text-emerald-700 font-bold pl-7 mt-0.5"
                >
                  Ver en Google Drive <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isUploading || !imageBlob || !recinto || !mesa}
              className={`w-full py-3.5 rounded-xl text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-2 ${
                isUploading
                  ? 'bg-indigo-400 cursor-not-allowed'
                  : imageBlob && recinto && mesa
                  ? 'bg-indigo-600 hover:bg-indigo-750'
                  : 'bg-slate-300 cursor-not-allowed'
              }`}
            >
              {isUploading ? (
                <>
                  <RefreshCw className="w-4.5 h-4.5 animate-spin" /> Subiendo a Google Drive...
                </>
              ) : (
                <>Guardar y Subir Acta a Drive</>
              )}
            </button>
          </form>
        </div>

        {/* Right Column: Upload History list */}
        <div className="lg:col-span-5 bg-slate-50 border border-slate-100 rounded-2xl p-6 flex flex-col h-full justify-between">
          <div>
            <h3 className="font-bold text-slate-800 text-sm uppercase tracking-wider mb-3">
              Actas Escaneadas en la Sesión
            </h3>
            
            {scanHistory.length === 0 ? (
              <div className="text-center py-10 px-4">
                <ImageIcon className="w-8 h-8 text-slate-350 mx-auto mb-2" />
                <p className="text-xs text-slate-450 leading-relaxed">
                  Aún no se han escaneado actas en esta sesión. Las actas que escanee se mostrarán aquí para verificación rápida.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5 max-h-[360px] overflow-y-auto pr-1">
                {scanHistory.map((act) => (
                  <div
                    key={act.id}
                    className="p-3 bg-white rounded-xl border border-slate-150 flex items-start gap-2.5 text-xs justify-between align-middle hover:shadow-xs transition"
                  >
                    <div className="space-y-1 select-none min-w-0 flex-1">
                      <p className="font-bold text-slate-700 truncate">{act.fileName}</p>
                      <p className="text-[10px] text-slate-450">{act.timestamp}</p>
                    </div>
                    {act.driveUrl !== '#offline' ? (
                      <a
                        href={act.driveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-indigo-650 hover:text-indigo-800 p-1 bg-indigo-50 rounded-lg flex-shrink-0"
                        title="Abrir en Drive"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    ) : (
                      <span className="text-[9px] bg-slate-100 text-slate-500 font-extrabold px-1.5 py-0.5 rounded border border-slate-200 shrink-0 select-none">
                        Pendiente
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 text-center">
            <span className="text-[10px] text-slate-400 select-none">
              Control de Calidad: Carpeta Drive ID activa
            </span>
          </div>
        </div>

      </div>
    </div>
  );
}
