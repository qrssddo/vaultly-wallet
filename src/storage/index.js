// Satu record: ciphertext + metadata publik. Tidak ada plaintext dan tidak ada logging.
import * as SecureStore from 'expo-secure-store';
const KEY = 'sisihin.vault.v1';
const OPT = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export const saveVault = vault => SecureStore.setItemAsync(KEY, JSON.stringify(vault), OPT);
export const loadVault = async () => {
  const raw = await SecureStore.getItemAsync(KEY, OPT);
  return raw ? JSON.parse(raw) : null;
};
export const deleteVault = () => SecureStore.deleteItemAsync(KEY, OPT);
