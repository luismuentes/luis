/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ShieldCheck, User, KeyRound, Phone, Map, Globe, CheckCircle2, AlertCircle, LogIn, UserCheck } from 'lucide-react';
import { queueMember } from '../services/offlineStorage';
import { RegistrarData, JRVMember } from '../types';

interface OperatorAuthProps {
  onSuccess: (operator: RegistrarData, token: string) => void;
}

export default function OperatorAuth({ onSuccess }: OperatorAuthProps) {
  // Operator profile fields
  const [cedula, setCedula] = useState('');
  const [nombres, setNombres] = useState('');
  const [telefono, setTelefono] = useState('');
  const [parroquia, setParroquia] = useState('');
  const [canton, setCanton] = useState('');
  const [codigoSecreto, setCodigoSecreto] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const SECRET_APP_CODE = '122424M';

  // Registrar operador e inscribirlo de forma directa como Miembro de la Junta Receptora del Voto
  const handleRegisterOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (codigoSecreto.trim() !== SECRET_APP_CODE) {
      setAuthError(`Clave de acceso incorrecta. Use la clave asignada por el IEm.`);
      return;
    }

    setIsSubmitting(true);

    try {
      // 1. Prepare operator model
      const op: RegistrarData = {
        cedula: cedula.trim(),
        nombres: nombres.trim(),
        telefono: telefono.trim(),
        parroquia: parroquia.trim(),
        canton: canton.trim(),
        codigoSecreto: codigoSecreto.trim(),
        fechaRegistro: new Date().toLocaleString(),
      };

      // 2. Prepare member model to register automatically as JRV member
      const member: JRVMember = {
        cedula: cedula.trim(),
        nombres: nombres.trim(),
        telefono: telefono.trim(),
        parroquia: parroquia.trim(),
        canton: canton.trim(),
        recintoElectoral: 'General',
        mesaElectoral: 'General',
        cargo: 'Miembro JRV',
        fechaRegistro: new Date().toLocaleString(),
      };

      // 3. Queue member to local IndexedDB storage offline queue
      await queueMember(member, null);

      // 4. Save credentials to localStorage
      localStorage.setItem('control_electoral_operator', JSON.stringify(op));
      localStorage.setItem('control_electoral_google_token', 'OFFLINE_MODE');

      // 5. Instantly trigger login success in local/offline bypass mode (can link inside if needed)
      onSuccess(op, 'OFFLINE_MODE');
    } catch (err: any) {
      console.error('Error durante el registro automático:', err);
      setAuthError(err.message || 'Error al registrar su membresía de JRV.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto bg-white rounded-3xl shadow-md border border-slate-100 overflow-hidden" id="operator-auth-container">
      {/* Header Visual */}
      <div className="bg-indigo-900 text-white p-8 text-center relative overflow-hidden select-none">
        <div className="absolute top-0 right-0 transform translate-x-1/3 -translate-y-1/3 opacity-15">
          <ShieldCheck className="w-48 h-48" />
        </div>
        <div className="relative z-10 space-y-2">
          <div className="inline-flex p-3 bg-indigo-800 text-indigo-300 rounded-2xl mb-1 border border-indigo-700">
            <UserCheck className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Control Electoral IEm</h2>
          <p className="text-xs text-indigo-200">
            Módulo Oficial de Registro y Control de JRV • Ecuador
          </p>
        </div>
      </div>

      {/* OPERATOR PROFILE & JRV REGISTRATION FORM */}
      <form onSubmit={handleRegisterOperator} className="p-8 space-y-5">
        <div className="text-center pb-2 select-none">
          <h3 className="font-bold text-slate-800 text-base">Inscripción y Acceso General</h3>
          <p className="text-xs text-slate-400 mt-1">
            Ingrese sus datos para quedar registrado automáticamente como miembro de la JRV e ingresar directo.
          </p>
        </div>

        <div className="space-y-4">
          {/* Cedula */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5 flex items-center gap-1.5" htmlFor="op-cedula">
              <User className="w-3.5 h-3.5 text-indigo-650" /> Cédula de Identidad *
            </label>
            <input
              id="op-cedula"
              type="text"
              required
              placeholder="Ej. 1712345678"
              value={cedula}
              onChange={(e) => setCedula(e.target.value)}
              className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition font-bold"
            />
          </div>

          {/* Nombres y Apellidos */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5 flex items-center gap-1.5" htmlFor="op-nombres">
              <User className="w-3.5 h-3.5 text-indigo-650" /> Nombres y Apellidos Completos *
            </label>
            <input
              id="op-nombres"
              type="text"
              required
              placeholder="Ej. María Fernanda Espinoza"
              value={nombres}
              onChange={(e) => setNombres(e.target.value)}
              className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition font-bold"
            />
          </div>

          {/* Teléfono */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5 flex items-center gap-1.5" htmlFor="op-tel">
              <Phone className="w-3.5 h-3.5 text-indigo-650" /> Teléfono Celular *
            </label>
            <input
              id="op-tel"
              type="tel"
              required
              placeholder="Ej. 0995551234"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition font-bold"
            />
          </div>

          {/* Parroquia y Canton */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5 flex items-center gap-1.5" htmlFor="op-parroquia">
                <Map className="w-3.5 h-3.5 text-indigo-650" /> Parroquia *
              </label>
              <input
                id="op-parroquia"
                type="text"
                required
                placeholder="Ej. Iñaquito"
                value={parroquia}
                onChange={(e) => setParroquia(e.target.value)}
                className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5 flex items-center gap-1.5" htmlFor="op-canton">
                <Globe className="w-3.5 h-3.5 text-indigo-650" /> Cantón *
              </label>
              <input
                id="op-canton"
                type="text"
                required
                placeholder="Ej. Quito"
                value={canton}
                onChange={(e) => setCanton(e.target.value)}
                className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition font-bold"
              />
            </div>
          </div>

          {/* Código Secreto de Ingreso */}
          <div>
            <div className="flex justify-between items-center mb-1.5 select-none">
              <label className="block text-xs font-semibold text-slate-600 uppercase flex items-center gap-1.5" htmlFor="op-secreto">
                <KeyRound className="w-3.5 h-3.5 text-indigo-650" /> Código de Inicio *
              </label>
              <span className="text-[10px] text-slate-400 font-mono bg-slate-100 px-1.5 py-0.5 rounded font-bold">
                Clave IEm
              </span>
            </div>
            <input
              id="op-secreto"
              type="password"
              required
              placeholder="Ej. 122424M"
              value={codigoSecreto}
              onChange={(e) => setCodigoSecreto(e.target.value)}
              className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition font-mono tracking-wider font-bold"
            />
          </div>
        </div>

        {/* Validation indicators */}
        {authError && (
          <div className="p-3 bg-rose-50 border border-rose-150 text-rose-700 text-xs rounded-xl flex items-start gap-2 max-w-full font-medium">
            <AlertCircle className="w-4.5 h-4.5 text-rose-500 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-indigo-900 hover:bg-indigo-950 text-white font-extrabold py-3.5 px-4 rounded-xl text-sm transition shadow-sm mt-3 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <LogIn className="w-4 h-4 shrink-0" />
          {isSubmitting ? 'Inscribiendo...' : 'Ingresar y Registrarse'}
        </button>
      </form>
    </div>
  );
}
