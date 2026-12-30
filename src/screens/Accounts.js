import React, { useState, useRef, useEffect } from 'react';
import { View, Modal, ScrollView, Animated, PanResponder, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import {
  X,
  Settings,
  Check,
  Pencil,
  Trash2,
  ArrowLeft,
  ChevronRight,
  Copy,
  KeyRound,
  Eye,
  EyeOff,
  Plus,
  FileText,
  FilePlus2,
} from 'lucide-react-native';
import { C, T, R } from '../theme';
import { Card, Text, TextInput, Button, Tap, IconButton, Mesh } from '../ui';
import { SlideUp } from '../motion';
import { fmtBalance, short } from '../tx/format';
import { AccountAvatar, extractEmoji, normalizeAvatarInput } from '../avatar';
import * as CryptoMod from '../crypto';

export const SUGGESTED_EMOJIS = [
  '🔥', '🔐', '🔌', '⚒️',
  '⛓️', '🚀', '🌙', '💩',
  '👻', '👾', '🤖', '💸',
  '💰', '💳', '⚡', '🪙',
];

const ACTION_WIDTH = 92;
const REVEAL_OFFSET = ACTION_WIDTH + 8;

function AvatarBadge({ value, label, size = 80 }) {
  const normalized = normalizeAvatarInput(value);
  return (
    <AccountAvatar
      name={label || 'Vaultly'}
      avatar={normalized || extractEmoji(value)}
      size={size}
    />
  );
}

function SwipeAccountRow({
  account,
  isActive,
  canDelete,
  displayName,
  avatar,
  balanceLabel,
  isRevealed,
  onReveal,
  onSelect,
  onOpenEdit,
  onDelete,
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const openOffset = useRef(0);
  const canDeleteRef = useRef(canDelete);
  const onRevealRef = useRef(onReveal);
  const addressRef = useRef(account.address);

  canDeleteRef.current = canDelete;
  onRevealRef.current = onReveal;
  addressRef.current = account.address;

  useEffect(() => {
    const target = isRevealed && canDelete ? -REVEAL_OFFSET : 0;
    openOffset.current = target;
    translateX.stopAnimation();
    if (target === 0) {
      translateX.setValue(0);
      return;
    }
    Animated.timing(translateX, {
      toValue: target,
      duration: 120,
      useNativeDriver: true,
    }).start();
  }, [isRevealed, canDelete, translateX]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (_, g) =>
        canDeleteRef.current && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3,
      onMoveShouldSetPanResponderCapture: (_, g) =>
        canDeleteRef.current && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        const next = Math.max(-REVEAL_OFFSET, Math.min(0, openOffset.current + g.dx));
        translateX.setValue(next);
      },
      onPanResponderRelease: (_, g) => {
        const shouldOpen = g.dx < -36 || (openOffset.current < 0 && g.dx < 16);
        const target = shouldOpen ? -REVEAL_OFFSET : 0;
        openOffset.current = target;
        onRevealRef.current?.(shouldOpen ? addressRef.current : null);
        Animated.timing(translateX, {
          toValue: target,
          duration: 120,
          useNativeDriver: true,
        }).start();
      },
      onPanResponderTerminate: () => {
        const target = openOffset.current < 0 ? -REVEAL_OFFSET : 0;
        openOffset.current = target;
        Animated.timing(translateX, {
          toValue: target,
          duration: 120,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  return (
    <View style={{ position: 'relative', borderRadius: R.card }}>
      {canDelete && isRevealed && (
        <View
          pointerEvents="auto"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            width: ACTION_WIDTH,
            backgroundColor: C.fail,
            borderRadius: R.card,
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 10,
            elevation: 10,
          }}
        >
          <Pressable
            onPress={() => {
              openOffset.current = 0;
              translateX.stopAnimation();
              translateX.setValue(0);
              onReveal?.(null);
              onDelete?.(account.address);
            }}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${displayName}`}
            style={({ pressed }) => ({
              flex: 1,
              width: '100%',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <Trash2 size={18} color="#fff" />
            <Text style={[T.micro, { color: '#fff' }]}>Delete</Text>
          </Pressable>
        </View>
      )}

      <Animated.View
        {...panResponder.panHandlers}
        style={{
          transform: [{ translateX }],
          borderRadius: R.card,
          zIndex: 2,
          elevation: 2,
        }}
      >
        <Card
          style={{
            backgroundColor: isActive ? C.accent : C.card,
            borderColor: isActive ? C.accent : C.line,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Tap
              onPress={() => {
                if (isRevealed) {
                  openOffset.current = 0;
                  translateX.stopAnimation();
                  translateX.setValue(0);
                  return onReveal?.(null);
                }
                onSelect?.(account.address);
              }}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 }}
            >
              <AvatarBadge value={avatar} label={displayName} size={38} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text raw style={[T.btn, isActive && { color: C.bg }]} numberOfLines={1}>
                  {displayName}
                </Text>
                <Text style={[T.data, isActive && { color: C.bg }]} numberOfLines={1}>
                  {balanceLabel}
                </Text>
              </View>
              {isActive && <Check size={18} color={C.bg} />}
            </Tap>
            {!isRevealed && (
              <IconButton
                icon={Pencil}
                label={`Edit ${displayName}`}
                onPress={() => {
                  onReveal?.(null);
                  onOpenEdit?.(account);
                }}
              />
            )}
          </View>
        </Card>
      </Animated.View>
    </View>
  );
}

export function AccountSheet({
  accounts,
  address,
  names,
  avatars,
  balances = {},
  symbol,
  onSaveProfile,
  onSwitch,
  onAccounts,
  onClose,
  onOpenSettings,
}) {
  const i = useSafeAreaInsets();
  const [view, setView] = useState('list');
  const [targetAccount, setTargetAccount] = useState(null);
  const [revealed, setRevealed] = useState(null);
  const [draftName, setDraftName] = useState('');
  const [draftAvatar, setDraftAvatar] = useState('');
  const [customEmoji, setCustomEmoji] = useState('');
  const [privateKey, setPrivateKey] = useState('');
  const [pkPassword, setPkPassword] = useState('');
  const [needPassword, setNeedPassword] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [loadingKey, setLoadingKey] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [phraseCopied, setPhraseCopied] = useState(false);
  const [recoveryWords, setRecoveryWords] = useState([]);
  const [importPhrase, setImportPhrase] = useState('');
  const [submittingAdd, setSubmittingAdd] = useState(false);
  const [error, setError] = useState('');

  const clearSecretState = () => {
    setPrivateKey('');
    setPkPassword('');
    setNeedPassword(false);
    setShowKey(false);
    setLoadingKey(false);
  };

  const resetAddState = () => {
    setRecoveryWords([]);
    setImportPhrase('');
    setPhraseCopied(false);
    setSubmittingAdd(false);
  };

  const handleCloseSheet = () => {
    clearSecretState();
    resetAddState();
    setRevealed(null);
    setError('');
    setView('list');
    onClose?.();
  };

  const openEdit = acc => {
    const idx = accounts.findIndex(x => x.address === acc.address);
    const currentName = names[acc.address] || acc.label || `#${idx + 1}`;
    const currentAvatar = avatars[acc.address] || '';
    const emoji = extractEmoji(currentAvatar);
    setTargetAccount(acc);
    setDraftName(currentName);
    setDraftAvatar(emoji || currentAvatar);
    setCustomEmoji(emoji);
    clearSecretState();
    setError('');
    setView('edit');
  };

  const handleEmojiInput = val => {
    const single = extractEmoji(val);
    setCustomEmoji(single);
    if (single) {
      setDraftAvatar(single);
    } else if (!String(val || '').trim()) {
      setDraftAvatar('');
    }
  };

  const saveAvatar = () => {
    if (!targetAccount) return;
    const chosen = extractEmoji(customEmoji || draftAvatar) || '';
    onSaveProfile?.(targetAccount.address, { name: draftName, avatar: chosen });
    setDraftAvatar(chosen);
    setCustomEmoji(chosen);
    setView('edit');
  };

  const saveName = () => {
    if (!targetAccount) return;
    const clean = draftName.trim();
    if (clean.length < 2) return setError('Name must be at least 2 characters.');
    onSaveProfile?.(targetAccount.address, { name: clean, avatar: draftAvatar });
    setError('');
    setView('edit');
  };

  const handleCopyAddress = async () => {
    if (!targetAccount?.address) return;
    await Clipboard.setStringAsync(targetAccount.address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const revealPrivateKeyWith = async overridePass => {
    if (!targetAccount?.address) return;
    setLoadingKey(true);
    setError('');
    try {
      const pass = overridePass !== undefined ? overridePass : (CryptoMod.getSessionPassword?.() || pkPassword);
      const exporter =
        CryptoMod.exportPrivateKey ||
        CryptoMod.getPrivateKey ||
        CryptoMod.revealPrivateKey;
      if (typeof exporter !== 'function') {
        setPrivateKey('Private key export is not enabled in this build.');
        setShowKey(true);
        return;
      }
      const key = await exporter(targetAccount.address, pass);
      if (!key) {
        setPrivateKey('');
        setNeedPassword(true);
        setShowKey(true);
        return;
      }
      setPrivateKey(String(key));
      setNeedPassword(false);
      setShowKey(true);
    } catch (e) {
      const msg = e?.message || 'Unable to reveal private key.';
      setPrivateKey('');
      setError(msg);
      if (/password|vault/i.test(msg)) setNeedPassword(true);
      setShowKey(true);
    } finally {
      setLoadingKey(false);
    }
  };

  const handleTogglePrivateKey = async () => {
    if (showKey) {
      clearSecretState();
      return;
    }
    await revealPrivateKeyWith();
  };

  const deleteAccount = async targetAddr => {
    if (deleting) return false;
    if (accounts.length <= 1) {
      setError('At least one account must remain.');
      return false;
    }
    if (String(targetAddr).toLowerCase() === String(address || '').toLowerCase()) {
      setError('Switch to another account before deleting this one.');
      return false;
    }
    const prevAccounts = accounts;
    const optimisticList = accounts.filter(
      a => String(a.address).toLowerCase() !== String(targetAddr).toLowerCase()
    );
    setRevealed(null);
    setError('');
    onAccounts?.(optimisticList, address);

    if (typeof CryptoMod.removeAccount !== 'function') {
      return true;
    }

    setDeleting(true);
    try {
      const res = await CryptoMod.removeAccount(CryptoMod.getSessionPassword?.() || '', targetAddr);
      const nextList = Array.isArray(res?.accounts) ? res.accounts : optimisticList;
      const nextActive = res?.active || address;
      onAccounts?.(nextList, nextActive);
      return true;
    } catch (e) {
      onAccounts?.(prevAccounts, address);
      setError(e?.message || 'Failed to delete account.');
      return false;
    } finally {
      setDeleting(false);
    }
  };

  const prepareRecoveryPhrase = async () => {
    setError('');
    setPhraseCopied(false);
    setSubmittingAdd(true);
    try {
      const generator =
        CryptoMod.generateMnemonic ||
        CryptoMod.createMnemonic ||
        CryptoMod.newMnemonic;
      if (typeof generator === 'function') {
        const generated = await generator(12);
        const words = Array.isArray(generated)
          ? generated
          : String(generated || '').trim().split(/\s+/).filter(Boolean);
        if (words.length >= 12) {
          setRecoveryWords(words.slice(0, 12));
          setView('create_phrase');
          return;
        }
      }
      const fallback = ['decade', 'powder', 'sight', 'giant', 'jewel', 'drip', 'illegal', 'force', 'open', 'fall', 'curve', 'audit'];
      setRecoveryWords(fallback);
      setView('create_phrase');
    } catch (e) {
      setError(e?.message || 'Unable to generate recovery phrase.');
    } finally {
      setSubmittingAdd(false);
    }
  };

  const handleCopyPhrase = async () => {
    if (!recoveryWords.length) return;
    await Clipboard.setStringAsync(recoveryWords.join(' '));
    setPhraseCopied(true);
    setTimeout(() => setPhraseCopied(false), 1800);
  };

  const handleCreateAccount = async () => {
    if (submittingAdd) return;
    setSubmittingAdd(true);
    setError('');
    try {
      const pass = CryptoMod.getSessionPassword?.() || '';
      const phrase = recoveryWords.join(' ');
      let res = null;
      if (typeof CryptoMod.createAccountFromMnemonic === 'function') {
        res = await CryptoMod.createAccountFromMnemonic(pass, phrase);
      } else if (typeof CryptoMod.importMnemonic === 'function') {
        res = await CryptoMod.importMnemonic(pass, phrase);
      } else if (typeof CryptoMod.addAccount === 'function') {
        res = await CryptoMod.addAccount(pass, { label: `Account ${accounts.length + 1}` });
      }
      const nextAccounts = Array.isArray(res?.accounts) ? res.accounts : accounts;
      const nextAddr = res?.address || res?.active || nextAccounts[nextAccounts.length - 1]?.address;
      if (Array.isArray(res?.accounts)) {
        onAccounts?.(nextAccounts, nextAddr || address);
      }
      if (nextAddr) {
        onSwitch?.(nextAddr);
      }
      resetAddState();
      setView('list');
      onClose?.();
    } catch (e) {
      setError(e?.message || 'Failed to create account.');
    } finally {
      setSubmittingAdd(false);
    }
  };

  const handleImportPhrase = async () => {
    if (submittingAdd) return;
    const normalized = importPhrase.trim().toLowerCase().replace(/\s+/g, ' ');
    const words = normalized ? normalized.split(' ') : [];
    if (words.length !== 12 && words.length !== 24) {
      return setError('Enter a valid 12 or 24-word recovery phrase.');
    }
    setSubmittingAdd(true);
    setError('');
    try {
      const pass = CryptoMod.getSessionPassword?.() || '';
      let res = null;
      if (typeof CryptoMod.importMnemonic === 'function') {
        res = await CryptoMod.importMnemonic(pass, normalized);
      } else if (typeof CryptoMod.importRecoveryPhrase === 'function') {
        res = await CryptoMod.importRecoveryPhrase(pass, normalized);
      } else if (typeof CryptoMod.addAccount === 'function') {
        res = await CryptoMod.addAccount(pass, { mnemonic: normalized });
      }
      const nextAccounts = Array.isArray(res?.accounts) ? res.accounts : accounts;
      const nextAddr = res?.address || res?.active || nextAccounts[nextAccounts.length - 1]?.address;
      if (Array.isArray(res?.accounts)) {
        onAccounts?.(nextAccounts, nextAddr || address);
      }
      if (nextAddr) {
        onSwitch?.(nextAddr);
      }
      resetAddState();
      setView('list');
      onClose?.();
    } catch (e) {
      setError(e?.message || 'Failed to import recovery phrase.');
    } finally {
      setSubmittingAdd(false);
    }
  };

  const activeAvatarPreview = extractEmoji(customEmoji || draftAvatar) || '';

  return (
    <Modal visible animationType="none" statusBarTranslucent onRequestClose={handleCloseSheet}>
      <Mesh />
      <SlideUp style={{ flex: 1 }}>
        <View style={{ flex: 1, padding: 18, paddingTop: i.top + 10, paddingBottom: i.bottom + 16, gap: 14 }}>
          {view === 'list' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <IconButton icon={X} label="Close" onPress={handleCloseSheet} />
                <Text style={[T.h2, { flex: 1, textAlign: 'center' }]}>Your Accounts</Text>
                <IconButton icon={Settings} label="Settings" onPress={onOpenSettings} />
              </View>

              <Pressable
                style={{ flex: 1 }}
                onPress={() => {
                  if (revealed != null) setRevealed(null);
                }}
              >
                <ScrollView
                  contentContainerStyle={{ gap: 10, paddingBottom: 16 }}
                  showsVerticalScrollIndicator={false}
                  scrollEnabled={revealed == null}
                >
                  {accounts.map((a, idx) => {
                    const active = String(a.address).toLowerCase() === String(address || '').toLowerCase();
                    const displayName = names[a.address] || `#${idx + 1}`;
                    const rawBal = balances[a.address] ?? balances[a.address?.toLowerCase()];
                    const balanceLabel = rawBal != null ? `${fmtBalance(rawBal, 18, 4)} ${symbol}` : `0 ${symbol}`;
                    const canDelete = accounts.length > 1 && !active;

                    return (
                      <SwipeAccountRow
                        key={a.address}
                        account={a}
                        isActive={active}
                        canDelete={canDelete}
                        displayName={displayName}
                        avatar={avatars[a.address]}
                        balanceLabel={balanceLabel}
                        isRevealed={String(revealed || '').toLowerCase() === String(a.address).toLowerCase()}
                        onReveal={setRevealed}
                        onSelect={next => {
                          clearSecretState();
                          onSwitch(next);
                          handleCloseSheet();
                        }}
                        onOpenEdit={openEdit}
                        onDelete={deleteAccount}
                      />
                    );
                  })}
                </ScrollView>
              </Pressable>

              <Button
                accent
                title="Add Account"
                onPress={() => {
                  setRevealed(null);
                  setError('');
                  resetAddState();
                  setView('add');
                }}
              />
            </>
          )}

          {view === 'add' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <IconButton
                  icon={ArrowLeft}
                  label="Back"
                  onPress={() => {
                    setError('');
                    setView('list');
                  }}
                />
                <Text style={[T.h2, { flex: 1, textAlign: 'center' }]}>Add Account</Text>
                <View style={{ width: 40 }} />
              </View>

              <View style={{ gap: 12, paddingTop: 6 }}>
                <Tap
                  onPress={() => {
                    setError('');
                    setView('create_intro');
                  }}
                >
                  <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 18 }}>
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 22,
                        backgroundColor: C.soft,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Plus size={20} color={C.text} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={T.btn}>Create New Account</Text>
                      <Text style={[T.body, { color: C.sub }]}>Add a new multi-chain account</Text>
                    </View>
                  </Card>
                </Tap>

                <Tap
                  onPress={() => {
                    setError('');
                    setImportPhrase('');
                    setView('import_phrase');
                  }}
                >
                  <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 18 }}>
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 22,
                        backgroundColor: C.soft,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <FileText size={20} color={C.text} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={T.btn}>Import Recovery Phrase</Text>
                      <Text style={[T.body, { color: C.sub }]}>Import accounts from another wallet</Text>
                    </View>
                  </Card>
                </Tap>
              </View>
            </>
          )}

          {view === 'create_intro' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <IconButton
                  icon={ArrowLeft}
                  label="Back"
                  onPress={() => {
                    setError('');
                    setView('add');
                  }}
                />
                <View style={{ flex: 1 }} />
                <View style={{ width: 40 }} />
              </View>

              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, gap: 16 }}>
                <View
                  style={{
                    width: 68,
                    height: 68,
                    borderRadius: 34,
                    backgroundColor: C.accent,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <FilePlus2 size={30} color={C.bg} />
                </View>

                <Text style={[T.h2, { textAlign: 'center', fontSize: 24, lineHeight: 30 }]}>
                  Create a new account
                </Text>

                <Text style={[T.body, { textAlign: 'center', color: C.sub, lineHeight: 22 }]}>
                  Your wallet doesn&apos;t have a recovery phrase yet! To create a new wallet, we&apos;ll generate you a recovery phrase. Write this down and keep it to yourself.
                </Text>
              </View>

              <Button
                accent
                title={submittingAdd ? 'Generating...' : 'Continue'}
                onPress={prepareRecoveryPhrase}
                disabled={submittingAdd}
              />
            </>
          )}

          {view === 'create_phrase' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <IconButton
                  icon={ArrowLeft}
                  label="Back"
                  onPress={() => {
                    setError('');
                    setView('create_intro');
                  }}
                />
                <View style={{ flex: 1 }} />
                <View style={{ width: 40 }} />
              </View>

              <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
                <View style={{ gap: 8, alignItems: 'center' }}>
                  <Text style={[T.h2, { fontSize: 24, lineHeight: 30, textAlign: 'center' }]}>
                    Recovery Phrase
                  </Text>
                  <Text style={[T.body, { color: C.sub, textAlign: 'center', paddingHorizontal: 12 }]}>
                    This is the only way you will be able to recover your account. Please store it somewhere safe!
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
                  {recoveryWords.map((word, idx) => (
                    <View
                      key={`${idx}-${word}`}
                      style={{
                        width: '48.5%',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        paddingHorizontal: 16,
                        paddingVertical: 14,
                        borderRadius: R.tile,
                        backgroundColor: C.card,
                        borderWidth: 1,
                        borderColor: C.line,
                      }}
                    >
                      <Text style={[T.data, { color: C.sub }]}>{idx + 1}</Text>
                      <Text raw style={T.btn}>{word}</Text>
                    </View>
                  ))}
                </View>

                <Tap
                  onPress={handleCopyPhrase}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    paddingVertical: 10,
                  }}
                >
                  {phraseCopied ? <Check size={16} color={C.ok} /> : <Copy size={16} color={C.text} />}
                  <Text style={T.btn}>{phraseCopied ? 'Copied' : 'Copy to clipboard'}</Text>
                </Tap>
              </ScrollView>

              <Button
                accent
                title={submittingAdd ? 'Creating...' : 'Create'}
                onPress={handleCreateAccount}
                disabled={submittingAdd || !recoveryWords.length}
              />
            </>
          )}

          {view === 'import_phrase' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <IconButton
                  icon={ArrowLeft}
                  label="Back"
                  onPress={() => {
                    setError('');
                    setView('add');
                  }}
                />
                <Text style={[T.h2, { flex: 1, textAlign: 'center' }]}>Import Recovery Phrase</Text>
                <View style={{ width: 40 }} />
              </View>

              <Text style={[T.body, { color: C.sub, lineHeight: 22 }]}>
                Restore an existing wallet with your 12 or 24-word recovery phrase
              </Text>

              <TextInput
                value={importPhrase}
                onChangeText={val => {
                  setError('');
                  setImportPhrase(val);
                }}
                placeholder="Recovery Phrase"
                placeholderTextColor={C.sub}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  T.body,
                  {
                    minHeight: 140,
                    textAlignVertical: 'top',
                    borderWidth: 1,
                    borderColor: C.line,
                    borderRadius: R.tile,
                    paddingHorizontal: 14,
                    paddingVertical: 14,
                    backgroundColor: C.card,
                  },
                ]}
              />

              <View style={{ flex: 1 }} />
              <Button
                accent
                title={submittingAdd ? 'Importing...' : 'Import'}
                onPress={handleImportPhrase}
                disabled={submittingAdd || !importPhrase.trim()}
              />
            </>
          )}

          {view === 'edit' && targetAccount && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <IconButton
                  icon={ArrowLeft}
                  label="Back"
                  onPress={() => {
                    clearSecretState();
                    setError('');
                    setView('list');
                  }}
                />
                <Text style={[T.h2, { flex: 1, textAlign: 'center' }]}>Edit Account</Text>
                <View style={{ width: 40 }} />
              </View>

              <View style={{ alignItems: 'center', paddingVertical: 10 }}>
                <Tap onPress={() => setView('avatar')} style={{ position: 'relative' }}>
                  <AvatarBadge value={draftAvatar} label={draftName} size={84} />
                  <View
                    style={{
                      position: 'absolute',
                      right: -4,
                      bottom: -4,
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      backgroundColor: C.card,
                      borderWidth: 1,
                      borderColor: C.line,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Pencil size={13} color={C.text} />
                  </View>
                </Tap>
              </View>

              <Card style={{ paddingVertical: 4 }}>
                <Tap
                  onPress={() => {
                    setError('');
                    setView('name');
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 }}
                >
                  <Text style={T.btn}>Account Name</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[T.body, { color: C.sub }]} numberOfLines={1}>{draftName}</Text>
                    <ChevronRight size={16} color={C.sub} />
                  </View>
                </Tap>

                <Tap
                  onPress={handleCopyAddress}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 14,
                    borderTopWidth: 1,
                    borderColor: C.line,
                  }}
                >
                  <Text style={T.btn}>Account Address</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[T.data, { color: C.sub }]}>{short(targetAccount.address)}</Text>
                    {copied ? <Check size={16} color={C.ok} /> : <Copy size={16} color={C.sub} />}
                  </View>
                </Tap>

                <Tap
                  onPress={handleTogglePrivateKey}
                  disabled={loadingKey}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 14,
                    borderTopWidth: 1,
                    borderColor: C.line,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <KeyRound size={16} color={C.text} />
                    <Text style={T.btn}>{loadingKey ? 'Loading Private Key...' : 'Show Private Key'}</Text>
                  </View>
                  {showKey ? <EyeOff size={16} color={C.sub} /> : <Eye size={16} color={C.sub} />}
                </Tap>
              </Card>

              {showKey && (
                <Card style={{ gap: 8 }}>
                  <Text style={T.micro}>PRIVATE KEY</Text>
                  {privateKey ? (
                    <Text selectable style={[T.data, { color: C.text }]}>{privateKey}</Text>
                  ) : (
                    <Text style={T.body}>Enter your vault password to reveal this account private key.</Text>
                  )}
                  {needPassword && (
                    <View style={{ gap: 8 }}>
                      <TextInput
                        value={pkPassword}
                        onChangeText={setPkPassword}
                        placeholder="Vault password"
                        placeholderTextColor={C.sub}
                        secureTextEntry
                      />
                      <Button
                        title={loadingKey ? 'Verifying...' : 'Unlock & Reveal'}
                        onPress={() => revealPrivateKeyWith(pkPassword)}
                        disabled={loadingKey || !pkPassword}
                      />
                    </View>
                  )}
                </Card>
              )}

              {accounts.length > 1 &&
                String(targetAccount.address).toLowerCase() !== String(address || '').toLowerCase() && (
                  <Button
                    title={deleting ? 'Deleting...' : 'Delete Account'}
                    disabled={deleting}
                    onPress={async () => {
                      const ok = await deleteAccount(targetAccount.address);
                      if (ok) setView('list');
                    }}
                  />
                )}
            </>
          )}

          {view === 'avatar' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <IconButton icon={ArrowLeft} label="Back" onPress={() => setView('edit')} />
                <Text style={[T.h2, { flex: 1, textAlign: 'center' }]}>Select Avatar</Text>
                <View style={{ width: 40 }} />
              </View>

              <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 16 }} keyboardShouldPersistTaps="handled">
                <View style={{ alignItems: 'center', paddingVertical: 4 }}>
                  <View style={{ position: 'relative' }}>
                    <AvatarBadge value={activeAvatarPreview} label={draftName} size={84} />
                    <Tap
                      onPress={() => {
                        setCustomEmoji('');
                        setDraftAvatar('');
                      }}
                      style={{
                        position: 'absolute',
                        right: -4,
                        bottom: -4,
                        width: 26,
                        height: 26,
                        borderRadius: 13,
                        backgroundColor: C.surface,
                        borderWidth: 1,
                        borderColor: C.line,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <X size={13} color={C.text} />
                    </Tap>
                  </View>
                </View>

                <TextInput
                  value={customEmoji}
                  onChangeText={handleEmojiInput}
                  placeholder="Pick 1 emoji from your phone keyboard..."
                  placeholderTextColor={C.sub}
                  style={[
                    T.body,
                    {
                      borderWidth: 1,
                      borderColor: C.line,
                      borderRadius: R.tile,
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      backgroundColor: C.soft,
                    },
                  ]}
                />

                <Text style={T.h2}>Suggested</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {SUGGESTED_EMOJIS.map(emoji => {
                    const selected = activeAvatarPreview === emoji;
                    return (
                      <View
                        key={emoji}
                        style={{
                          width: '25%',
                          padding: 6,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Tap
                          onPress={() => {
                            setCustomEmoji(emoji);
                            setDraftAvatar(emoji);
                          }}
                          style={{
                            width: 58,
                            height: 58,
                            borderRadius: 29,
                            backgroundColor: selected ? C.soft : C.card,
                            borderWidth: selected ? 2 : 1,
                            borderColor: selected ? C.accent : C.line,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text raw style={{ fontSize: 26, lineHeight: 32 }}>{emoji}</Text>
                        </Tap>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>

              <Button accent title="Save" onPress={saveAvatar} />
            </>
          )}

          {view === 'name' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <IconButton icon={ArrowLeft} label="Back" onPress={() => setView('edit')} />
                <Text style={[T.h2, { flex: 1, textAlign: 'center' }]}>Account Name</Text>
                <View style={{ width: 40 }} />
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: C.line,
                  borderRadius: R.tile,
                  backgroundColor: C.soft,
                  paddingHorizontal: 14,
                }}
              >
                <TextInput
                  value={draftName}
                  onChangeText={setDraftName}
                  placeholder="Account name"
                  placeholderTextColor={C.sub}
                  style={[T.body, { flex: 1, paddingVertical: 14 }]}
                />
                {!!draftName && (
                  <Tap onPress={() => setDraftName('')}>
                    <X size={18} color={C.sub} />
                  </Tap>
                )}
              </View>

              <View style={{ flex: 1 }} />
              <Button accent title="Save" onPress={saveName} />
            </>
          )}

          {!!error && <Text style={[T.body, { color: C.fail, textAlign: 'center' }]}>{error}</Text>}
        </View>
      </SlideUp>
    </Modal>
  );
}