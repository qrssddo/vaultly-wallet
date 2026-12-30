// Harus diimpor paling awal: @noble membaca globalThis.crypto saat modulnya dimuat
import { getRandomValues } from 'expo-crypto';

if (!globalThis.crypto) globalThis.crypto = {};
if (!globalThis.crypto.getRandomValues) globalThis.crypto.getRandomValues = getRandomValues;
