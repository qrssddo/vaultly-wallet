import './src/polyfills'; // harus tetap di baris pertama
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { ScrollView, Modal, BackHandler, AppState, ActivityIndicator, View, Pressable } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Check, X } from 'lucide-react-native';
import { C, T, R, applySystemFonts } from './src/theme';
import { Text, Tap, Mesh, s } from './src/ui';
import { AccountAvatar, normalizeAvatarInput } from './src/avatar';
import { NETWORKS, PRIMARY, setCustomNetworks } from './src/rpc/networks';
import { hasWallet, lock } from './src/crypto';
import { useChainData } from './src/hooks/useChainData';
import { useHistory } from './src/hooks/useHistory';
import { mergeHistory } from './src/rpc/history';
import { readCache, writeCache, loadRpc, saveRpc, loadNetworks, saveNetworks } from './src/storage/cache';
import { useBalances } from './src/hooks/useBalances';
import { AccountSheet } from './src/screens/Accounts';
import History from './src/screens/History';
import Networks from './src/screens/Networks';
import Settings from './src/screens/Settings';
import Tokens from './src/screens/Tokens';
import Swap from './src/screens/Swap';
import { setLang } from './src/i18n';
import { DEV_TOOLS } from './src/config';
import Tools from './src/screens/Tools';
import { useTransactions } from './src/hooks/useTransactions';
import Onboarding from './src/screens/Onboarding';
import Home from './src/screens/Home';
import Detail from './src/screens/Detail';
import { SendModal } from './src/screens/Modals';
import Receive from './src/screens/Receive';
import { SlideUp } from './src/motion';
import { usePreventScreenCapture } from 'expo-screen-capture';

const NOTICES = {
  pending: 'Transaction pending',
  success: 'Transaction confirmed',
  failed: 'Transaction failed',
  replaced: 'Transaction replaced',
};

const ROW_STYLE = {
  flexDirection: 'row',
  alignItems: 'center',
};

const toChainKey = net => {
  const raw = net?.chainId ?? net?.id;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
};

const Secure = () => {
  usePreventScreenCapture('app');
  return null;
};

