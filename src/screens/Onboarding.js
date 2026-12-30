import React, { useState, useEffect } from 'react';
import { View, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform, BackHandler } from 'react-native';
import { Text, TextInput } from '../ui';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { C, T, F } from '../theme';
import { Button, Card, Badge } from '../ui';
import { FadeIn, Shake } from '../motion';
import { Mark } from '../mark';
import { newMnemonic, isValidMnemonic, createWallet, unlock, resetWallet, hasWallet, passwordProblem, MIN_PASSWORD } from '../crypto';

const Field = props => (
  <TextInput
    autoCapitalize="none"
    autoCorrect={false}
    autoComplete="off"
    placeholderTextColor={C.sub}
    {...props}
    style={[
      T.data,
      {
        minHeight: props.multiline ? 110 : 52,
        borderWidth: 1,
        borderColor: C.line,
        borderRadius: 14,
        padding: 14,
        backgroundColor: C.surface,
        textAlignVertical: 'top',
      },
    ]}
  />
);

const Steps = ({ n }) => (
  <View style={{ gap: 8 }}>
    <Text style={T.micro}>Step {n} of 2</Text>
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {[1, 2].map(i => (
        <View key={i} style={{ flex: 1, height: 4, backgroundColor: i <= n ? C.text : C.dash }} />
      ))}
    </View>
  </View>
);

const Tile = ({ i, word }) => (
  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44, paddingHorizontal: 10, borderRadius: 12, backgroundColor: C.soft }}>
    <Text style={[T.data, { color: C.sub }]}>{String(i + 1).padStart(2, '0')}</Text>
    <Text raw style={T.data}>{word}</Text>
  </View>
);

const Strength = ({ password }) => {
  if (!password) return null;
  const score = password.length < MIN_PASSWORD ? 0 : 1 + (password.length >= 10) + (/[A-Za-z]/.test(password) && /[^A-Za-z]/.test(password));
  const [label, color] = [['Too short', C.fail], ['Weak', C.wait], ['Fair', C.accent], ['Strong', C.ok]][score];
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[1, 2, 3].map(i => (
          <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= score ? color : C.line }} />
        ))}
      </View>
      <Text style={[T.micro, { color }]}>{label}</Text>
    </View>
  );
};

