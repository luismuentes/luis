/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface RegistrarData {
  cedula: string;
  nombres: string;
  telefono: string;
  parroquia: string;
  canton: string;
  codigoSecreto: string;
  fotoUrl?: string;
  fechaRegistro?: string;
}

export type JRVRole =
  | 'Miembro JRV'
  | 'Factor 5'
  | 'Factor 10'
  | 'Director Parroquial'
  | 'Director Cantonal'
  | 'Director Provincial'
  | 'Recolector de Actas'
  | 'Alimentos';

export interface JRVMember {
  cedula: string;
  nombres: string;
  telefono: string;
  parroquia: string;
  canton: string;
  recintoElectoral: string;
  mesaElectoral: string;
  cargo: JRVRole;
  fotoUrl?: string;
  fechaRegistro?: string;
}

export type CandidateType =
  | 'Prefecto'
  | 'Alcalde'
  | 'Concejal'
  | 'Presidente'
  | 'Junta Parroquial';

export interface VoteRecord {
  recintoElectoral: string;
  mesaElectoral: string;
  candidato: CandidateType;
  cantidadVotos: number;
  fechaRegistro?: string;
}

export interface GoogleConfig {
  spreadsheetId: string;
  driveFolderId: string;
}
