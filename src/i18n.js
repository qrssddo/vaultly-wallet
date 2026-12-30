import id from './i18n.id.json';

const PATTERNS = [
  [/^Send (\w+)$/, 'Kirim $1'],
  [/^(.+) only$/, 'Khusus $1'],
  [/^Step (\d) of 2$/, 'Langkah $1 dari 2'],
  [/^Word #(\d+)$/, 'Kata ke-$1'],
  [/^Password \(min\. (\d+)\)$/, 'Password (min. $1)'],
  [/^Password must be at least (\d+) characters\.$/, 'Password minimal $1 karakter.'],
  [/^Only send (.+) testnet assets to this address\.$/, 'Kirim hanya aset testnet $1 ke alamat ini.'],
  [/^(.+) sent$/, '$1 terkirim'],
  [/^(.+) received$/, '$1 diterima'],
  [/^(.+) awaiting confirmation$/, '$1 menunggu konfirmasi'],
  [/^(.+) failed to send$/, '$1 gagal dikirim'],
  [/^(.+) was replaced$/, '$1 sudah diganti'],
  [/^Received (0x.+)$/, 'Terima dari $1'],
  [/^Sent (0x.+)$/, 'Kirim ke $1'],
  [/^From (.+)$/, 'Dari $1'],
  [/^To (.+)$/, 'Ke $1'],
  [/^Received (.+)$/, 'Diterima $1'],
  [/^Sent (.+)$/, 'Dikirim $1'],
  [/^Tokens (\d+)$/, 'Token $1'],
  [/^Saved\. Latency (\d+) ms\.$/, 'Tersimpan. Latensi $1 ms.'],
  [/^Remove (.+)$/, 'Hapus $1'],
  [/^Delete (.+)$/, 'Hapus $1'],
  [/^Edit (.+)$/, 'Ubah $1'],
  [/^Wrap (.+) to WETH$/, 'Wrap $1 ke WETH'],
  [/^Unwrap WETH to (.+)$/, 'Unwrap WETH ke $1'],
  [/^Insufficient (.+) balance\.$/, 'Saldo $1 tidak cukup.'],
  [/^MAX: (.+)$/, 'MAKS: $1'],
  [/^BALANCE: (.+)$/, 'SALDO: $1'],
  [/^1:1 DIRECT WRAP\/UNWRAP ON CHAIN (\d*)$/, 'WRAP/UNWRAP LANGSUNG 1:1 DI CHAIN $1'],
  [/^Use to receive tokens on the (.+) network only\.$/, 'Gunakan hanya untuk menerima token di jaringan $1.'],
  [/^Wrong network endpoint \(chainId (\d+), expected (\d+)\)\.$/, 'Endpoint salah jaringan (chainId $1, seharusnya $2).'],
  [/^This request is for chain (\d+), but the active network is (\d+)\. Cross-chain transfers are not supported\.$/, 'Permintaan ini untuk chain $1, sedangkan jaringan aktif $2. Transfer lintas jaringan tidak didukung.'],
];

let lang = 'id';

export const setLang = value => {
  if (value === 'id' || value === 'en') lang = value;
};

export const getLang = () => lang;

export const tr = text => {
  if (lang !== 'id' || typeof text !== 'string') return text;
  if (Object.prototype.hasOwnProperty.call(id, text)) return id[text];
  const found = PATTERNS.find(([re]) => re.test(text));
  return found ? text.replace(...found) : text;
};