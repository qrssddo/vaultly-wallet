import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator, BackHandler } from 'react-native';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { ChevronLeft, ChevronRight, Network, Globe, BookUser, Bell, ShieldCheck, LifeBuoy, LogOut } from 'lucide-react-native';
import { C, T, R } from '../theme';
import { Text, TextInput, Tap, Button, Card, Toggle, IconButton, s } from '../ui';
import { changePassword, revealPhrase, passwordProblem } from '../crypto';
import { copySensitive } from '../clipboard';
import { parseTarget } from '../tx/validate';
import { short } from '../tx/format';
import { NETWORKS } from '../rpc/networks';
import Networks from './Networks';
import { Mark } from '../mark';
import { tr } from '../i18n';
import app from '../../app.json';

const Field = p => (
  <TextInput
    autoCapitalize="none"
    autoCorrect={false}
    autoComplete="off"
    placeholderTextColor={C.sub}
    {...p}
    style={[
      T.data,
      {
        minHeight: 50,
        borderWidth: 1,
        borderColor: C.line,
        borderRadius: R.tile,
        paddingHorizontal: 12,
        backgroundColor: C.soft,
      },
      p.style,
    ]}
  />
);

const Secret = p => <Field secureTextEntry {...p} />;

const Item = ({ icon: Icon, title, subtitle, onPress }) => (
  <Tap onPress={onPress} style={[s.row, { minHeight: 68 }]}>
    <View style={[s.icon, { width: 40, height: 40, backgroundColor: C.bg }]}>
      <Icon size={18} color={C.text} strokeWidth={1.5} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={T.btn}>{tr(title)}</Text>
      <Text style={T.body}>{tr(subtitle)}</Text>
    </View>
    <ChevronRight size={18} color={C.sub} />
  </Tap>
);

const SECTIONS = [
  ['networks', Network, 'Networks', 'Add or remove testnets'],
  ['general', Globe, 'General', 'Language'],
  ['book', BookUser, 'Address book', 'Saved addresses and labels'],
  ['notify', Bell, 'Notifications', 'Transaction status notices'],
  ['security', ShieldCheck, 'Security & privacy', 'Password, seed phrase, auto-lock'],
  ['support', LifeBuoy, 'Support', 'Offline self-custody notes'],
];

