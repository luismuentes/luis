/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { 
  getPendingMembers, 
  deletePendingMember, 
  updatePendingMember,
  getPendingVotes, 
  deletePendingVote, 
  updatePendingVote,
  getPendingScans, 
  deletePendingScan,
  updatePendingScan
} from './offlineStorage';
import { 
  appendJRVMember, 
  appendVoteRecord, 
  uploadFileToDrive 
} from './google';

export interface SyncProgressReport {
  membersProcessed: number;
  membersSuccessful: number;
  votesProcessed: number;
  votesSuccessful: number;
  scansProcessed: number;
  scansSuccessful: number;
  errors: string[];
}

/**
 * Syncs all pending offline items to G-Suite.
 * Throws an error if token is not set/expired.
 */
export async function syncAllData(token: string, onUpdate?: (report: SyncProgressReport) => void): Promise<SyncProgressReport> {
  const report: SyncProgressReport = {
    membersProcessed: 0,
    membersSuccessful: 0,
    votesProcessed: 0,
    votesSuccessful: 0,
    scansProcessed: 0,
    scansSuccessful: 0,
    errors: []
  };

  if (!token) {
    throw new Error('No Google authentication token provided for sync.');
  }

  // Helper trigger to notify of intermediate updates
  const notify = () => {
    if (onUpdate) onUpdate({ ...report });
  };

  // 1. Sync Pending Votes (Usually light network impact)
  try {
    const pendingVotes = await getPendingVotes();
    for (const item of pendingVotes) {
      report.votesProcessed++;
      notify();

      try {
        const ok = await appendVoteRecord(token, item.vote);
        if (ok) {
          await deletePendingVote(item.id!);
          report.votesSuccessful++;
        } else {
          item.attempts = (item.attempts || 0) + 1;
          item.error = 'No se recibió confirmación correcta de Google Sheets.';
          await updatePendingVote(item);
          report.errors.push(`Voto Mesa ${item.vote.mesaElectoral}: ${item.error}`);
        }
      } catch (err: any) {
        item.attempts = (item.attempts || 0) + 1;
        item.error = err.message || 'Error de red';
        await updatePendingVote(item);
        report.errors.push(`Voto Mesa ${item.vote.mesaElectoral}: ${item.error}`);
      }
      notify();
    }
  } catch (err: any) {
    report.errors.push(`Error en cola de votos: ${err.message || err}`);
  }

  // 2. Sync Pending JRV Members (May have picture upload, then sheets append)
  try {
    const pendingMembers = await getPendingMembers();
    for (const item of pendingMembers) {
      report.membersProcessed++;
      notify();

      try {
        let finalPhotoUrl = item.member.fotoUrl || '';

        // If had photo blob but still no photo URL, upload to Drive first
        if (item.photoBlob && !finalPhotoUrl) {
          const fileName = `Foto_${item.member.cedula}_${Date.now()}.jpg`;
          const driveUrl = await uploadFileToDrive(token, item.photoBlob, fileName, item.photoMimeType || 'image/jpeg');
          if (driveUrl) {
            finalPhotoUrl = driveUrl;
            item.member.fotoUrl = driveUrl; // Save for intermediate retries
            await updatePendingMember(item);
          } else {
            throw new Error('No se pudo subir la foto de perfil al Google Drive.');
          }
        }

        // Now append the updated member row to Sheets
        const ok = await appendJRVMember(token, item.member);
        if (ok) {
          await deletePendingMember(item.id!);
          report.membersSuccessful++;
        } else {
          item.attempts = (item.attempts || 0) + 1;
          item.error = 'No se pudo escribir el miembro en Google Sheets.';
          await updatePendingMember(item);
          report.errors.push(`Miembro ${item.member.nombres}: ${item.error}`);
        }
      } catch (err: any) {
        item.attempts = (item.attempts || 0) + 1;
        item.error = err.message || 'Error de red';
        await updatePendingMember(item);
        report.errors.push(`Miembro ${item.member.nombres}: ${item.error}`);
      }
      notify();
    }
  } catch (err: any) {
    report.errors.push(`Error en cola de miembros: ${err.message || err}`);
  }

  // 3. Sync Pending Act Scans (Photo upload to Google Drive parent folder)
  try {
    const pendingScans = await getPendingScans();
    for (const item of pendingScans) {
      report.scansProcessed++;
      notify();

      try {
        const driveUrl = await uploadFileToDrive(token, item.blob, item.fileName, 'image/jpeg');
        if (driveUrl) {
          // Success! Save to local sessions history for visibility
          const currentHistoryStr = localStorage.getItem('control_electoral_acts_scans') || '[]';
          let history = [];
          try {
            history = JSON.parse(currentHistoryStr);
          } catch (e) {
            console.error('Error parsing scans history:', e);
          }
          
          const newAct = {
            id: Date.now().toString() + '_' + Math.random().toString(36).substr(2, 4),
            fileName: item.fileName,
            driveUrl: driveUrl,
            timestamp: item.timestamp || new Date().toLocaleString()
          };

          history = [newAct, ...history];
          localStorage.setItem('control_electoral_acts_scans', JSON.stringify(history));

          await deletePendingScan(item.id!);
          report.scansSuccessful++;
        } else {
          item.attempts = (item.attempts || 0) + 1;
          item.error = 'No se pudo cargar el acta en Google Drive parent folder.';
          await updatePendingScan(item);
          report.errors.push(`Acta Mesa ${item.mesaElectoral}: ${item.error}`);
        }
      } catch (err: any) {
        item.attempts = (item.attempts || 0) + 1;
        item.error = err.message || 'Error de red';
        await updatePendingScan(item);
        report.errors.push(`Acta Mesa ${item.mesaElectoral}: ${item.error}`);
      }
      notify();
    }
  } catch (err: any) {
    report.errors.push(`Error en cola de actas: ${err.message || err}`);
  }

  return report;
}