export default function Onboarding({ locked, onOpen, onReset }) {
  usePreventScreenCapture();
  const [step, setStep] = useState('start'); // start | backup | confirm | import | reset
  const [words, setWords] = useState('');
  const [phrase, setPhrase] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [answer, setAnswer] = useState('');
  const [check, setCheck] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(0);

  const fail = message => {
    setError(message);
    setShake(n => n + 1);
  };

  const go = next => {
    setError('');
    setStep(next);
    setPassword('');
    setRepeat('');
    setAnswer('');
  };

  const back = () => {
    setWords('');
    setPhrase('');
    go('start');
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busy) return true;
      if (step === 'confirm') {
        go('backup');
        return true;
      }
      if (step === 'backup' || step === 'import' || step === 'reset') {
        back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [step, busy]);

  const run = async fn => {
    setBusy(true);
    setError('');
    try {
      const account = await fn();
      if (account) return onOpen(account.accounts);
      setBusy(false); // dibatalkan oleh lock
      if (!locked && (await hasWallet())) onReset('locked');
    } catch (e) {
      e.message.startsWith('Wrong password') ? fail(e.message) : setError(e.message);
      setBusy(false);
    }
  };

  const save = phraseToSave => {
    if (passwordProblem(password)) return fail(passwordProblem(password));
    if (password !== repeat) return fail('Passwords do not match.');
    run(() => createWallet(phraseToSave, password));
  };

  const passwords = (
    <Shake trigger={shake} style={{ gap: 12 }}>
      <Field secureTextEntry value={password} onChangeText={setPassword} placeholder={`Password (min. ${MIN_PASSWORD})`} />
      <Strength password={password} />
      <Field secureTextEntry value={repeat} onChangeText={setRepeat} placeholder="Repeat password" />
    </Shake>
  );

  if (step === 'start' && !locked) {
    return (
      <FadeIn style={{ flex: 1, padding: 20 }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
          <Mark />
          <Text raw style={{ fontFamily: F.bold, fontSize: 40, letterSpacing: -1.5, color: C.text }}>VAULTLY</Text>
          <Text style={[T.body, { textAlign: 'center' }]}>{'Sharp by default.\nLocked when idle.'}</Text>
        </View>
        <View style={{ gap: 12 }}>
          <Button
            title="Get started"
            onPress={() => {
              setWords(newMnemonic());
              go('backup');
            }}
          />
          <Button secondary title="I already have a wallet" onPress={() => go('import')} />
        </View>
      </FadeIn>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: locked && step !== 'reset' ? 'center' : 'flex-start',
          paddingTop: locked && step !== 'reset' ? 20 : 12,
          paddingHorizontal: 20,
          paddingBottom: 24,
          gap: 12,
        }}
      >
        {locked && step !== 'reset' ? (
          <FadeIn style={{ gap: 12 }}>
            <View style={{ alignItems: 'center' }}>
              <Mark size={64} />
            </View>
            <Text style={T.h1}>Wallet locked</Text>
            <Shake trigger={shake}>
              <Field secureTextEntry value={password} onChangeText={setPassword} placeholder="Password" />
            </Shake>
            <Button
              title="Unlock"
              disabled={busy || !password}
              onPress={() => (passwordProblem(password) ? fail(passwordProblem(password)) : run(() => unlock(password)))}
            />
            <Button secondary title="Forgot password" disabled={busy} onPress={() => go('reset')} />
          </FadeIn>
        ) : step === 'reset' ? (
          <>
            <Text style={T.h1}>Delete vault</Text>
            <Text style={T.body}>Without the seed phrase this wallet cannot be recovered. Type DELETE to continue.</Text>
            <Field value={answer} onChangeText={setAnswer} placeholder="DELETE" />
            <Button
              title="Delete permanently"
              disabled={answer !== 'DELETE'}
              onPress={async () => {
                try {
                  await resetWallet();
                  back();
                  onReset();
                } catch {
                  setError('Could not delete the vault.');
                }
              }}
            />
            <Button secondary title="Cancel" onPress={back} />
          </>
        ) : step === 'backup' ? (
          <>
            <Steps n={1} />
            <Text style={T.h1}>Write down your seed phrase</Text>
            <Text style={T.body}>12 words, in this order. Anyone who has them can take your assets.</Text>
            <Card style={{ flexDirection: 'row', gap: 8 }}>
              {[0, 6].map(start => (
                <View key={start} style={{ flex: 1, gap: 8 }}>
                  {words.split(' ').slice(start, start + 6).map((w, k) => (
                    <Tile key={k} i={start + k} word={w} />
                  ))}
                </View>
              ))}
            </Card>
            <View style={{ backgroundColor: C.blush, borderRadius: 14, padding: 14, gap: 8 }}>
              <Badge white>Paper only</Badge>
              <Text style={[T.body, { color: C.text }]}>
                No screenshots, copying, or cloud storage. The app asks Android to block screen capture here, but another camera can still take a photo.
              </Text>
            </View>
            <Button
              title="I wrote it down"
              onPress={() => {
                setCheck(Math.floor(Math.random() * 12));
                go('confirm');
              }}
            />
            <Button secondary title="Cancel" onPress={back} />
          </>
        ) : step === 'confirm' ? (
          <>
            <Steps n={2} />
            <Text style={T.h1}>Verify</Text>
            <Field value={answer} onChangeText={setAnswer} placeholder={`Word #${check + 1}`} />
            {passwords}
            <Button
              title="Save wallet"
              disabled={busy}
              onPress={() =>
                answer.trim().toLowerCase() === words.split(' ')[check] ? save(words) : setError('That word does not match.')
              }
            />
            <Button secondary title="Show words again" disabled={busy} onPress={() => go('backup')} />
          </>
        ) : (
          <>
            <Text style={T.h1}>Import wallet</Text>
            <Field multiline value={phrase} onChangeText={setPhrase} placeholder="Seed phrase, separated by spaces" />
            {passwords}
            <Button
              title="Import"
              disabled={busy}
              onPress={() => (isValidMnemonic(phrase) ? save(phrase) : setError('Invalid seed phrase.'))}
            />
            <Button secondary title="Cancel" disabled={busy} onPress={back} />
          </>
        )}
        {busy && <ActivityIndicator color={C.text} />}
        {!!error && <Text style={[T.body, { color: C.fail }]}>{error}</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}