/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import React, { useState, useRef, useEffect } from 'react';
import { UserPlus, Upload, Shield, Eye, FileSpreadsheet, RefreshCw, AlertCircle, CheckCircle2, User, ChevronRight, Camera } from 'lucide-react';
import * as XLSX from 'xlsx';
import { JRVMember, JRVRole } from '../types';
import { appendJRVMember, appendJRVMemberBulk, uploadFileToDrive } from '../services/google';
import { queueMember } from '../services/offlineStorage';

interface RegisterMemberProps {
  token: string;
}

export default function RegisterMember({ token }: RegisterMemberProps) {
  // Manual Registration state
  const [cedula, setCedula] = useState('');
  const [nombres, setNombres] = useState('');
  const [telefono, setTelefono] = useState('');
  const [parroquia, setParroquia] = useState('');
  const [canton, setCanton] = useState('');
  const [recinto, setRecinto] = useState('');
  const [mesa, setMesa] = useState('');
  const [cargo, setCargo] = useState<JRVRole>('Miembro JRV');

  // Photo state
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoMimeType, setPhotoMimeType] = useState('image/jpeg');
  const [photoIsUploading, setPhotoIsUploading] = useState(false);

  // General state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Excel Bulk state
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [excelPreview, setExcelPreview] = useState<any[]>([]);
  const [isProcessingExcel, setIsProcessingExcel] = useState(false);
  const [excelSuccess, setExcelSuccess] = useState<string | null>(null);
  const [excelError, setExcelError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);

  const rolesArray: JRVRole[] = [
    'Miembro JRV',
    'Factor 5',
    'Factor 10',
    'Director Parroquial',
    'Director Cantonal',
    'Director Provincial',
    'Recolector de Actas',
    'Alimentos',
  ];

  // Trigger manual avatar file picker
  const triggerPhotoSelect = () => {
    fileInputRef.current?.click();
  };

  // Handle avatar Photo change
  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setPhotoBlob(file);
      setPhotoMimeType(file.type || 'image/jpeg');
      setPhotoPreview(URL.createObjectURL(file));
      setErrorMsg(null);
    }
  };

  // Manual Form Submit
  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isOffline = !navigator.onLine || token === 'OFFLINE_MODE';

    if (!token && !isOffline) {
      setErrorMsg('Por favor inicie sesión para conectar con Google o entre en Modo Offline.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    let finalPhotoUrl = '';

    try {
      // Prepare member model
      const member: JRVMember = {
        cedula: cedula.trim(),
        nombres: nombres.trim(),
        telefono: telefono.trim(),
        parroquia: parroquia.trim(),
        canton: canton.trim(),
        recintoElectoral: recinto.trim(),
        mesaElectoral: mesa.trim(),
        cargo,
        fotoUrl: '',
        fechaRegistro: new Date().toLocaleString(),
      };

      if (isOffline) {
        // Cache and save inside IndexedDB offline queue
        await queueMember(member, photoBlob, photoMimeType);
        
        setSuccessMsg(`Modo Offline: El miembro "${member.nombres}" fue registrado LOCALMENTE en este dispositivo. Los datos se sincronizarán tan pronto como recuperes tu conexión.`);
        
        // Reset manual registration state
        setCedula('');
        setNombres('');
        setTelefono('');
        setParroquia('');
        setCanton('');
        setRecinto('');
        setMesa('');
        setCargo('Miembro JRV');
        setPhotoBlob(null);
        setPhotoPreview(null);
      } else {
        // Online standard connection flow
        // 1. If photo is uploaded, send it to Google Drive first
        if (photoBlob) {
          setPhotoIsUploading(true);
          const fileName = `Foto_${cedula.trim() || 'MIEMBRO'}_${Date.now()}.jpg`;
          const uploadedUrl = await uploadFileToDrive(token, photoBlob, fileName, photoMimeType);
          if (uploadedUrl) {
            finalPhotoUrl = uploadedUrl;
            member.fotoUrl = finalPhotoUrl;
          }
          setPhotoIsUploading(false);
        }

        // 3. Append to Sheets
        const ok = await appendJRVMember(token, member);

        if (ok) {
          setSuccessMsg(`Miembro "${member.nombres}" registrado correctamente en Google Sheets.`);
          
          // Reset manual registration state
          setCedula('');
          setNombres('');
          setTelefono('');
          setParroquia('');
          setCanton('');
          setRecinto('');
          setMesa('');
          setCargo('Miembro JRV');
          setPhotoBlob(null);
          setPhotoPreview(null);
        } else {
          setErrorMsg('Error al escribir el registro en Google Sheets. Verifique la conexión.');
        }
      }
    } catch (error: any) {
      console.error(error);
      setErrorMsg(`No se pudo registrar el miembro: ${error.message || 'Error desconocido'}`);
    } finally {
      setIsSubmitting(false);
      setPhotoIsUploading(false);
    }
  };

  // Trigger Excel file input
  const triggerExcelSelect = () => {
    excelInputRef.current?.click();
  };

  // Handle Excel change and Parse
  const handleExcelChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setExcelFile(file);
      setExcelSuccess(null);
      setExcelError(null);

      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const bstr = evt.target?.result;
          const workbook = XLSX.read(bstr, { type: 'binary' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const json: any[] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

          if (json.length <= 1) {
            setExcelError('El archivo Excel cargado está vacío o no tiene la fila de cabecera.');
            setExcelPreview([]);
            return;
          }

          // Parse rows
          const rowsPreview = json.slice(1, 6).map((row, idx) => ({
            id: idx,
            cedula: row[0] || 'N/A',
            nombres: row[1] || 'N/A',
            telefono: row[2] || 'N/A',
            parroquia: row[3] || 'N/A',
            canton: row[4] || 'N/A',
            recinto: row[5] || 'N/A',
            mesa: row[6] || 'N/A',
            cargo: row[7] || 'Miembro JRV',
          }));

          setExcelPreview(rowsPreview);
        } catch (err) {
          console.error(err);
          setExcelError('Error al leer el archivo Excel. Asegúrese de que sea un archivo .xlsx o .xls válido.');
        }
      };
      reader.readAsBinaryString(file);
    }
  };

  // Submit Excel records in Bulk
  const handleExcelSubmit = async () => {
    if (!excelFile || !token) {
      setExcelError('Por favor seleccione un archivo de Excel primero.');
      return;
    }

    setIsProcessingExcel(true);
    setExcelError(null);
    setExcelSuccess(null);

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const workbook = XLSX.read(bstr, { type: 'binary' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rows: any[] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

        if (rows.length <= 1) {
          throw new Error('El archivo no tiene filas de datos.');
        }

        const membersList: JRVMember[] = [];

        // Loop skipped headers (row 0)
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r[0] && !r[1]) continue; // Skip empty rows

          // Match cargo to roles array safely
          let tempCargo: JRVRole = 'Miembro JRV';
          const excelCargo = String(r[7] || '').trim();
          if (rolesArray.some(role => role.toLowerCase() === excelCargo.toLowerCase())) {
            tempCargo = rolesArray.find(role => role.toLowerCase() === excelCargo.toLowerCase()) as JRVRole;
          }

          membersList.push({
            cedula: String(r[0] || '').trim(),
            nombres: String(r[1] || '').trim(),
            telefono: String(r[2] || '').trim(),
            parroquia: String(r[3] || '').trim(),
            canton: String(r[4] || '').trim(),
            recintoElectoral: String(r[5] || '').trim(),
            mesaElectoral: String(r[6] || '').trim(),
            cargo: tempCargo,
            fotoUrl: '', // Bulk registers don't have default profile urls
            fechaRegistro: new Date().toLocaleString(),
          });
        }

        if (membersList.length === 0) {
          setExcelError('No se encontraron registros de miembros válidos en el archivo.');
          setIsProcessingExcel(false);
          return;
        }

        const result = await appendJRVMemberBulk(token, membersList);

        if (result.success) {
          setExcelSuccess(`¡Sincronización masiva correcta! Se registraron ${result.count} miembros de JRV.`);
          setExcelFile(null);
          setExcelPreview([]);
        } else {
          setExcelError('La subida de datos masiva a Google Sheets falló.');
        }

      } catch (err: any) {
        console.error(err);
        setExcelError(`Error al procesar la carga masiva: ${err.message || 'Error desconocido'}`);
      } finally {
        setIsProcessingExcel(false);
      }
    };
    reader.readAsBinaryString(excelFile);
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-3 md:p-8 space-y-10" id="register-members-view">
      
      {/* 1. MANUAL REGISTRATION FORM */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Form (Manual Entry) */}
        <div className="lg:col-span-8 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-indigo-650" />
              Registrar Miembro JRV
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Registre un nuevo miembro de la Junta Receptora del Voto para el control electoral de forma directa.
            </p>
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Cedula */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5" htmlFor="cedula-input">
                  Cédula / ID *
                </label>
                <input
                  id="cedula-input"
                  type="text"
                  required
                  placeholder="Ej. 1718223344"
                  value={cedula}
                  onChange={(e) => setCedula(e.target.value)}
                  className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition"
                />
              </div>

              {/* Nombres */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5" htmlFor="nombres-input">
                  Nombres y Apellidos *
                </label>
                <input
                  id="nombres-input"
                  type="text"
                  required
                  placeholder="Ej. Juan Pérez"
                  value={nombres}
                  onChange={(e) => setNombres(e.target.value)}
                  className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Telefono */}
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5" htmlFor="tel-input">
                  Teléfono *
                </label>
                <input
                  id="tel-input"
                  type="tel"
                  required
                  placeholder="Ej. 0998887776"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition"
                />
              </div>

              {/* Parroquia */}
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5" htmlFor="parroquia-input">
                  Parroquia *
                </label>
                <input
                  id="parroquia-input"
                  type="text"
                  required
                  placeholder="Ej. Calderón"
                  value={parroquia}
                  onChange={(e) => setParroquia(e.target.value)}
                  className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition"
                />
              </div>

              {/* Canton */}
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5" htmlFor="canton-input">
                  Cantón *
                </label>
                <input
                  id="canton-input"
                  type="text"
                  required
                  placeholder="Ej. Quito"
                  value={canton}
                  onChange={(e) => setCanton(e.target.value)}
                  className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Recinto Electoral */}
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5" htmlFor="recinto-input">
                  Recinto Electoral *
                </label>
                <input
                  id="recinto-input"
                  type="text"
                  required
                  placeholder="Ej. Colegio Calderón"
                  value={recinto}
                  onChange={(e) => setRecinto(e.target.value)}
                  className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition"
                />
              </div>

              {/* Mesa Electoral */}
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5" htmlFor="mesa-input">
                  Mesa Electoral *
                </label>
                <input
                  id="mesa-input"
                  type="text"
                  required
                  placeholder="Ej. Mesa 3 Masc."
                  value={mesa}
                  onChange={(e) => setMesa(e.target.value)}
                  className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition"
                />
              </div>

              {/* Cargo select */}
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5" htmlFor="cargo-select">
                  Cargo *
                </label>
                <select
                  id="cargo-select"
                  value={cargo}
                  onChange={(e) => setCargo(e.target.value as JRVRole)}
                  className="w-full text-slate-850 bg-white text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition cursor-pointer"
                >
                  {rolesArray.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Notifications panel */}
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-150 text-rose-700 text-xs rounded-xl flex items-start gap-2 max-w-full">
                <AlertCircle className="w-4.5 h-4.5 text-rose-500 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-150 text-emerald-800 text-xs rounded-xl flex items-center gap-2 max-w-full font-medium">
                <CheckCircle2 className="w-4.5 h-4.5 text-emerald-555 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Send manual member */}
            <button
              type="submit"
              disabled={isSubmitting || photoIsUploading}
              className={`w-full py-3.5 rounded-xl text-white shadow-xs font-bold text-sm transition flex items-center justify-center gap-2 ${
                isSubmitting ? 'bg-indigo-400 cursor-not-allowed' : 'bg-indigo-650 hover:bg-indigo-850'
              }`}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4.5 h-4.5 animate-spin" />
                  {photoIsUploading ? 'Subiendo Foto de Perfil...' : 'Registrando en Google Sheets...'}
                </>
              ) : (
                'Registrar Miembro JRV'
              )}
            </button>
          </form>
        </div>

        {/* Right Photo Upload Side */}
        <div className="lg:col-span-4 bg-slate-50 border border-slate-100 rounded-2xl p-6 flex flex-col justify-center items-center text-center space-y-4">
          <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider select-none">
            Foto de Perfil del Miembro
          </h3>

          <div className="relative w-36 h-36 rounded-full border border-slate-200 bg-white shadow-xs overflow-hidden flex items-center justify-center">
            {photoPreview ? (
              <img
                src={photoPreview}
                alt="Vista previa de miembro"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-slate-350">
                <User className="w-16 h-16" />
              </div>
            )}
            
            <button
              type="button"
              onClick={triggerPhotoSelect}
              className="absolute bottom-0 inset-x-0 bg-slate-900/60 hover:bg-slate-900/85 text-white py-1.5 text-[10px] uppercase font-bold tracking-wider select-none transition"
            >
              Cargar Foto
            </button>
          </div>

          <p className="text-slate-450 text-[10px] leading-relaxed max-w-[200px]">
            Opcional. Al tomar o subir una foto, se guardará en su Google Drive y guardaremos el enlace asociado.
          </p>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handlePhotoChange}
            accept="image/*"
            className="hidden"
          />

          {photoPreview && (
            <button
              type="button"
              onClick={() => {
                setPhotoBlob(null);
                setPhotoPreview(null);
              }}
              className="text-xs text-rose-500 font-semibold hover:underline"
            >
              Quitar Foto
            </button>
          )}
        </div>

      </div>

      <hr className="border-slate-100" />

      {/* 2. MASS INTEGRATION PANEL (EXCEL BULK UPLOADER) */}
      <div className="bg-slate-50 rounded-2xl border border-slate-150 p-6 md:p-8 space-y-6">
        <div>
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            Carga Masiva de Base de Datos Excel
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Gestione registros masivos cargando un archivo de Excel (.xlsx, .xls). Todos los registros serán agregados al documento Google Sheet automáticamente.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Guide and Form Selector (7 columns) */}
          <div className="lg:col-span-7 space-y-4">
            
            {/* Guide Card of Headers required in Excel */}
            <div className="p-4 bg-white rounded-xl border border-slate-200 text-xs text-slate-650 space-y-2.5">
              <h4 className="font-bold text-slate-800 text-xs">Formato requerido del archivo Excel:</h4>
              <p className="leading-relaxed">
                Asegúrese de estructurar su hoja Excel con los siguientes nombres en la cabecera (Fila 1) o siga este orden de columnas:
              </p>
              
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-[11px] select-none font-mono font-semibold">
                <span className="p-1 px-1.5 bg-slate-50 border border-slate-200 rounded text-slate-700">1. Cédula</span>
                <span className="p-1 px-1.5 bg-slate-50 border border-slate-200 rounded text-slate-700">2. Nombres</span>
                <span className="p-1 px-1.5 bg-slate-50 border border-slate-200 rounded text-slate-700">3. Teléfono</span>
                <span className="p-1 px-1.5 bg-slate-50 border border-slate-200 rounded text-slate-700">4. Parroquia</span>
                <span className="p-1 px-1.5 bg-slate-50 border border-slate-200 rounded text-slate-700">5. Cantón</span>
                <span className="p-1 px-1.5 bg-slate-50 border border-slate-200 rounded text-slate-700">6. Recinto</span>
                <span className="p-1 px-1.5 bg-slate-50 border border-slate-200 rounded text-slate-700">7. Mesa</span>
                <span className="p-1 px-1.5 bg-slate-50 border border-slate-200 rounded text-slate-700">8. Cargo</span>
              </div>
            </div>

            {/* Selector Area */}
            <div 
              onClick={triggerExcelSelect}
              className="bg-white border-2 border-dashed border-slate-200 rounded-xl p-6 text-center hover:bg-slate-50 hover:border-indigo-500 cursor-pointer transition flex flex-col items-center justify-center space-y-3"
            >
              <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-700">
                  {excelFile ? excelFile.name : 'Presione para buscar el archivo de Excel'}
                </p>
                <p className="text-[10px] text-slate-400 mt-1">Extensiones soportadas: .xlsx, .xls</p>
              </div>
              <input
                type="file"
                ref={excelInputRef}
                onChange={handleExcelChange}
                accept=".xlsx, .xls"
                className="hidden"
              />
            </div>

            {/* Notification messages */}
            {excelError && (
              <div className="p-3.5 bg-rose-50 border border-rose-150 text-rose-700 text-xs rounded-xl flex items-start gap-2 max-w-full">
                <AlertCircle className="w-4.5 h-4.5 text-rose-500 shrink-0" />
                <span>{excelError}</span>
              </div>
            )}

            {excelSuccess && (
              <div className="p-4 bg-emerald-50 border border-emerald-150 text-emerald-800 text-xs rounded-xl flex items-center gap-2 max-w-full font-medium">
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                <span>{excelSuccess}</span>
              </div>
            )}

            {/* Execute Button */}
            {excelFile && (
              <button
                type="button"
                onClick={handleExcelSubmit}
                disabled={isProcessingExcel}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-sm transition flex items-center justify-center gap-2 shadow-xs"
              >
                {isProcessingExcel ? (
                  <>
                    <RefreshCw className="w-4.5 h-4.5 animate-spin" /> Registrando Base Masiva...
                  </>
                ) : (
                  <>Enviar e Inscribir Miembros en Google Sheets</>
                )}
              </button>
            )}

          </div>

          {/* Excel Preview (5 columns) */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 select-none">
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-3">
              Vista Previa (5 primeros registros)
            </h4>

            {excelPreview.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-xs">
                Cargue un archivo .xlsx para ver la pre-visualización de las columnas.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[220px] overflow-y-auto">
                {excelPreview.map((row) => (
                  <div
                    key={row.id}
                    className="p-2 border border-slate-100 rounded-lg text-[11px] grid grid-cols-12 gap-1 bg-slate-50/50 align-middle"
                  >
                    <div className="col-span-4 font-bold text-slate-700 truncate">{row.nombres}</div>
                    <div className="col-span-3 text-slate-450 truncate font-mono">{row.cedula}</div>
                    <div className="col-span-5 text-right font-medium text-indigo-600 truncate">{row.cargo}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

    </div>
  );
}
