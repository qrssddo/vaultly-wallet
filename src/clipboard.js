// Salinan sensitif dikosongkan setelah 60 detik atau saat aplikasi aktif kembali
import { AppState } from 'react-native';
import * as Clipboard from 'expo-clipboard';
let timer, sub;
const clear = () => { clearTimeout(timer); sub?.remove(); sub = null; Clipboard.setStringAsync('').catch(()=>{}); };
export async function copySensitive(text) {
  clearTimeout(timer); sub?.remove();
  await Clipboard.setStringAsync(text);
  timer = setTimeout(clear,60000);
  sub = AppState.addEventListener('change',state=>{ if (state==='active') clear(); });
}
