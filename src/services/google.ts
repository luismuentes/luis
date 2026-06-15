/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signOut,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { JRVMember, VoteRecord } from '../types';

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Configure Google OAuth Provider with Sheets, Drive, Docs & Gmail scopes
const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.addScope('https://www.googleapis.com/auth/drive.file');
provider.addScope('https://www.googleapis.com/auth/documents');
provider.addScope('https://www.googleapis.com/auth/gmail.send');

// Standard configurations requested
export const SPREADSHEET_ID = '1EboyPxK3BKuL7xWdzVl4Re-iF2w3EgFv9zgXHe3N2LU';
export const DRIVE_FOLDER_ID = '1PgEhT9mla8mDTWERSfxtndwV86porvfD';

let isSigningIn = false;
let cachedAccessToken: string | null = null;

// Auth State Subscriber
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else {
        // If logged in, but token not cached yet, we might need a re-auth or wait.
        // For a seamless UX in our SPA, we can trigger googleSignIn if missing, 
        // but it is safer to let the user click sign-in to get the fresh token popup.
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Start Google sign-in popup flow
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('No se pudo obtener el token de acceso de Google Auth.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('Error al iniciar sesión con Google:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

// Sign out from the application
export const logout = async () => {
  await signOut(auth);
  cachedAccessToken = null;
};

// Retrieve token
export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

// Set token directly (e.g. if we store/retrieve temporarily)
export const setAccessToken = (token: string) => {
  cachedAccessToken = token;
};

/**
 * Ensures that the required sheets/tabs exist in Google Sheets.
 * If not, creates them with proper headers.
 */
export const ensureSpreadsheetInitialized = async (token: string): Promise<void> => {
  try {
    // 1. Get metadata of spreadsheet
    const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      throw new Error(`No se pudo leer la hoja de cálculo. Código: ${response.status}`);
    }

    const data = await response.json();
    const existingSheetTitles: string[] = (data.sheets || []).map(
      (s: any) => s.properties?.title
    );

    const hasMembersSheet = existingSheetTitles.includes('Miembros JRV');
    const hasVotesSheet = existingSheetTitles.includes('Votos');

    const requests: any[] = [];

    if (!hasMembersSheet) {
      requests.push({
        addSheet: {
          properties: { title: 'Miembros JRV' },
        },
      });
    }

    if (!hasVotesSheet) {
      requests.push({
        addSheet: {
          properties: { title: 'Votos' },
        },
      });
    }

    // 2. Add missing sheets
    if (requests.length > 0) {
      const batchUpdateRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ requests }),
        }
      );

      if (!batchUpdateRes.ok) {
        throw new Error('No se pudo crear las pestañas de soporte en Google Sheets.');
      }
    }

    // 3. Write headers for newly created tabs or check/populate them
    if (!hasMembersSheet) {
      const headers = [
        'Cédula',
        'Nombres y Apellidos',
        'Teléfono',
        'Parroquia',
        'Cantón',
        'Recinto Electoral',
        'Mesa Electoral',
        'Cargo',
        'Foto URL',
        'Fecha Registro',
      ];
      await writeHeaders(token, 'Miembros JRV', headers);
    }

    if (!hasVotesSheet) {
      const headers = [
        'Recinto Electoral',
        'Número de Mesa',
        'Candidato',
        'Cantidad de Votos',
        'Fecha Registro',
      ];
      await writeHeaders(token, 'Votos', headers);
    }
  } catch (error: any) {
    const isAuthError = error?.message?.includes('401') || error?.message?.includes('403');
    if (isAuthError) {
      console.warn('Authentication/Authorization warning:', error.message);
    } else {
      console.error('Error initializing spreadsheet structure:', error);
    }
    throw error;
  }
};

const writeHeaders = async (token: string, tabName: string, headers: string[]) => {
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodeURIComponent(
      tabName + '!A1:J1'
    )}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: [headers],
      }),
    }
  );
};

/**
 * Appends a single JRV Member row to Google Sheets
 */
export const appendJRVMember = async (token: string, member: JRVMember): Promise<boolean> => {
  try {
    const row = [
      member.cedula,
      member.nombres,
      member.telefono,
      member.parroquia,
      member.canton,
      member.recintoElectoral,
      member.mesaElectoral,
      member.cargo,
      member.fotoUrl || '',
      member.fechaRegistro || new Date().toLocaleString(),
    ];

    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodeURIComponent(
        'Miembros JRV!A:J'
      )}:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          values: [row],
        }),
      }
    );

    return response.ok;
  } catch (error) {
    console.error('Error appending JRV member:', error);
    return false;
  }
};

/**
 * Appends multiple JRV Member rows in bulk (Excel upload)
 */
