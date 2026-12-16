import { firebaseConfig } from '../config.js';
import { mockBackend } from './mock.js';

export let backend = mockBackend;

export async function initBackend() {
  if (firebaseConfig.apiKey) {
    const { createFirebaseBackend } = await import('./firebase.js');
    backend = await createFirebaseBackend(firebaseConfig);
  }
  return backend;
}
