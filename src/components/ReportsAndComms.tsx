import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  FileText,
  Mail,
  Send,
  RefreshCw,
  Loader2,
  Check,
  ExternalLink,
  ChevronRight,
  TrendingUp,
  UserCheck,
  Award,
  BookOpen
} from 'lucide-react';
import {
  getSpreadsheetValues,
  createGoogleDoc,
  sendGmailMessage
} from '../services/google';
import {
  getPendingMembers,
  getPendingVotes,
  getPendingScans
} from '../services/offlineStorage';
import { RegistrarData } from '../types';

interface ReportsAndCommsProps {
  token: string;
}

interface DocReportHistory {
  id: string;
  title: string;
  url: string;
  timestamp: string;
}

export default function ReportsAndComms({ token }: ReportsAndCommsProps) {
  const [operator, setOperator] = useState<RegistrarData | null>(null);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({
    liveMembersCount: 0,
    liveVotesCount: 0,
    totalVotesMap: {} as Record<string, number>,
    totalRolesMap: {} as Record<string, number>,
    pendingMembersCount: 0,
    pendingVotesCount: 0,
    pendingScansCount: 0,
  });

  // Docs Form States
  const [docTitle, setDocTitle] = useState('');
  const [docObservations, setDocObservations] = useState('');
  const [isCreatingDoc, setIsCreatingDoc] = useState(false);
  const [generatedDoc, setGeneratedDoc] = useState<{ title: string; url: string } | null>(null);
  const [docHistory, setDocHistory] = useState<DocReportHistory[]>([]);

  // Gmail Form States
  const [emailRecipient, setEmailRecipient] = useState('masisa879@gmail.com');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailCustomMessage, setEmailCustomMessage] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState(false);

  // Load operator & history on mount
  useEffect(() => {
    const savedOp = localStorage.getItem('control_electoral_operator');
    if (savedOp) {
      try {
        const parsed = JSON.parse(savedOp);
        setOperator(parsed);
        setDocTitle(`Acta de Control Electoral - Parroquia ${parsed.parroquia || 'General'}`);
        setEmailSubject(`[Control Electoral] Reporte de Operación - JRV ${parsed.parroquia || 'General'}`);
      } catch (e) {
        console.error(e);
      }
    }

    const savedHistory = localStorage.getItem('control_electoral_docs_history');
    if (savedHistory) {
      try {
        setDocHistory(JSON.parse(savedHistory));
      } catch (e) {
        console.error(e);
      }
    }

    fetchStats();
  }, [token]);

  // Read Sheet and Local IndexedDB to construct live summary statistics
  const fetchStats = async () => {
    if (!token || token === 'OFFLINE_MODE') return;

    setLoading(true);
    try {
      // 1. Fetch pending counts from IndexedDB
      const pendingM = await getPendingMembers();
      const pendingV = await getPendingVotes();
      const pendingS = await getPendingScans();

      // 2. Fetch live data from Google Sheets API
      const membersRows = await getSpreadsheetValues(token, 'Miembros JRV!A2:J');
      const votesRows = await getSpreadsheetValues(token, 'Votos!A2:E');

      const liveMembersCount = membersRows ? membersRows.length : 0;
      const liveVotesCount = votesRows ? votesRows.length : 0;

      // Calculate candidate vote standings
      const votesMap: Record<string, number> = {};
      if (votesRows) {
        votesRows.forEach((row) => {
          const candidate = row[2]; // Candidato column
          const amount = parseInt(row[3], 10) || 0; // Cantidad de Votos column
          if (candidate) {
            votesMap[candidate] = (votesMap[candidate] || 0) + amount;
          }
        });
      }

      // Compute local queue vote estimates too so stats are real-time
      pendingV.forEach((pv) => {
        const cand = pv.vote.candidato;
        const amt = pv.vote.cantidadVotos || 0;
        votesMap[cand] = (votesMap[cand] || 0) + amt;
      });

      // Calculate member roles breakdown
      const rolesMap: Record<string, number> = {};
      if (membersRows) {
        membersRows.forEach((row) => {
          const role = row[7]; // Cargo column
          if (role) {
            rolesMap[role] = (rolesMap[role] || 0) + 1;
          }
        });
      }

      // Add pending members to breakdown
      pendingM.forEach((pm) => {
        const role = pm.member.cargo;
        rolesMap[role] = (rolesMap[role] || 0) + 1;
      });

      setStats({
        liveMembersCount,
        liveVotesCount,
        totalVotesMap: votesMap,
        totalRolesMap: rolesMap,
        pendingMembersCount: pendingM.length,
        pendingVotesCount: pendingV.length,
        pendingScansCount: pendingS.length,
      });
    } catch (err) {
      console.error('Error fetching statistics:', err);
    } finally {
      setLoading(false);
    }
  };

  // Compile Google Doc Structure with exact design details
  const handleCreateDocument = async () => {
    if (!token || token === 'OFFLINE_MODE') {
      alert('Debe estar conectado a Google G-Suite para generar un acta oficial.');
      return;
    }

    const titleToUse = docTitle.trim() || 'Acta Oficial de Control Electoral';
    const confirmed = window.confirm(
      `¿Desea crear un nuevo documento oficial titulado "${titleToUse}" en su cuenta de Google Docs con la información actual de actas, votos y miembros?`
    );
    if (!confirmed) return;

    setIsCreatingDoc(true);
    setGeneratedDoc(null);

    try {
      // Build a beautiful text summary structure for the Google Doc
      const docBody = `
========================================================================
             REPORTE ELECTORAL OFICIAL - CONTROL ELECTORAL LM
========================================================================
Documento generado el: ${new Date().toLocaleString()}
Responsable de Operación: ${operator?.nombres || 'Operador Autorizado'}
ID de Cédula: ${operator?.cedula || 'N/A'}
Parroquia: ${operator?.parroquia || 'N/A'} | Cantón: ${operator?.canton || 'N/A'}
========================================================================

1. RESUMEN EJECUTIVO DE CONTROL ELECTORAL
------------------------------------------------------------------------
• Miembros JRV Registrados en Servidor: ${stats.liveMembersCount}
• Votos Monitoreados e Ingresados en Servidor: ${stats.liveVotesCount}
• Registro de Miembros en Cola Local (Por subir): ${stats.pendingMembersCount}
• Registro de Votos en Cola Local (Por subir): ${stats.pendingVotesCount}
• Actas de Escrutinio Escaneadas en Cola Local: ${stats.pendingScansCount}

2. RESUMEN GERAL DE VOTOS REGISTRADOS POR CANDIDATURA
------------------------------------------------------------------------
${
  Object.keys(stats.totalVotesMap).length > 0
    ? Object.entries(stats.totalVotesMap)
        .map(([candidate, count]) => ` - ${candidate}: ${count} votos`)
        .join('\n')
    : 'No se registran votos cargados en este momento.'
}

3. DISTRIBUCIÓN DE MIEMBROS POR CARGO JRV
------------------------------------------------------------------------
${
  Object.keys(stats.totalRolesMap).length > 0
    ? Object.entries(stats.totalRolesMap)
        .map(([role, count]) => ` - ${role}: ${count} miembros registrados`)
        .join('\n')
    : 'No se registran miembros inscritos en este momento.'
}

4. EVENTOS, OBSERVACIONES Y NOVEDADES REGISTRADAS
------------------------------------------------------------------------
${docObservations.trim() ? docObservations.trim() : 'Sin observaciones reportadas por el operador.'}

========================================================================
                FIN DEL REPORTE - SECRETARÍA ELECTORAL LM
========================================================================
`;

      const result = await createGoogleDoc(token, titleToUse, docBody);

      if (result) {
        const newHistoryEl: DocReportHistory = {
          id: result.documentId,
          title: titleToUse,
          url: result.documentUrl,
          timestamp: new Date().toLocaleString(),
        };

        const updatedHistory = [newHistoryEl, ...docHistory].slice(0, 10);
        setDocHistory(updatedHistory);
        localStorage.setItem('control_electoral_docs_history', JSON.stringify(updatedHistory));

        setGeneratedDoc({ title: titleToUse, url: result.documentUrl });
        setDocObservations(''); // Clear observation text
        alert('¡Documento creado exitosamente en Google Docs!');
      } else {
        alert('Hubo un problema al crear el documento en Google Docs.');
      }
    } catch (err: any) {
      alert(`Error al generar documento: ${err.message || err}`);
    } finally {
      setIsCreatingDoc(false);
    }
  };

  // Compile and send email summary with nice custom format
  const handleSendEmail = async () => {
    if (!token || token === 'OFFLINE_MODE') {
      alert('Debe estar conectado a Google G-Suite para poder enviar correos.');
      return;
    }

    const recipient = emailRecipient.trim();
    if (!recipient) {
      alert('Por favor ingrese un destinatario válido.');
      return;
    }

    const confirmed = window.confirm(
      `¿Desea enviar un reporte resumido oficial por correo electrónico a ${recipient}?`
    );
    if (!confirmed) return;

    setIsSendingEmail(true);
    setEmailSuccess(false);

    try {
      // Create a professional HTML template for the email body
      const latestDocLink = generatedDoc 
        ? `<p style="font-size: 14px; margin: 15px 0;"><strong>Enlace Documento Ejecutivo (Google Docs):</strong> <a href="${generatedDoc.url}" target="_blank" style="color: #4f46e5; font-weight: bold; text-decoration: underline;">Abrir en Google Docs</a></p>`
        : '';

      const votesListItems = Object.keys(stats.totalVotesMap).length > 0
        ? Object.entries(stats.totalVotesMap)
            .map(([candidate, count]) => `<li style="padding: 4px 0;"><strong>${candidate}:</strong> ${count} votos</li>`)
            .join('')
        : '<li style="color: #94a3b8;">No se registran votos cargados.</li>';

      const rolesListItems = Object.keys(stats.totalRolesMap).length > 0
        ? Object.entries(stats.totalRolesMap)
            .map(([role, count]) => `<li style="padding: 4px 0;"><strong>${role}:</strong> ${count} miembros</li>`)
            .join('')
        : '<li style="color: #94a3b8;">No se registran cargos asignados.</li>';

      const mailBody = `
        <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
          <div style="background-color: #0f172a; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; color: #ffffff;">
            <h1 style="margin: 0; font-size: 20px; letter-spacing: -0.5px;">Control Electoral LM</h1>
            <p style="margin: 5px 0 0 0; font-size: 12px; color: #a5b4fc; text-transform: uppercase; font-weight: bold;">Reporte Diario Oficial</p>
          </div>
          
          <div style="padding: 20px; color: #334155;">
            <p style="font-size: 15px; line-height: 1.5;">Estimado/a Administrador/a,</p>
            <p style="font-size: 14px; line-height: 1.5; color: #475569;">Se ha compilado un nuevo reporte consolidado de operación electoral desde el Módulo de Operador Activo en la parroquia <strong>${operator?.parroquia || 'N/A'}</strong>.</p>
            
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 15px; margin: 20px 0;">
              <h3 style="margin-top: 0; font-size: 14px; color: #0f172a; border-bottom: 1px solid #cbd5e1; padding-bottom: 5px;">Detalles del Operador</h3>
              <table style="width: 100%; font-size: 13px;">
                <tr><td style="width: 40%; color: #64748b;"><strong>Nombre:</strong></td><td style="color: #0f172a;">${operator?.nombres}</td></tr>
                <tr><td style="color: #64748b;"><strong>Parroquia:</strong></td><td style="color: #0f172a;">${operator?.parroquia}</td></tr>
                <tr><td style="color: #64748b;"><strong>Cantón:</strong></td><td style="color: #0f172a;">${operator?.canton}</td></tr>
                <tr><td style="color: #64748b;"><strong>Fecha de Envío:</strong></td><td style="color: #0f172a;">${new Date().toLocaleString()}</td></tr>
              </table>
            </div>

            <div style="margin: 20px 0;">
              <h3 style="font-size: 15px; color: #0f172a;">Métricas de Control de Datos</h3>
              <p style="font-size: 13px; color: #475569;">Resumen actual del servidor con colas agregadas:</p>
              <ul style="font-size: 13px; font-family: monospace; background-color: #f1f5f9; padding: 12px 12px 12px 28px; border-radius: 6px; line-height: 1.6;">
                <li>Total Miembros JRV Registrados: ${stats.liveMembersCount}</li>
                <li>Total Votos Registrados: ${stats.liveVotesCount} (Monitoreados en vivo)</li>
                <li>Items Pendientes Locales: ${stats.pendingMembersCount} miembros, ${stats.pendingVotesCount} votos, ${stats.pendingScansCount} actas</li>
              </ul>
            </div>

            <div style="margin: 20px 0;">
              <h3 style="font-size: 15px; color: #0f172a;">Standing de Candidatos Registrados</h3>
              <ul style="font-size: 13px; line-height: 1.5; padding-left: 20px;">
                ${votesListItems}
              </ul>
            </div>

            <div style="margin: 20px 0;">
              <h3 style="font-size: 15px; color: #0f172a;">Breakdown de Miembros por Cargo</h3>
              <ul style="font-size: 13px; line-height: 1.5; padding-left: 20px;">
                ${rolesListItems}
              </ul>
            </div>

            ${
              emailCustomMessage.trim() 
                ? `<div style="margin: 20px 0; border-left: 4px solid #ef4444; padding-left: 10px; font-style: italic; font-size: 13.5px;"><p style="margin:0;"><strong>Comentario del Operador:</strong> "${emailCustomMessage.trim()}"</p></div>`
                : ''
            }

            ${latestDocLink}

            <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 25px 0;" />
            <p style="font-size: 11px; text-align: center; color: #94a3b8; margin: 0;">Este es un informe automático de Auditoría Electoral LM del proyecto Remixed. Por favor no responder a esta dirección.</p>
          </div>
        </div>
      `;

      const success = await sendGmailMessage(token, recipient, emailSubject.trim() || 'Reporte de Operación Electoral', mailBody);

      if (success) {
        setEmailSuccess(true);
        setEmailCustomMessage(''); // Clear input response
        alert(`¡Correo electrónico oficial enviado con éxito a: ${recipient}!`);
      } else {
        alert('Hubo un problema al enviar el correo a través de la API de Gmail. Verifique su suscripción.');
      }
    } catch (err: any) {
      alert(`Error al enviar correo electrónico: ${err.message || err}`);
    } finally {
      setIsSendingEmail(false);
    }
  };

  if (!token || token === 'OFFLINE_MODE') {
    return (
      <div className="bg-white p-8 rounded-3xl border border-slate-200/80 shadow-xs text-center space-y-4 max-w-xl mx-auto">
        <BookOpen className="w-12 h-12 text-slate-400 mx-auto" />
        <h3 className="text-base font-extrabold text-slate-800">Conexión G-Suite Offline</h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          Los módulos de <strong>Google Docs</strong> y <strong>Gmail</strong> requieren un token de acceso G-Suite real. No se pueden generar documentos ni enviar correos electrónicos en Modo Local Offline.
        </p>
        <p className="text-xs text-indigo-500 font-bold">
          Cierre sesión y vuelva a iniciar vinculando sus credenciales de Google cuando disponga de red para habilitar estos servicios.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      
      {/* LEFT AREA: stats summary dashboard & history (col-span-5) */}
      <div className="lg:col-span-5 space-y-8">
        
        {/* Quick Sync Statistics Card */}
        <div className="bg-white rounded-3xl border border-slate-150 p-6 shadow-xxs">
          <div className="flex justify-between items-center mb-5">
            <h3 className="font-extrabold text-[11px] text-slate-400 tracking-wider uppercase">Visualizador de Métricas Consolidadas</h3>
            <button
              onClick={fetchStats}
              disabled={loading}
              className="p-1 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition"
              title="Actualizar datos live de hojas"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              Sincronizar Vista
            </button>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-2">
              <Loader2 className="w-8 h-8 text-indigo-650 animate-spin" />
              <p className="text-[10px] text-slate-400 font-mono">Consolidando bases Sheets y colas locales...</p>
            </div>
          ) : (
            <div className="space-y-5">
              
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-indigo-50/20 rounded-2xl border border-indigo-100">
                  <div className="flex items-center gap-2 text-indigo-700">
                    <UserCheck className="w-4 h-4" />
                    <span className="text-[10px] uppercase font-bold tracking-wider">Miembros Activos</span>
                  </div>
                  <h4 className="text-xl font-extrabold text-slate-800 mt-2 font-mono">
                    {stats.liveMembersCount + stats.pendingMembersCount}
                  </h4>
                  <p className="text-[9px] text-slate-400 mt-0.5">
                    ({stats.liveMembersCount} en Sheet + {stats.pendingMembersCount} offline)
                  </p>
                </div>

                <div className="p-4 bg-amber-50/20 rounded-2xl border border-amber-100">
                  <div className="flex items-center gap-2 text-amber-600">
                    <TrendingUp className="w-4 h-4" />
                    <span className="text-[10px] uppercase font-bold tracking-wider">Votos Reportados</span>
                  </div>
                  <h4 className="text-xl font-extrabold text-slate-800 mt-2 font-mono">
                    {stats.liveVotesCount + stats.pendingVotesCount}
                  </h4>
                  <p className="text-[9px] text-slate-400 mt-0.5">
                    ({stats.liveVotesCount} en Sheet + {stats.pendingVotesCount} offline)
                  </p>
                </div>
              </div>

              {/* Candidates Breakdown */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-150 space-y-2">
                <h4 className="text-[10px] uppercase font-black text-slate-550 flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-indigo-600" />
                  Escrutinio Consolidado actual
                </h4>
                {Object.keys(stats.totalVotesMap).length > 0 ? (
                  <div className="space-y-2 mt-2">
                    {Object.entries(stats.totalVotesMap).map(([candidate, count]) => (
                      <div key={candidate} className="flex justify-between items-center text-xs">
                        <span className="text-slate-650 font-bold">{candidate}</span>
                        <span className="font-mono bg-slate-200/50 px-2 py-0.5 rounded font-black text-slate-800">{count} votos</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] text-slate-400 font-medium">No se registran votos en las planillas.</p>
                )}
              </div>

              {/* Roles Breakdown */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-150 space-y-2">
                <h4 className="text-[10px] uppercase font-black text-slate-555 flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-indigo-650" />
                  Inscripción por rol consolidada
                </h4>
                {Object.keys(stats.totalRolesMap).length > 0 ? (
                  <div className="space-y-1.5 mt-2 max-h-36 overflow-y-auto pr-1">
                    {Object.entries(stats.totalRolesMap).map(([role, count]) => (
                      <div key={role} className="flex justify-between items-center text-[11px]">
                        <span className="text-slate-500 font-medium truncate max-w-[150px]">{role}</span>
                        <span className="font-mono text-slate-700 font-bold">{count} pers.</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] text-slate-400 font-medium">No se registran miembros inscritos.</p>
                )}
              </div>

            </div>
          )}
        </div>

        {/* History of generated Google Docs */}
        <div className="bg-white rounded-3xl border border-slate-150 p-6 shadow-xxs space-y-4">
          <h4 className="font-extrabold text-[11px] text-slate-400 tracking-wider uppercase">Historial de Reportes en Google Docs</h4>
          {docHistory.length > 0 ? (
            <div className="space-y-2">
              {docHistory.map((item) => (
                <div key={item.id} className="p-3 bg-slate-50 hover:bg-indigo-50/10 rounded-xl border border-slate-150 flex items-center justify-between gap-3 transition">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-700 truncate">{item.title}</p>
                    <p className="text-[9px] text-slate-400 font-mono mt-0.5">{item.timestamp}</p>
                  </div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1.5 bg-white text-indigo-600 rounded-lg border border-slate-200 hover:border-indigo-300 shadow-xxs transition shrink-0"
                    title="Abrir en Google Docs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 text-center text-slate-400">
              <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-[10px] leading-relaxed">No se registran actas creadas por este operador.</p>
            </div>
          )}
        </div>

      </div>

      {/* RIGHT AREA: creation flow controls (col-span-7) */}
      <div className="lg:col-span-7 space-y-8">
        
        {/* Module 1: Google Docs Report Builder */}
        <div className="bg-white rounded-3xl border border-slate-150 p-6 md:p-8 shadow-xxs space-y-6">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-slate-800">Generar Acta Oficial en Google Docs</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Generar un acta formal, limpia y firmada digitalmente con un click en la nube</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="doc-title-input" className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-450 mb-1.5">
                Título del Acta Oficial
              </label>
              <input
                id="doc-title-input"
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Ingrese título de la minuta..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-hidden focus:border-indigo-600 font-bold bg-[#fcfdfe]"
              />
            </div>

            <div>
              <label htmlFor="doc-obs-textarea" className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-450 mb-1.5">
                Observaciones y Novedades del Proceso
              </label>
              <textarea
                id="doc-obs-textarea"
                rows={4}
                value={docObservations}
                onChange={(e) => setDocObservations(e.target.value)}
                placeholder="Escriba aquí los acontecimientos o detalles importantes reportados durante la jornada electoral en esta JRV..."
                className="w-full p-4 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-hidden focus:border-indigo-600 leading-relaxed bg-[#fcfdfe]"
              />
            </div>

            <button
              onClick={handleCreateDocument}
              disabled={isCreatingDoc || loading}
              className={`w-full flex items-center justify-center gap-2 p-3 font-extrabold text-xs rounded-xl shadow-xs transition cursor-pointer ${
                isCreatingDoc 
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              }`}
            >
              {isCreatingDoc ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creando Documento en Google Docs...</span>
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4" />
                  <span>Crear Documento en Google Docs</span>
                </>
              )}
            </button>

            {generatedDoc && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 bg-emerald-50 rounded-2xl border border-emerald-150 flex items-center justify-between gap-4"
              >
                <div>
                  <h5 className="font-extrabold text-emerald-800 text-xs">¡Documento Creado Exitosamente!</h5>
                  <p className="text-[10px] text-emerald-600 mt-0.5 truncate max-w-[280px] md:max-w-md font-medium">{generatedDoc.title}</p>
                </div>
                <a
                  href={generatedDoc.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 select-none text-white font-extrabold text-[10px] rounded-lg shadow-xxs transition flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  Abrir G-Doc
                  <ExternalLink className="w-3 h-3" />
                </a>
              </motion.div>
            )}
          </div>
        </div>

        {/* Module 2: Gmail Report Sender */}
        <div className="bg-white rounded-3xl border border-slate-150 p-6 md:p-8 shadow-xxs space-y-6">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-slate-800">Enviar Reporte Oficial por Gmail</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Notificar un resumen completo del escrutinio vía correo de forma directa y auditable</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="gmail-to-input" className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-450 mb-1.5">
                Destinatario (Email de Control)
              </label>
              <input
                id="gmail-to-input"
                type="email"
                value={emailRecipient}
                onChange={(e) => setEmailRecipient(e.target.value)}
                placeholder="Ingresar correo electrónico..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-hidden focus:border-indigo-600 font-bold bg-[#fcfdfe]"
              />
            </div>

            <div>
              <label htmlFor="gmail-subject-input" className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-450 mb-1.5">
                Asunto del Mensaje
              </label>
              <input
                id="gmail-subject-input"
                type="text"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                placeholder="Asunto del correo electrónico..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-hidden focus:border-indigo-600 font-bold bg-[#fcfdfe]"
              />
            </div>

            <div>
              <label htmlFor="gmail-custom-textarea" className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-450 mb-1.5">
                Mensaje personalizado o Notas en el correo
              </label>
              <textarea
                id="gmail-custom-textarea"
                rows={3}
                value={emailCustomMessage}
                onChange={(e) => setEmailCustomMessage(e.target.value)}
                placeholder="Escriba algún comentario que se adjuntará de forma destacada en el cuerpo del correo..."
                className="w-full p-4 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-hidden focus:border-indigo-600 leading-relaxed bg-[#fcfdfe]"
              />
            </div>

            <button
              onClick={handleSendEmail}
              disabled={isSendingEmail || loading}
              className={`w-full flex items-center justify-center gap-2 p-3 font-extrabold text-xs rounded-xl shadow-xs transition cursor-pointer ${
                isSendingEmail 
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {isSendingEmail ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enviando Correo Oficial por Gmail...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Enviar Auditoría por Gmail</span>
                </>
              )}
            </button>

            {emailSuccess && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-3 bg-emerald-50 rounded-xl border border-emerald-150 flex items-center gap-2.5 text-emerald-800 text-xs font-semibold"
              >
                <Check className="w-4 h-4 bg-emerald-650 text-white rounded-full p-0.5 shrink-0" />
                <span>¡Excelente! Correo electrónico enviado exitosamente.</span>
              </motion.div>
            )}
          </div>
        </div>

      </div>

    </div>
  );
}
