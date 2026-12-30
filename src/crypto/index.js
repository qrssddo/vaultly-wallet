import * as Crypto from 'expo-crypto';
import { entropyToMnemonic, mnemonicToSeed, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { HDKey } from '@scure/bip32';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { gcm } from '@noble/ciphers/aes.js';
import { publicKeyToAddress, serializeTransaction, keccak256 } from 'viem/utils';
import { isTestnet } from '../rpc/testnets';
import { saveVault, loadVault, deleteVault } from '../storage';

const PATH = "m/44'/60'/0'/0/";
const KDF = { N: 2 ** 10, r: 8, p: 1, dkLen: 32 };
export const MIN_PASSWORD = 6;
export const passwordProblem = password =>
  password.length < MIN_PASSWORD ? `Password must be at least ${MIN_PASSWORD} characters.` : null;

let epoch = 0; 
let sessionPassword = null; 

const random = n => Crypto.getRandomValues(new Uint8Array(n));
const live = new Set(); 
const track = b => { live.add(b); return b; };
const wipe = (...list) => list.forEach(b => { if (b) { b.fill(0); live.delete(b); } });

let seedCacheEpoch = -1;
const seedCache = new Map();
const clearSeedCache = () => {
  for (const buf of seedCache.values()) wipe(buf);
  seedCache.clear();
};

const aad = vault =>
  utf8ToBytes(vault.v === 1 ? 'sisihin:v1:' + vault.address : 'vaultly:v2:' + JSON.stringify(vault.accounts));
const listOf = vault =>
  vault.v === 1 ? [{ type: 'hd', index: 0, address: vault.address }] : vault.accounts;
const addressOf = privateKey =>
  publicKeyToAddress('0x' + bytesToHex(secp256k1.getPublicKey(privateKey, false)));

const deriveKey = async (password, salt) => {
  const bytes = track(utf8ToBytes(password.normalize('NFKC')));
  try {
    return track(await scryptAsync(bytes, salt, KDF));
  } finally {
    wipe(bytes);
  }
};

const normalize = phrase => phrase.trim().toLowerCase().split(/\s+/).join(' ');

async function getSeed(mnemonic) {
  const norm = normalize(mnemonic);
  if (seedCacheEpoch !== epoch) {
    clearSeedCache();
    seedCacheEpoch = epoch;
  }
  const existing = seedCache.get(norm);
  if (existing) return existing;
  const seed = track(await mnemonicToSeed(norm));
  seedCache.set(norm, seed);
  return seed;
}

async function deriveAccount(mnemonic, index = 0) {
  const seed = await getSeed(mnemonic);
  const root = HDKey.fromMasterSeed(seed);
  const child = root.derive(PATH + index);
  const privateKey = track(child.privateKey.slice());
  root.wipePrivateData();
  child.wipePrivateData();
  return { privateKey, address: addressOf(privateKey) };
}

export function newMnemonic() {
  const entropy = random(16);
  const words = entropyToMnemonic(entropy, wordlist);
  wipe(entropy);
  return words;
}
export const generateMnemonic = () => newMnemonic();
export const isValidMnemonic = phrase => validateMnemonic(normalize(phrase), wordlist);

export const getSessionPassword = () => sessionPassword;

export async function createWallet(phrase, password) {
  const mnemonic = normalize(phrase);
  if (!validateMnemonic(mnemonic, wordlist)) throw new Error('Invalid seed phrase.');
  if (passwordProblem(password)) throw new Error(passwordProblem(password));
  if (await loadVault()) throw new Error('A vault already exists on this device.');
  const started = epoch;
  const { privateKey, address } = await deriveAccount(mnemonic);
  wipe(privateKey);
  const vault = { v: 1, address };
  const ok = await seal(vault, utf8ToBytes(mnemonic), password, started);
  if (!ok) return null;
  if (started === epoch) sessionPassword = password;
  return { accounts: listOf(vault) };
}

async function seal(vault, plain, password, started) {
  track(plain);
  const salt = random(16), iv = random(12);
  let key;
  try {
    key = await deriveKey(password, salt);
    if (started !== epoch) return false; 
    const ct = gcm(key, iv, aad(vault)).encrypt(plain);
    if (started !== epoch) return false;
    await saveVault({ ...vault, salt: bytesToHex(salt), iv: bytesToHex(iv), ct: bytesToHex(ct) });
    return true;
  } finally {
    wipe(key, plain);
  }
}

async function withVault(password, fn) {
  const started = epoch;
  const vault = await loadVault();
  if (!vault || (vault.v !== 1 && vault.v !== 2)) throw new Error('Vault not found or unknown version.');
  let key, plain;
  try {
    key = await deriveKey(password, hexToBytes(vault.salt));
    if (started !== epoch) return null;
    try {
      plain = track(gcm(key, hexToBytes(vault.iv), aad(vault)).decrypt(hexToBytes(vault.ct)));
    } catch {
      throw new Error('Wrong password or damaged vault.');
    }
    const text = new TextDecoder().decode(plain);
    const rawData = vault.v === 1 ? { m: text, keys: [] } : JSON.parse(text);
    const data = {
      m: rawData.m,
      keys: Array.isArray(rawData.keys) ? rawData.keys : [],
      seeds: Array.isArray(rawData.seeds) ? rawData.seeds : [],
    };
    return started === epoch ? await fn({ vault, data, plain, accounts: listOf(vault), started }) : null;
  } finally {
    wipe(key, plain);
  }
}

export const unlock = async password => {
  const started = epoch;
  const res = await withVault(password, ({ accounts }) => ({ accounts }));
  if (res && started === epoch) sessionPassword = password;
  return res;
};

export const revealPhrase = password => withVault(password, ({ data }) => data.m);

export const exportPrivateKey = async (targetAddress, password) => {
  const effectivePassword = password || sessionPassword;
  if (!effectivePassword) throw new Error('Vault password required to reveal private key.');
  const res = await withVault(effectivePassword, async ({ data, accounts }) => {
    const account = accounts.find(
      a => String(a.address).toLowerCase() === String(targetAddress || '').toLowerCase()
    );
    if (!account) throw new Error('Account not found in vault.');
    let privateKey;
    if (account.type === 'key') {
      const hex = data.keys[account.index];
      if (!hex) throw new Error('Private key not found for this account.');
      return '0x' + String(hex).replace(/^0x/, '');
    }
    if (account.type === 'seed') {
      const phrase = data.seeds[account.seedId];
      if (!phrase) throw new Error('Seed phrase not found for this account.');
      privateKey = (await deriveAccount(phrase, account.index ?? 0)).privateKey;
    } else {
      privateKey = (await deriveAccount(data.m, account.index ?? 0)).privateKey;
    }
    try {
      return '0x' + bytesToHex(privateKey);
    } finally {
      wipe(privateKey);
    }
  });
  if (!res) throw new Error('Vault locked while revealing private key.');
  return res;
};

export async function changePassword(current, next) {
  if (passwordProblem(next)) throw new Error(passwordProblem(next));
  const started = epoch;
  const res = await withVault(current, async ({ vault, plain }) => {
    const { salt, iv, ct, ...meta } = vault;
    return (await seal(meta, track(plain.slice()), next, started)) || null;
  });
  if (res && started === epoch) sessionPassword = next;
  return res;
}

const append = async (data, accounts, account, password, started) => {
  const list = [...accounts, account];
  return (await seal({ v: 2, accounts: list }, utf8ToBytes(JSON.stringify(data)), password, started))
    ? { accounts: list, added: account.address, active: account.address }
    : null;
};

export const createSeedAccount = password =>
  withVault(password || sessionPassword || '', async ({ data, accounts, started }) => {
    const phrase = newMnemonic();
    const { privateKey, address } = await deriveAccount(phrase, 0);
    wipe(privateKey);
    if (accounts.some(a => a.address === address)) throw new Error('Generated account already exists in this vault.');
    const seeds = [...data.seeds, phrase];
    const seedId = seeds.length - 1;
    return append(
      { ...data, seeds },
      accounts,
      { type: 'seed', seedId, index: 0, address },
      password || sessionPassword,
      started
    );
  });

export const commitSeedAccount = (password, phraseInput) =>
  withVault(password || sessionPassword || '', async ({ data, accounts, started }) => {
    const phrase = normalize(phraseInput);
    if (!validateMnemonic(phrase, wordlist)) throw new Error('Invalid seed phrase.');
    const { privateKey, address } = await deriveAccount(phrase, 0);
    wipe(privateKey);
    if (accounts.some(a => a.address === address)) throw new Error('This account is already in the wallet.');
    const seeds = [...data.seeds, phrase];
    const seedId = seeds.length - 1;
    return append(
      { ...data, seeds },
      accounts,
      { type: 'seed', seedId, index: 0, address },
      password || sessionPassword,
      started
    );
  });

export const importSeedAccount = (password, phraseInput) =>
  withVault(password || sessionPassword || '', async ({ data, accounts, started }) => {
    const phrase = normalize(phraseInput);
    if (!validateMnemonic(phrase, wordlist)) throw new Error('Invalid seed phrase.');
    const { privateKey, address } = await deriveAccount(phrase, 0);
    wipe(privateKey);
    if (accounts.some(a => a.address === address)) throw new Error('This account is already in the wallet.');
    const seeds = [...data.seeds, phrase];
    const seedId = seeds.length - 1;
    return append(
      { ...data, seeds },
      accounts,
      { type: 'seed', seedId, index: 0, address },
      password || sessionPassword,
      started
    );
  });

export const importMnemonic = (password, phraseInput) => importSeedAccount(password, phraseInput);

export const addAccount = password =>
  withVault(password || sessionPassword || '', async ({ data, accounts, started }) => {
    let index = Math.max(-1, ...accounts.filter(a => a.type === 'hd').map(a => a.index));
    let next;
    do {
      next = await deriveAccount(data.m, ++index);
      wipe(next.privateKey);
    } while (accounts.some(a => a.address === next.address));
    return append(data, accounts, { type: 'hd', index, address: next.address }, password || sessionPassword, started);
  });

export async function importAccount(password, input) {
  const hex = input.trim().replace(/^0x/, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error('Invalid private key.');
  const privateKey = hexToBytes(hex);
  let address;
  try {
    address = addressOf(privateKey);
  } catch {
    throw new Error('Invalid private key.');
  } finally {
    wipe(privateKey);
  }
  const effectivePassword = password || sessionPassword || '';
  return withVault(effectivePassword, ({ data, accounts, started }) => {
    if (accounts.some(a => a.address === address)) throw new Error('This account is already in the wallet.');
    const keys = [...data.keys, hex];
    return append({ ...data, keys }, accounts, { type: 'key', index: keys.length - 1, address }, effectivePassword, started);
  });
}

export const removeAccount = (password, targetAddress) =>
  withVault(password || sessionPassword || '', async ({ data, accounts, started }) => {
    if (accounts.length <= 1) throw new Error('Cannot remove the last account.');
    const idx = accounts.findIndex(a => a.address === targetAddress);
    if (idx === -1) throw new Error('Account not found.');
    const target = accounts[idx];
    const nextData = { ...data, keys: [...data.keys], seeds: [...data.seeds] };
    if (target.type === 'key') {
      nextData.keys.splice(target.index, 1);
    }
    const remaining = accounts
      .filter(a => a.address !== targetAddress)
      .map(a => {
        if (a.type === 'key' && target.type === 'key' && a.index > target.index) {
          return { ...a, index: a.index - 1 };
        }
        return a;
      });
    const nextActive = remaining[0].address;
    const ok = await seal(
      { v: 2, accounts: remaining },
      utf8ToBytes(JSON.stringify(nextData)),
      password || sessionPassword,
      started
    );
    return ok ? { accounts: remaining, active: nextActive, added: nextActive } : null;
  });

export const signTransaction = (password, { from, ...tx }) =>
  withVault(password || sessionPassword || '', async ({ data, accounts, started }) => {
    if (!isTestnet(tx.chainId)) throw new Error('This chain is not allowed for signing.');
    const account = accounts.find(a => a.address === from);
    if (!account) throw new Error('Sender address does not match the vault.');
    let privateKey;
    if (account.type === 'key') {
      privateKey = track(hexToBytes(data.keys[account.index]));
    } else if (account.type === 'seed') {
      const phrase = data.seeds[account.seedId];
      if (!phrase) throw new Error('Seed phrase not found for this account.');
      privateKey = (await deriveAccount(phrase, account.index ?? 0)).privateKey;
    } else {
      privateKey = (await deriveAccount(data.m, account.index)).privateKey;
    }
    try {
      if (started !== epoch) return null;
      if (addressOf(privateKey) !== from) throw new Error('Sender address does not match the vault.');
      const digest = hexToBytes(keccak256(serializeTransaction(tx)).slice(2));
      const sig = secp256k1.sign(digest, privateKey, { prehash: false, format: 'recovered' });
      return serializeTransaction(tx, {
        yParity: sig[0],
        r: '0x' + bytesToHex(sig.slice(1, 33)),
        s: '0x' + bytesToHex(sig.slice(33)),
      });
    } finally {
      wipe(privateKey);
    }
  });

export const signTransactionSession = tx => signTransaction(sessionPassword || '', tx);

export function lock() {
  epoch++;
  sessionPassword = null;
  clearSeedCache();
  live.forEach(b => b.fill(0));
  live.clear();
}
export const hasWallet = async () => Boolean(await loadVault());
export async function resetWallet() {
  lock();
  await deleteVault();
}