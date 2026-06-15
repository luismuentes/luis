/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Vote, CheckCircle2, AlertCircle, RefreshCw, BarChart3, HelpCircle } from 'lucide-react';
import { appendVoteRecord } from '../services/google';
import { queueVote } from '../services/offlineStorage';
import { CandidateType, VoteRecord } from '../types';

interface RegisterVoteProps {
  token: string;
}

export default function RegisterVote({ token }: RegisterVoteProps) {
  const [recintoElectoral, setRecintoElectoral] = useState('');
  const [mesaElectoral, setMesaElectoral] = useState('');
  const [cantidadVotos, setCantidadVotos] = useState<number | ''>('');
  const [candidato, setCandidato] = useState<CandidateType>('Presidente');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  const [recentVotes, setRecentVotes] = useState<VoteRecord[]>([]);

  // Candidates list requested
  const candidatesList: CandidateType[] = [
    'Presidente',
    'Prefecto',
    'Alcalde',
    'Concejal',
    'Junta Parroquial',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isOffline = !navigator.onLine || token === 'OFFLINE_MODE';

    if (!token && !isOffline) {
      setErrorMessage('Por favor inicie sesión para conectar con Google Sheets o entre en Modo Offline.');
      return;
    }

    if (cantidadVotos === '' || Number(cantidadVotos) < 0) {
      setErrorMessage('Ingrese un número de votos válido igual o mayor a cero.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    const voteData: VoteRecord = {
      recintoElectoral: recintoElectoral.trim(),
      mesaElectoral: mesaElectoral.trim(),
      candidato,
      cantidadVotos: Number(cantidadVotos),
      fechaRegistro: new Date().toLocaleString() + (isOffline ? ' (Local)' : ''),
    };

    try {
      if (isOffline) {
        // Queue the vote record inside IndexedDB for auto-sync later
        await queueVote(voteData);

        // Show success modal ("Sus datos se registraron correctamente" - exactly mandated string)
        setShowSuccessModal(true);
        
        // Track locally so it immediately appears in the recent history panel
        setRecentVotes([voteData, ...recentVotes]);

        // Reset inputs
        setRecintoElectoral('');
        setMesaElectoral('');
        setCantidadVotos('');
        setCandidato('Presidente');
      } else {
        // Online standard flow
        const ok = await appendVoteRecord(token, voteData);
        
        if (ok) {
          // Show success modal
          setShowSuccessModal(true);
          
          // Track locally
          setRecentVotes([voteData, ...recentVotes]);

          // Reset inputs
          setRecintoElectoral('');
          setMesaElectoral('');
          setCantidadVotos('');
          setCandidato('Presidente');
        } else {
          setErrorMessage('Hubo un error al registrar el voto en Google Sheets. Verifique la conexión.');
        }
      }
    } catch (err: any) {
      console.error(err);
      setErrorMessage(`Fallo de conexión: ${err.message || 'Error desconocido'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 md:p-8" id="register-votes-view">
      <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left column: input form */}
        <div className="lg:col-span-7 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <Vote className="w-5 h-5 text-indigo-650" />
              Ingreso de Votos Oficiales
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Registre y sincronice el conteo total de votos obtenido por candidato por cada junta receptora del voto (JRV).
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            
            {/* Recinto Electoral & Número de Mesa */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5" htmlFor="recinto-votos">
                  Recinto Electoral *
                </label>
                <input
                  id="recinto-votos"
                  type="text"
                  required
                  placeholder="Ej. Colegio 24 de Mayo"
                  value={recintoElectoral}
                  onChange={(e) => setRecintoElectoral(e.target.value)}
                  className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5" htmlFor="mesa-votos">
                  Número de Mesa / Junta *
                </label>
                <input
                  id="mesa-votos"
                  type="text"
                  required
                  placeholder="Ej. Mesa 14 F"
                  value={mesaElectoral}
                  onChange={(e) => setMesaElectoral(e.target.value)}
                  className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition"
                />
              </div>
            </div>

            {/* Candidato & Cantidad de Votos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5" htmlFor="cargo-candidato">
                  Dignidad o Candidato / Lista Desplegable *
                </label>
                <select
                  id="cargo-candidato"
                  value={candidato}
                  onChange={(e) => setCandidato(e.target.value as CandidateType)}
                  className="w-full text-slate-800 bg-white text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition cursor-pointer"
                >
                  {candidatesList.map((cand) => (
                    <option key={cand} value={cand}>
                      {cand}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5" htmlFor="cantidad-votos">
                  Cantidad de Votos *
                </label>
                <input
                  id="cantidad-votos"
                  type="number"
                  min="0"
                  required
                  placeholder="Cantidad exacta de votos"
                  value={cantidadVotos}
                  onChange={(e) => setCantidadVotos(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full text-slate-800 text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition"
                />
              </div>
            </div>

            {/* Error Indicator Box */}
            {errorMessage && (
              <div className="p-3.5 bg-rose-50 border border-rose-250 text-rose-750 text-xs rounded-xl flex items-start gap-2.5">
                <AlertCircle className="w-4.5 h-4.5 text-rose-500 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Submit Vote */}
            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full py-3.5 rounded-xl font-bold text-sm text-white shadow-sm transition flex items-center justify-center gap-2 ${
                isSubmitting ? 'bg-indigo-400 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-750'
              }`}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4.5 h-4.5 animate-spin" /> Registrando Voto...
                </>
              ) : (
                'Registrar Voto en Google Sheets'
              )}
            </button>
          </form>
        </div>

        {/* Right column: Recent vote registers */}
        <div className="lg:col-span-5 bg-slate-50 border border-slate-100 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-slate-800 text-sm uppercase tracking-wider mb-4 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-650" />
              Ingresos Recientes
            </h3>

            {recentVotes.length === 0 ? (
              <div className="text-center py-12 px-4">
                <Vote className="w-10 h-10 text-slate-350 mx-auto mb-2" />
                <p className="text-xs text-slate-450 leading-relaxed">
                  Aún no se registran actas de votación en esta sesión. Ingrese los datos en el formulario a la izquierda.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                {recentVotes.map((v, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-white border border-slate-150 rounded-xl flex items-center justify-between shadow-xxs"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded font-bold">
                          {v.candidato}
                        </span>
                        <span className="text-slate-450 text-[10px] font-mono">{v.fechaRegistro?.split(',')[1] || ''}</span>
                      </div>
                      <p className="text-xs text-slate-700 truncate font-semibold">
                        {v.recintoElectoral} • {v.mesaElectoral}
                      </p>
                    </div>
                    <div className="bg-emerald-50 text-emerald-700 font-extrabold text-sm px-3 py-1 rounded-xl shrink-0">
                      {v.cantidadVotos} v.
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="text-center pt-4 border-t border-slate-200">
            <span className="text-[10px] text-slate-400 select-none">
              Sincronización directa con Google Sheets habilitada
            </span>
          </div>
        </div>

      </div>

      {/* SUCCESS MODAL POP-UP */}
      {showSuccessModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 text-center border border-slate-100 animate-scale-up">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 border-4 border-emerald-100">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            
            <h3 className="text-lg font-bold text-slate-800">
              Registro Exitoso
            </h3>
            
            {/* EXACT MESSAGE MANDATED */}
            <p className="text-slate-600 font-semibold text-sm mt-3.5 leading-relaxed bg-emerald-50/50 p-3 rounded-xl border border-emerald-100">
              "Sus datos se registraron correctamente"
            </p>
            {!navigator.onLine || token === 'OFFLINE_MODE' ? (
              <p className="text-[10px] text-indigo-600 font-bold mt-1 text-center">
                (Guardado en cola local como Operador Offline)
              </p>
            ) : null}

            <button
              onClick={() => setShowSuccessModal(false)}
              className="mt-6 w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 rounded-xl text-xs transition"
            >
              Entendido
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
