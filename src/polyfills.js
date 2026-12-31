import { getRandomValues } from 'expo-crypto';

if (!globalThis.crypto) globalThis.crypto = {};
if (!globalThis.crypto.getRandomValues) globalThis.crypto.getRandomValues = getRandomValues;