// Layar biasa (bukan Modal) agar blokir screenshot berlaku. Lock/background melepas layar ini beserta state-nya.
export default function Settings({
  language,
  setLanguage,
  network,
  contacts,
  setContacts,
  prefs,
  setPrefs,
  onLogout,
  onBack,
  extra = [],
  setExtra,
  pendingIds = [],
  balances,
  onRefreshBalances,
  accounts,
  startSection,
}) {
  usePreventScreenCapture();
  const [section, setSection] = useState(startSection || null);
  const [leaving, setLeaving] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [confirm, setConfirm] = useState('');
  const [phrase, setPhrase] = useState('');
  const [label, setLabel] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({});

  const close = () => {
    setSection(null);
    setCurrent('');
    setNext('');
    setRepeat('');
    setConfirm('');
    setPhrase('');
    setMsg({});
  };

  useEffect(() => {
    if (!section) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) close();
      return true;
    });
    return () => sub.remove();
  }, [section, busy]);

  const run = async (where, fn) => {
    setBusy(true);
    setMsg({});
    try {
      await fn();
    } catch (e) {
      setMsg({ where, text: e.message, error: true });
    }
    setBusy(false);
  };

  const change = () =>
    run('password', async () => {
      if (next !== repeat) throw new Error('Passwords do not match.');
      if (await changePassword(current, next)) {
        setCurrent('');
        setNext('');
        setRepeat('');
        setMsg({ where: 'password', text: 'Password changed.' });
      }
    });

  const reveal = () =>
    run('seed', async () => {
      const words = await revealPhrase(confirm);
      setConfirm('');
      if (words) setPhrase(words);
    });

  const add = () =>
    run('book', async () => {
      if (!label.trim()) throw new Error('Enter a label.');
      setContacts([
        ...contacts,
        { label: label.trim(), address: parseTarget(to, network.id), chainId: network.id },
      ]);
      setLabel('');
      setTo('');
    });

  const note = where =>
    msg.where === where && (
      <Text style={[T.body, { color: msg.error ? C.fail : C.ok }]}>{tr(msg.text)}</Text>
    );

  const title = SECTIONS.find(x => x[0] === section)?.[2] || 'Settings';

  return (
    <View style={{ gap: 12 }}>
      {section !== 'networks' && (
        <>
          <IconButton icon={ChevronLeft} label={tr('Back')} disabled={busy} onPress={section ? close : onBack} />
          <Text style={T.h1}>{tr(title)}</Text>
        </>
      )}

      {!section && (
        <>
          <Card style={{ paddingVertical: 2 }}>
            {SECTIONS.map(([key, icon, name, subtitle]) => (
              <Item key={key} icon={icon} title={name} subtitle={subtitle} onPress={() => setSection(key)} />
            ))}
          </Card>
          {leaving ? (
            <Card style={{ gap: 10, borderColor: C.wait }}>
              <Text style={T.body}>
                {tr('Log out locks the wallet. Your encrypted vault stays on this device.')}
              </Text>
              <Button title={tr('Confirm log out')} onPress={onLogout} />
              <Button secondary title={tr('Cancel')} onPress={() => setLeaving(false)} />
            </Card>
          ) : (
            <Tap
              onPress={() => setLeaving(true)}
              style={[s.btn, s.ghost, { flexDirection: 'row', gap: 8, borderColor: C.wait }]}
            >
              <LogOut size={18} color={C.wait} />
              <Text style={[T.btn, { color: C.wait }]}>{tr('Log Out')}</Text>
            </Tap>
          )}
          <Text style={[T.micro, { textAlign: 'center' }]}>{`Vaultly ${app.expo.version}`}</Text>
        </>
      )}

      {section === 'networks' && (
        <Networks
          extra={extra}
          setExtra={setExtra}
          pendingIds={pendingIds}
          networks={NETWORKS}
          balances={balances}
          onRefreshBalances={onRefreshBalances}
          activeNetwork={network}
          onBack={close}
        />
      )}

      {section === 'general' && (
        <Card style={{ gap: 10 }}>
          <Text style={T.h2}>{tr('Language')}</Text>
          {[
            ['en', 'English'],
            ['id', 'Indonesian (ID)'],
          ].map(([code, name]) => (
            <Button key={code} secondary={language !== code} title={name} onPress={() => setLanguage(code)} />
          ))}
        </Card>
      )}

      {section === 'book' && (
        <Card style={{ gap: 10 }}>
          <Text style={T.body}>
            {tr('Same-network transfers only. Pick saved addresses inside Send.')}
          </Text>
          {contacts.map((c, i) => (
            <View key={i} style={[s.row, { paddingVertical: 6 }]}>
              <View style={{ flex: 1 }}>
                <Text raw style={T.btn}>
                  {c.label}
                </Text>
                <Text style={T.data}>{`${short(c.address)} · ${NETWORKS.find(n => n.id === c.chainId)?.name || c.chainId}`}</Text>
              </View>
              <Tap
                onPress={() => setContacts(contacts.filter((_, k) => k !== i))}
                style={{ minHeight: 48, justifyContent: 'center' }}
              >
                <Text style={[T.btn, { color: C.fail }]}>{tr('Remove')}</Text>
              </Tap>
            </View>
          ))}
          <Text style={T.micro}>{network.name}</Text>
          <Field value={label} onChangeText={setLabel} placeholder={tr('Label')} maxLength={24} />
          <Field value={to} onChangeText={setTo} placeholder="0x..." />
          {note('book')}
          <Button title={tr('Save contact')} onPress={add} />
        </Card>
      )}

      {section === 'notify' && (
        <Card style={{ paddingVertical: 2 }}>
          {[
            ['pending', 'Pending'],
            ['confirmed', 'Confirmed or failed'],
            ['replaced', 'Replaced tx'],
          ].map(([key, name]) => (
            <View key={key} style={s.row}>
              <Text style={[T.btn, { flex: 1 }]}>{tr(name)}</Text>
              <Toggle label={tr(name)} value={prefs[key]} onChange={value => setPrefs({ ...prefs, [key]: value })} />
            </View>
          ))}
          <Text style={[T.body, { paddingVertical: 12 }]}>
            {tr('In-app notices only. No push or system notifications.')}
          </Text>
        </Card>
      )}

      {section === 'security' && (
        <>
          <Card style={{ gap: 4 }}>
            <Text style={T.h2}>{tr('Auto-lock on background')}</Text>
            <Text style={T.body}>{tr('Always on.')}</Text>
          </Card>
          <Card style={{ gap: 10 }}>
            <Text style={T.h2}>{tr('Change password')}</Text>
            <Secret value={current} onChangeText={setCurrent} placeholder={tr('Current password')} />
            <Secret value={next} onChangeText={setNext} placeholder={tr('New password')} />
            <Secret value={repeat} onChangeText={setRepeat} placeholder={tr('Repeat new password')} />
            {!!next && !!passwordProblem(next) && (
              <Text style={[T.body, { color: C.wait }]}>{tr(passwordProblem(next))}</Text>
            )}
            {note('password')}
            <Button title={tr('Change password')} disabled={busy || !current || !!passwordProblem(next)} onPress={change} />
          </Card>
          <Card style={{ gap: 10 }}>
            <Text style={T.h2}>{tr('View seed phrase')}</Text>
            <Text style={[T.body, { color: C.wait }]}>
              {tr('Never share these words. Anyone who has them can take your assets.')}
            </Text>
            {accounts?.some(a => a.type === 'key') && (
              <Text style={[T.body, { color: C.wait }]}>
                {tr('Imported accounts are not covered by this phrase.')}
              </Text>
            )}
            {phrase ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {phrase.split(' ').map((w, i) => (
                    <Text raw key={i} style={[T.data, { width: '50%', paddingVertical: 6 }]}>
                      {`${String(i + 1).padStart(2, '0')}  ${w}`}
                    </Text>
                  ))}
                </View>
                <Text style={T.body}>
                  {tr('Copying is risky: keyboards and other apps may read the clipboard. It is cleared after 60 seconds or when you return to the app.')}
                </Text>
                <Button secondary title={tr('Copy')} onPress={() => copySensitive(phrase)} />
                <Button title={tr('Hide')} onPress={() => setPhrase('')} />
              </>
            ) : (
              <>
                <Secret value={confirm} onChangeText={setConfirm} placeholder={tr('Current password')} />
                <Button secondary title={tr('Reveal')} disabled={busy || !confirm} onPress={reveal} />
              </>
            )}
            {note('seed')}
          </Card>
        </>
      )}

      {section === 'support' && (
        <Card style={{ gap: 10 }}>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Mark size={56} />
            <Text style={T.micro}>{`Vaultly ${app.expo.version}`}</Text>
          </View>
          {[
            'Your keys stay on this device. Vaultly has no server and cannot recover a lost seed phrase.',
            'Keep your 12 words offline, on paper.',
            'Testnet only. Never import a seed that has held real assets.',
            'For two-device testing, use a different wallet on each phone and wait for Success before sending again.',
          ].map(line => (
            <Text key={line} style={T.body}>
              {tr(line)}
            </Text>
          ))}
        </Card>
      )}

      {busy && <ActivityIndicator color={C.accent} />}
    </View>
  );
}