function AppShell() {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const [ready, error] = useFonts({
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });
  const [session, setSession] = useState('loading');
  const [network, setNetwork] = useState(NETWORKS[0]);
  const [networkPickerOpen, setNetworkPickerOpen] = useState(false);
  const [modal, setModal] = useState(null);
  const [hash, setHash] = useState(null);
  const [address, setAddress] = useState(null);
  const [custom, setCustomState] = useState({});
  const [contacts, setContactsState] = useState([]);
  const [recentCache, setRecentCache] = useState([]);
  const [page, setPage] = useState(null); // tools | history | networks | settings | tokens | swap
  const [swapOrigin, setSwapOrigin] = useState('home'); // home | tokens
  const [language, setLanguageState] = useState('en');
  const [names, setNames] = useState({});
  const [avatars, setAvatars] = useState({});
  const [accounts, setAccounts] = useState([]);
  const [switching, setSwitching] = useState(false);
  const [extra, setExtraState] = useState([]);
  const [extraVersion, setExtraVersion] = useState(0);
  const [cachedBalances, setCachedBalances] = useState({});
  const [wipeKey, setWipeKey] = useState(0);
  const seen = useRef(new Map());

  const allNetworks = useMemo(() => {
    void extraVersion;
    const map = new Map();
    [...NETWORKS, ...(Array.isArray(extra) ? extra : [])].forEach(n => {
      const key = toChainKey(n) ?? n?.id;
      if (key != null) map.set(key, n);
    });
    return Array.from(map.values());
  }, [extra, extraVersion]);

  const selectNetwork = useCallback(
    next => {
      if (!next) return;
      const nextKey = toChainKey(next);
      const found = allNetworks.find(
        n => n.id === next.id || (nextKey != null && toChainKey(n) === nextKey)
      );
      setNetwork(found ? { ...found, ...next, chain: found.chain || next.chain } : next);
      setNetworkPickerOpen(false);
    },
    [allNetworks]
  );

  const setExtra = async list => {
    const cleanList = Array.isArray(list) ? list : [];
    await saveNetworks(cleanList);
    setCustomNetworks(cleanList);
    setExtraState(cleanList);
    setExtraVersion(v => v + 1);
    setNetwork(current => {
      const currentKey = toChainKey(current);
      const combined = [...NETWORKS, ...cleanList];
      const stillExists = combined.find(
        x => x.id === current?.id || (currentKey != null && toChainKey(x) === currentKey)
      );
      return stillExists ? { ...stillExists, ...current } : NETWORKS[0];
    });
  };

  setLang(language);

  const activeIndex = Math.max(0, accounts.findIndex(a => a.address === address));
  const walletName = names[address] || (accounts.length ? `#${activeIndex + 1}` : '');

  const rename = name => {
    if (!address) return;
    const clean = name.trim();
    if (clean.length < 2) return;
    setNames(n => ({ ...n, [address]: clean }));
    writeCache('name:' + address.toLowerCase(), clean);
  };

  const handleSaveProfile = useCallback((addr, { name, avatar }) => {
    if (!addr) return;
    const key = addr.toLowerCase();
    if (typeof name === 'string') {
      const cleanName = name.trim();
      if (cleanName.length >= 2) {
        setNames(n => ({ ...n, [addr]: cleanName }));
        writeCache('name:' + key, cleanName);
      }
    }
    const cleanAvatar = normalizeAvatarInput(avatar);
    if (cleanAvatar) {
      setAvatars(prev => ({ ...prev, [addr]: cleanAvatar }));
      writeCache('avatar:' + key, cleanAvatar);
    }
  }, []);

  const switchAccount = next => {
    if (!next) return;
    seen.current.clear();
    setSwitching(false);
    setNetworkPickerOpen(false);
    setModal(null);
    setHash(null);
    setAddress(next);
    writeCache('active', next);
  };

  const applyAccounts = (list, next) => {
    setAccounts(list);
    const valid = list.some(a => a.address === next) ? next : list[0]?.address;
    if (valid) switchAccount(valid);
  };

  const setLanguage = value => {
    setLanguageState(value);
    writeCache('language', value);
  };

  useEffect(() => {
    readCache('language').then(v => v === 'id' && setLanguageState('id'));
  }, []);

  useEffect(() => {
    let stale = false;
    Promise.all(
      accounts.map(async x => {
        const k = x.address.toLowerCase();
        const [n, av] = await Promise.all([readCache('name:' + k), readCache('avatar:' + k)]);
        return [x.address, n || '', normalizeAvatarInput(av || '')];
      })
    ).then(list => {
      if (stale) return;
      setNames(Object.fromEntries(list.map(([addr, n]) => [addr, n])));
      setAvatars(Object.fromEntries(list.filter(([, , av]) => !!av).map(([addr, , av]) => [addr, av])));
    });
    return () => {
      stale = true;
    };
  }, [accounts]);

  const session_ = useRef(0);
  const openWallet = async list => {
    const mine = session_.current;
    const saved = await readCache('active');
    const added = await loadNetworks();
    if (mine !== session_.current) return;
    setCustomNetworks(added);
    setExtraState(added);
    setExtraVersion(v => v + 1);
    setAccounts(list);
    setAddress(list.some(x => x.address === saved) ? saved : list[0].address);
    setSession('open');
  };

  const withRpc = useCallback(
    n => {
      const nKey = toChainKey(n);
      const base =
        allNetworks.find(x => x.id === n?.id || (nKey != null && toChainKey(x) === nKey)) ||
        n ||
        NETWORKS[0];
      const merged = { ...base, ...n, chain: n?.chain || base?.chain };
      return DEV_TOOLS && custom[merged.id] ? { ...merged, rpcUrl: custom[merged.id] } : merged;
    },
    [allNetworks, custom]
  );

  const net = useMemo(() => withRpc(network), [network, withRpc]);
  const chain = useChainData(net, address);
  const [expanded, setExpanded] = useState(false);
  const [prefs, setPrefsState] = useState({ pending: true, confirmed: true, replaced: true });
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3200);
    return () => clearTimeout(timer);
  }, [notice]);

  const balanceTargets = useMemo(() => {
    const netKey = toChainKey(net);
    const list = page === 'networks' ? allNetworks : NETWORKS.filter(n => expanded || PRIMARY.includes(n.id));
    return list
      .filter(n => n?.id && n.id !== net.id && (netKey == null || toChainKey(n) !== netKey))
      .map(withRpc);
  }, [page, allNetworks, expanded, net, withRpc]);

  const { values: balanceValues, refresh: refreshBalances } = useBalances(balanceTargets, address);

  const balances = useMemo(() => {
    const map = {};
    allNetworks.forEach(n => {
      const cKey = toChainKey(n);
      const raw = balanceValues?.[n.id] ?? (cKey != null ? balanceValues?.[cKey] : undefined);
      if (raw != null) {
        const entry = {
          id: n.id,
          chainId: n.chainId ?? cKey,
          name: n.name,
          symbol: n.symbol,
          balance: raw,
        };
        if (n.id != null) map[n.id] = entry;
        if (cKey != null) map[String(cKey)] = entry;
      }
    });
    if (address && chain?.data?.balance != null && net?.id != null) {
      const cKey = toChainKey(net);
      const currentEntry = {
        id: net.id,
        chainId: net.chainId ?? cKey,
        name: net.name,
        symbol: net.symbol,
        balance: chain.data.balance,
      };
      map[net.id] = currentEntry;
      if (cKey != null) map[String(cKey)] = currentEntry;
    }
    return map;
  }, [balanceValues, allNetworks, address, chain?.data?.balance, net]);

  useEffect(() => {
    if (!address || !net?.id || chain?.data?.balance == null) return;
    const key = `bal:${net.id}:${address.toLowerCase()}`;
    const serialized = String(chain.data.balance);
    writeCache(key, serialized);
    setCachedBalances(prev => ({
      ...prev,
      [address]: serialized,
      [address.toLowerCase()]: serialized,
    }));
  }, [address, net?.id, chain?.data?.balance]);

  useEffect(() => {
    if (!switching || !accounts.length || !net?.id) return;
    let stale = false;
    Promise.all(
      accounts.map(async a => {
        const v = await readCache(`bal:${net.id}:${a.address.toLowerCase()}`);
        return [a.address, v];
      })
    ).then(entries => {
      if (stale) return;
      const next = {};
      entries.forEach(([addr, val]) => {
        if (val != null) {
          next[addr] = val;
          next[addr.toLowerCase()] = val;
        }
      });
      setCachedBalances(prev => ({ ...next, ...prev }));
    });
    return () => {
      stale = true;
    };
  }, [switching, accounts, net?.id]);

  const accountBalances = useMemo(() => {
    const merged = { ...cachedBalances };
    if (address && chain?.data?.balance != null) {
      merged[address] = chain.data.balance;
      merged[address.toLowerCase()] = chain.data.balance;
    }
    return merged;
  }, [cachedBalances, address, chain?.data?.balance]);

  const setPrefs = value => {
    setPrefsState(value);
    writeCache('notify', value);
  };

  useEffect(() => {
    readCache('notify').then(v => v && setPrefsState(v));
  }, []);

  const wallet = useTransactions(address, id =>
    withRpc(allNetworks.find(n => n.id === id) || NETWORKS.find(n => n.id === id))
  );
  const history = useHistory(net.id, address, chain.data?.balance);

  useEffect(() => {
    readCache('contacts').then(v => v && setContactsState(v));
    Promise.all(NETWORKS.map(async n => [n.id, await loadRpc(n.id).catch(() => null)])).then(list =>
      setCustomState(Object.fromEntries(list.filter(x => x[1])))
    );
  }, []);

  useEffect(() => {
    if (!address || !net?.id) return;
    readCache(`recent:${net.id}:${address.toLowerCase()}`).then(v =>
      setRecentCache(Array.isArray(v) ? v : [])
    );
  }, [address, net?.id]);

  const setContacts = v => {
    setContactsState(v);
    writeCache('contacts', v);
  };

  const setCustom = async (id, url) => {
    await saveRpc(id, url);
    setCustomState(c => ({ ...c, [id]: url }));
  };

  const txs = mergeHistory(
    wallet.txs.filter(t => t.chainId === net.id && t.from === address),
    history.items
  );
  const tx = txs.find(t => t.hash === hash) || (hash ? wallet.txs.find(t => t.hash === hash) : null);

  const recentRecipients = useMemo(() => {
    const combined = [
      ...(Array.isArray(recentCache) ? recentCache : []),
      ...txs
        .filter(t => t?.to && t?.direction !== 'in')
        .map(t => ({ address: t.to, time: Number(t.time || 0) })),
    ];
    const map = new Map();
    combined.forEach(item => {
      const addr = String(item?.address || '').trim();
      if (!addr) return;
      const key = addr.toLowerCase();
      const prev = map.get(key);
      map.set(key, {
        address: addr,
        label: item?.label || prev?.label || '',
        time: Math.max(Number(item?.time || 0), Number(prev?.time || 0)),
      });
    });
    return Array.from(map.values()).sort((a, b) => b.time - a.time).slice(0, 8);
  }, [recentCache, txs]);

  useEffect(() => {
    const mine = new Set(wallet.txs.filter(t => t.from === address).map(t => t.hash));
    [...txs, ...wallet.txs.filter(t => t.chainId !== net.id)]
      .filter(t => mine.has(t.hash))
      .forEach(t => {
        const before = seen.current.get(t.hash);
        seen.current.set(t.hash, t.status);
        if (before === t.status || (before === undefined && !(t.status === 'pending' && Date.now() - t.time < 15000))) return;
        const kind = t.status === 'pending' || t.status === 'replaced' ? t.status : 'confirmed';
        if (prefs[kind]) setNotice(NOTICES[t.status]);
      });
  });

  const settled = txs.filter(t => t.status !== 'pending').length;
  useEffect(() => {
    if (settled) chain.refresh();
  }, [settled]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [hash, page]);

  const lockNow = () => {
    lock();
    wallet.stop();
    seen.current.clear();
    setNotice('');
    setExpanded(false);
    setNetwork(NETWORKS[0]);
    setNetworkPickerOpen(false);
    setModal(null);
    setHash(null);
    setPage(null);
    setSwapOrigin('home');
    setAddress(null);
    setSwitching(false);
    setCachedBalances({});
    setRecentCache([]);
    session_.current++;
    setAccounts([]);
    setAvatars({});
    setWipeKey(k => k + 1);
    setSession(s => (s === 'open' ? 'locked' : s));
  };

  const lockRef = useRef(lockNow);
  lockRef.current = lockNow;

  useEffect(() => {
    hasWallet()
      .then(found => setSession(found ? 'locked' : 'new'))
      .catch(() => setSession('error'));
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background' || state === 'inactive') lockRef.current();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (session !== 'open') return false;
      if (networkPickerOpen) {
        setNetworkPickerOpen(false);
        return true;
      }
      if (switching) {
        setSwitching(false);
        return true;
      }
      if (modal) {
        setModal(null);
        return true;
      }
      if (hash) {
        setHash(null);
        return true;
      }
      if (page === 'swap') {
        setPage(swapOrigin === 'tokens' ? 'tokens' : null);
        return true;
      }
      if (page) {
        setPage(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [session, networkPickerOpen, switching, modal, hash, page, swapOrigin]);

  const closeDetail = useCallback(() => {
    setHash(null);
  }, []);

  if (!ready && !error) return null;
  if (error) applySystemFonts();
  const isOpen = session === 'open';
  const rowStyle = s?.row || ROW_STYLE;
  const topPad = Math.max(insets.top, 12) + 10;
  const pendingIds = wallet.txs.filter(t => t.status === 'pending' && !t.stalled).map(t => t.chainId);
  const netKey = toChainKey(net);

  const backToHome = () => {
    setSwitching(false);
    setNetworkPickerOpen(false);
    setPage(null);
  };

  const openPage = nextPage => {
    setSwitching(false);
    setNetworkPickerOpen(false);
    setHash(null);
    setPage(nextPage);
  };

  const openSwap = (from = 'home') => {
    setSwapOrigin(from === 'tokens' ? 'tokens' : 'home');
    openPage('swap');
  };

  const isHistoryScreen = isOpen && page === 'history' && !tx;

  return (
    <>
      {!DEV_TOOLS && <Secure />}
      <Mesh />
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <StatusBar style="light" />
        {session === 'loading' ? (
          <ActivityIndicator color={C.text} style={{ flex: 1 }} />
        ) : session === 'error' ? (
          <Text style={[T.body, { padding: 20 }]}>The vault could not be read. Close and reopen the app.</Text>
        ) : !isOpen ? (
          <View key={wipeKey} style={{ flex: 1, paddingTop: 8 }} pointerEvents="auto">
            <Onboarding locked={session === 'locked'} onReset={(next = 'new') => setSession(next)} onOpen={openWallet} />
          </View>
        ) : isHistoryScreen ? (
          <View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, backgroundColor: C.bg }}>
            <History
              txs={txs}
              address={address}
              network={net}
              history={history}
              loading={history?.loading}
              onRefresh={() => {
                history?.refresh?.();
                chain?.refresh?.();
              }}
              onOpen={setHash}
              onBack={backToHome}
            />
          </View>
        ) : (
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1, overflow: 'hidden', backgroundColor: C.bg }}
            contentContainerStyle={{ padding: 16, paddingBottom: 28 }}
          >
            {page === 'settings' ? (
              <Settings
                extra={extra}
                setExtra={setExtra}
                pendingIds={pendingIds}
                balances={balances}
                onRefreshBalances={refreshBalances}
                accounts={accounts}
                language={language}
                setLanguage={setLanguage}
                network={net}
                contacts={contacts}
                setContacts={setContacts}
                prefs={prefs}
                setPrefs={setPrefs}
                onLogout={lockNow}
                onBack={backToHome}
              />
            ) : page === 'networks' && !tx ? (
              <Networks
                extra={extra}
                setExtra={setExtra}
                pendingIds={pendingIds}
                networks={allNetworks}
                balances={balances}
                onRefreshBalances={refreshBalances}
                activeNetwork={net}
                onSelectNetwork={selectNetwork}
                onBack={backToHome}
              />
            ) : page === 'tokens' && !tx ? (
              <Tokens
                network={net}
                address={address}
                onBack={backToHome}
                onSend={() => setModal('send')}
                onReceive={() => setModal('receive')}
                onOpenSwap={() => openSwap('tokens')}
              />
            ) : page === 'swap' && !tx ? (
              <Swap
                network={net}
                address={address}
                chain={chain}
                balanceWei={chain.data?.balance}
                onBack={() => openPage(swapOrigin === 'tokens' ? 'tokens' : null)}
                onSent={t => {
                  if (t?.hash) {
                    wallet.add({ ...t, time: Date.now() });
                    setPage(null);
                    setHash(t.hash);
                  }
                }}
              />
            ) : (
              <Home
                onSwitch={() => {
                  setNetworkPickerOpen(false);
                  setSwitching(true);
                }}
                expanded={expanded}
                setExpanded={setExpanded}
                balances={balances}
                networks={allNetworks}
                onOpenNetworkPicker={() => {
                  setSwitching(false);
                  setNetworkPickerOpen(true);
                }}
                onScan={() => setModal('scan')}
                history={history}
                onSettings={() => openPage('settings')}
                onViewNetworks={() => openPage('networks')}
                onOpenTokens={() => openPage('tokens')}
                onOpenSwap={() => openSwap('home')}
                onViewAll={() => openPage('history')}
                name={walletName}
                avatar={avatars[address]}
                avatarNode={<AccountAvatar name={walletName || 'Vaultly'} avatar={avatars[address]} size={34} />}
                onRename={rename}
                network={net}
                setNetwork={selectNetwork}
                address={address}
                chain={chain}
                txs={txs}
                onSend={() => setModal('send')}
                onReceive={() => setModal('receive')}
                onOpen={setHash}
                onLock={lockNow}
              />
            )}
          </ScrollView>
        )}

        {isOpen && !!tx && (
          <Detail
            visible
            tx={tx}
            network={net}
            symbol={net?.symbol || 'ETH'}
            onRefresh={() => wallet.watch?.(tx)}
            onClose={closeDetail}
          />
        )}

        {isOpen && networkPickerOpen && (
          <View
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              zIndex: 999,
              elevation: 999,
              backgroundColor: 'rgba(6, 9, 13, 0.92)',
              justifyContent: 'flex-start',
            }}
          >
            <View
              style={{
                backgroundColor: C.bg,
                borderBottomLeftRadius: R.card,
                borderBottomRightRadius: R.card,
                borderBottomWidth: 1,
                borderColor: C.line,
                paddingTop: topPad,
                paddingHorizontal: 16,
                paddingBottom: 16,
                gap: 12,
                maxHeight: '75%',
                zIndex: 1000,
                elevation: 1000,
              }}
            >
              <View style={[rowStyle, { justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 0 }]}>
                <Text style={T.h2}>Select Network</Text>
                <Tap
                  onPress={() => setNetworkPickerOpen(false)}
                  accessibilityLabel="Close network picker"
                  hitSlop={12}
                  style={{
                    minWidth: 44,
                    minHeight: 44,
                    borderRadius: R.tile,
                    backgroundColor: C.surface,
                    borderWidth: 1,
                    borderColor: C.line,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <X size={20} color={C.text} />
                </Tap>
              </View>
              <ScrollView showsVerticalScrollIndicator={false} style={{ backgroundColor: C.bg }}>
                {allNetworks.map((n, idx) => {
                  const nKey = toChainKey(n);
                  const active = n.id === net?.id || (nKey != null && netKey != null && nKey === netKey);
                  return (
                    <Tap
                      key={n.id ?? `${nKey ?? 'net'}-${idx}`}
                      onPress={() => selectNetwork(n)}
                      style={[
                        rowStyle,
                        {
                          justifyContent: 'space-between',
                          paddingVertical: 12,
                          paddingHorizontal: 12,
                          borderRadius: R.tile,
                          backgroundColor: active ? C.soft : C.card,
                          borderWidth: 1,
                          borderColor: active ? C.accent : C.line,
                          marginBottom: 8,
                        },
                      ]}
                    >
                      <View>
                        <Text style={T.btn}>{n.name || net?.name}</Text>
                        <Text style={T.micro}>
                          {n.symbol || net?.symbol} · {nKey ?? netKey ?? ''}
                        </Text>
                      </View>
                      {active && <Check size={18} color={C.accent} />}
                    </Tap>
                  );
                })}
              </ScrollView>
            </View>
            <Pressable style={{ flex: 1 }} onPress={() => setNetworkPickerOpen(false)} />
          </View>
        )}

        {isOpen && switching && (
          <AccountSheet
            accounts={accounts}
            address={address}
            names={names}
            avatars={avatars}
            balances={accountBalances}
            symbol={net.symbol}
            onSaveProfile={handleSaveProfile}
            onSwitch={switchAccount}
            onAccounts={applyAccounts}
            onClose={() => setSwitching(false)}
            onOpenSettings={() => openPage('settings')}
          />
        )}

        {isOpen && !!notice && (
          <Tap
            onPress={() => setNotice('')}
            style={{
              position: 'absolute',
              top: topPad,
              alignSelf: 'center',
              maxWidth: '92%',
              minHeight: 44,
              justifyContent: 'center',
              paddingHorizontal: 16,
              borderRadius: 999,
              backgroundColor: C.soft,
              borderWidth: 1,
              borderColor: C.accent,
              zIndex: 1200,
              elevation: 1200,
            }}
          >
            <Text style={T.btn}>{notice}</Text>
          </Tap>
        )}

        {DEV_TOOLS && isOpen && page === 'tools' && (
          <Modal visible animationType="none" onRequestClose={() => setPage(null)}>
            <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
              <SlideUp style={{ flex: 1 }}>
                <ScrollView contentContainerStyle={{ padding: 16 }}>
                  <Tools network={net} address={address} custom={custom} setCustom={setCustom} txs={txs} onBack={() => setPage(null)} />
                </ScrollView>
              </SlideUp>
            </SafeAreaView>
          </Modal>
        )}

        {isOpen && (modal === 'send' || modal === 'scan') && (
          <SendModal
            locked={!isOpen}
            startScanning={modal === 'scan'}
            contacts={contacts}
            recentRecipients={recentRecipients}
            network={net}
            address={address}
            balanceWei={chain.data?.balance}
            rpcError={chain.error}
            onClose={() => setModal(null)}
            onSent={t => {
              const now = Date.now();
              const target = t?.to;
              wallet.add({ ...t, time: now });
              if (target && address && net?.id) {
                const key = `recent:${net.id}:${address.toLowerCase()}`;
                const next = [
                  { address: target, time: now },
                  ...recentCache.filter(x => String(x?.address || '').toLowerCase() !== String(target).toLowerCase()),
                ].slice(0, 8);
                setRecentCache(next);
                writeCache(key, next);
              }
              setModal(null);
              setHash(t.hash);
            }}
          />
        )}

        {isOpen && modal === 'receive' && (
          <Receive
            network={net}
            networks={allNetworks}
            address={address}
            onSelectNetwork={selectNetwork}
            onClose={() => setModal(null)}
          />
        )}
      </SafeAreaView>
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppShell />
    </SafeAreaProvider>
  );
}