export const appendJRVMemberBulk = async (
  token: string,
  members: JRVMember[]
): Promise<{ success: boolean; count: number }> => {
  try {
    const rows = members.map((member) => [
      member.cedula,
      member.nombres,
      member.telefono,
      member.parroquia,
      member.canton,
      member.recintoElectoral,
      member.mesaElectoral,
      member.cargo,
      member.fotoUrl || '',
      member.fechaRegistro || new Date().toLocaleString(),
    ]);

    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodeURIComponent(
        'Miembros JRV!A:J'
      )}:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          values: rows,
        }),
      }
    );

    return { success: response.ok, count: response.ok ? members.length : 0 };
  } catch (error) {
    console.error('Error appending bulk JRV members:', error);
    return { success: false, count: 0 };
  }
};

/**
 * Appends a vote record to Google Sheets
 */
export const appendVoteRecord = async (token: string, vote: VoteRecord): Promise<boolean> => {
  try {
    const row = [
      vote.recintoElectoral,
      vote.mesaElectoral,
      vote.candidato,
      vote.cantidadVotos,
      vote.fechaRegistro || new Date().toLocaleString(),
    ];

    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodeURIComponent(
        'Votos!A:E'
      )}:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          values: [row],
        }),
      }
    );

    return response.ok;
  } catch (error) {
    console.error('Error appending vote record:', error);
    return false;
  }
};

/**
 * Uploads a file (blob/file object) directly to the Google Drive folder.
 * 1. Create file space/metadata
 * 2. Upload the raw data
 * 3. Retrieve the web URL
 */
export const uploadFileToDrive = async (
  token: string,
  file: File | Blob,
  fileName: string,
  mimeType: string = 'image/jpeg'
): Promise<string | null> => {
  try {
    // 1. Create metadata file placeholder in target folder
    const metadataRes = await fetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: fileName,
        parents: [DRIVE_FOLDER_ID],
        mimeType: mimeType,
      }),
    });

    if (!metadataRes.ok) {
      const errTxt = await metadataRes.text();
      throw new Error(`Failed to create file metadata: ${errTxt}`);
    }

    const metadata = await metadataRes.json();
    const fileId = metadata.id;

    if (!fileId) {
      throw new Error('Did not receive file ID from Google Drive.');
    }

    // 2. PATCH content using media upload
    const uploadRes = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': mimeType,
        },
        body: file,
      }
    );

    if (!uploadRes.ok) {
      const errTxt = await uploadRes.text();
      throw new Error(`Failed to upload media content: ${errTxt}`);
    }

    // 3. Fetch webViewLink to display/record
    const infoRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?fields=webViewLink,name`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (infoRes.ok) {
      const info = await infoRes.json();
      return info.webViewLink || `https://drive.google.com/open?id=${fileId}`;
    }

    return `https://drive.google.com/open?id=${fileId}`;
  } catch (error) {
    console.error('Error uploadFileToDrive:', error);
    return null;
  }
};

/**
 * Creates a brand new Google Document and populates it with text.
 */
export const createGoogleDoc = async (
  token: string,
  title: string,
  bodyText: string
): Promise<{ documentId: string; documentUrl: string } | null> => {
  try {
    // 1. Create document
    const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title }),
    });

    if (!createRes.ok) {
      const errTxt = await createRes.text();
      throw new Error(`Failed to create Google Doc: ${errTxt}`);
    }

    const doc = await createRes.json();
    const docId = doc.documentId;

    // 2. Insert content
    const updateRes = await fetch(`https://docs.googleapis.com/v1/documents/${docId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              text: bodyText,
              location: { index: 1 },
            },
          },
        ],
      }),
    });

    if (!updateRes.ok) {
      const errTxt = await updateRes.text();
      throw new Error(`Failed to insert text in Google Doc: ${errTxt}`);
    }

    return {
      documentId: docId,
      documentUrl: `https://docs.google.com/document/d/${docId}/edit`,
    };
  } catch (error) {
    console.error('Error creating Google Doc:', error);
    return null;
  }
};

/**
 * Sends an email on behalf of the user using the Gmail API.
 */
export const sendGmailMessage = async (
  token: string,
  to: string,
  subject: string,
  bodyHtml: string
): Promise<boolean> => {
  try {
    const emailParts = [
      `To: ${to}`,
      `Subject: =?utf-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=utf-8',
      '',
      bodyHtml,
    ];

    const emailStr = emailParts.join('\r\n');
    const encodedEmail = btoa(unescape(encodeURIComponent(emailStr)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        raw: encodedEmail,
      }),
    });

    return response.ok;
  } catch (error) {
    console.error('Error sending Google Mail:', error);
    return false;
  }
};

/**
 * Fetches values from a range in the Google Sheet.
 */
export const getSpreadsheetValues = async (
  token: string,
  range: string
): Promise<any[][] | null> => {
  try {
    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodeURIComponent(range)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (!response.ok) return null;
    const data = await response.json();
    return data.values || [];
  } catch (error) {
    console.error('Error fetching spreadsheet values:', error);
    return null;
  }
};
