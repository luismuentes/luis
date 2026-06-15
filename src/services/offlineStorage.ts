/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { JRVMember, VoteRecord } from '../types';

export interface PendingMember {
  id?: number;
  member: JRVMember;
  photoBlob: Blob | null;
  photoMimeType?: string;
  error?: string;
  attempts?: number;
}

export interface PendingVote {
  id?: number;
  vote: VoteRecord;
  error?: string;
  attempts?: number;
}

export interface PendingScan {
  id?: number;
  recintoElectoral: string;
  mesaElectoral: string;
  fileName: string;
  blob: Blob;
  timestamp: string;
  error?: string;
  attempts?: number;
}

const DB_NAME = 'ControlElectoralOfflineDB';
const DB_VERSION = 2;

/**
 * Opens and initializes the IndexedDB database.
 */
export function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      console.error('Error opening IndexedDB database:', request.error);
      reject(request.error);
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = (event: any) => {
      const db = event.target.result as IDBDatabase;

      // Object store for Offline JRV Members
      if (!db.objectStoreNames.contains('pendingMembers')) {
        db.createObjectStore('pendingMembers', { keyPath: 'id', autoIncrement: true });
      }

      // Object store for Offline Vote Records
      if (!db.objectStoreNames.contains('pendingVotes')) {
        db.createObjectStore('pendingVotes', { keyPath: 'id', autoIncrement: true });
      }

      // Object store for Offline Act Scans (photo blobs)
      if (!db.objectStoreNames.contains('pendingScans')) {
        db.createObjectStore('pendingScans', { keyPath: 'id', autoIncrement: true });
      }
    };
  });
}

/**
 * Queues a new JRV Member to be registered when connection is available.
 */
export async function queueMember(member: JRVMember, photoBlob: Blob | null, mimeType: string = 'image/jpeg'): Promise<number> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingMembers', 'readwrite');
    const store = tx.objectStore('pendingMembers');
    const item: PendingMember = {
      member,
      photoBlob,
      photoMimeType: mimeType,
      attempts: 0
    };
    const req = store.add(item);
    req.onsuccess = () => resolve(req.result as number);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Retrieves all queued JRV Members.
 */
export async function getPendingMembers(): Promise<PendingMember[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingMembers', 'readonly');
    const store = tx.objectStore('pendingMembers');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Removes a JRV Member from the pending queue.
 */
export async function deletePendingMember(id: number): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingMembers', 'readwrite');
    const store = tx.objectStore('pendingMembers');
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/**
 * Update error or status on a pending member
 */
export async function updatePendingMember(item: PendingMember): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingMembers', 'readwrite');
    const store = tx.objectStore('pendingMembers');
    const req = store.put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/**
 * Queues a Vote Record to be registered offline.
 */
export async function queueVote(vote: VoteRecord): Promise<number> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingVotes', 'readwrite');
    const store = tx.objectStore('pendingVotes');
    const item: PendingVote = {
      vote,
      attempts: 0
    };
    const req = store.add(item);
    req.onsuccess = () => resolve(req.result as number);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Retrieves all queued Vote Records.
 */
export async function getPendingVotes(): Promise<PendingVote[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingVotes', 'readonly');
    const store = tx.objectStore('pendingVotes');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Removes a Vote Record from the pending queue.
 */
export async function deletePendingVote(id: number): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingVotes', 'readwrite');
    const store = tx.objectStore('pendingVotes');
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/**
 * Update error or status on a pending vote
 */
export async function updatePendingVote(item: PendingVote): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingVotes', 'readwrite');
    const store = tx.objectStore('pendingVotes');
    const req = store.put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/**
 * Queues an Act Scan photograph to be uploaded when online.
 */
export async function queueScan(recintoElectoral: string, mesaElectoral: string, fileName: string, blob: Blob): Promise<number> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingScans', 'readwrite');
    const store = tx.objectStore('pendingScans');
    const item: PendingScan = {
      recintoElectoral,
      mesaElectoral,
      fileName,
      blob,
      timestamp: new Date().toLocaleString(),
      attempts: 0
    };
    const req = store.add(item);
    req.onsuccess = () => resolve(req.result as number);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Retrieves all queued Act Scans.
 */
export async function getPendingScans(): Promise<PendingScan[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingScans', 'readonly');
    const store = tx.objectStore('pendingScans');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Removes an Act Scan from the pending queue.
 */
export async function deletePendingScan(id: number): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingScans', 'readwrite');
    const store = tx.objectStore('pendingScans');
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/**
 * Update error or status on a pending scan
 */
export async function updatePendingScan(item: PendingScan): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingScans', 'readwrite');
    const store = tx.objectStore('pendingScans');
    const req = store.put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/**
 * Counts all pending items in IndexedDB.
 */
export async function countPendingItems(): Promise<{
  members: number;
  votes: number;
  scans: number;
  total: number;
}> {
  try {
    const members = await getPendingMembers();
    const votes = await getPendingVotes();
    const scans = await getPendingScans();
    return {
      members: members.length,
      votes: votes.length,
      scans: scans.length,
      total: members.length + votes.length + scans.length
    };
  } catch (error) {
    console.error('Error counting pending items:', error);
    return { members: 0, votes: 0, scans: 0, total: 0 };
  }
}
