// Home "Analyze": sends the shown data to the Jetson brain, shows its summary and findings, and answers questions (/ask).
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../theme/Text';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';

import { useTheme } from '../../theme';
import { SPACE, TYPE } from '../../theme/soft';
import type { Contact } from '../../types';
import { useBlocking } from '../blocking';
import {
  analyzeSnapshot, ASK_CHIPS, askBrain, type AskReply, BRAIN_LABEL, type BrainFinding, MAX_QUESTION, type BrainReply, blockDomainsOf, buildSnapshot, explainFinding,
  type ExplainKind, type ExplainReply, loadBrainUrl, onBrainUrl, type ReportData, type Severity,
} from '../brain';
import { useSource } from '../live';
import { useReport } from '../privacyReport';
import { Card } from './Card';
import { Pill, SoftButton, type Tone } from './parts';

const SHOWN = 3;
const tone: Record<Severity, Tone> = { high: 'danger', medium: 'accent', low: 'neutral' };
const fade = FadeIn.duration(220).reduceMotion(ReduceMotion.System);
const errText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export function useBrainUrl(): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void loadBrainUrl().then((u) => live && setUrl(u));
    const off = onBrainUrl(setUrl);
    return () => { live = false; off(); };
  }, []);
  return url;
}

export function BrainCard({ contacts, demo }: { contacts: Contact[]; demo: boolean }) {
  const c = useTheme().colors;
  const url = useBrainUrl();
  const b = useBlocking();
  const src = useSource();
  const canBlock = !demo && src !== 'demo' && b.available;
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<BrainReply | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const { state: rs } = useReport();
  const report = rs.kind === 'ready' ? rs.report : null;

  const run = async () => {
    if (!url) return;
    setBusy(true);
    setError(null);
    try {
      setReply(await analyzeSnapshot(url, buildSnapshot(contacts, { demo, blocked: canBlock ? b.list : [], report })));
      setAll(false);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  if (url === undefined) return null;
  const findings = reply ? (all ? reply.findings : reply.findings.slice(0, SHOWN)) : [];

  return (
    <Card index={3} style={styles.card}>
      <Text style={[TYPE.headline, { color: c.text }]} accessibilityRole="header">Jetson brain</Text>
      {!url ? (
        <>
          <Text style={[TYPE.body, { color: c.muted }]}>Add your Jetson's address in Settings to get a plain-language check of this data.</Text>
          <SoftButton label="Open Settings" icon="gearshape" onPress={() => router.navigate('/settings')} />
        </>
      ) : (
        <>
          <Text style={[TYPE.footnote, { color: c.muted }]}>
            {`Analyze and Ask send ${demo ? 'the demo lookups' : 'the lookups shown here and your block list'}, plus any imported App Privacy Report (apps, domains, permission uses), to ${url} over plain HTTP. It is not encrypted, so others on that network could read it.`}
          </Text>
          {busy ? (
            <View style={styles.row}><ActivityIndicator color={c.muted} /><Text style={[TYPE.body, { color: c.muted }]}>Asking the Jetson…</Text></View>
          ) : (
            <SoftButton label={reply ? 'Analyze again' : 'Analyze with Jetson'} icon="sparkles" primary onPress={() => void run()} />
          )}
          {error ? <Text style={[TYPE.footnote, { color: c.danger }]}>{error}</Text> : null}
          {report ? null : (
            <Pressable accessibilityRole="link" onPress={() => router.push('/apps')} hitSlop={8}>
              <Text style={[TYPE.footnote, { color: c.accent }]}>Import your App Privacy Report to see permission + tracker links</Text>
            </Pressable>
          )}
        </>
      )}
      {reply && url ? (
        <Animated.View entering={fade} style={styles.gap}>
          {demo ? <Text style={[TYPE.footnote, { color: c.demoText }]}>Based on demo data</Text> : null}
          <Text style={[TYPE.body, { color: c.text }]}>{reply.summary}</Text>
          <Text style={[TYPE.footnote, { color: c.muted }]}>{reply.ai ? BRAIN_LABEL : 'Standard summary (not written by the AI)'}</Text>
          {findings.map((f) => <FindingCard key={f.id} f={f} url={url} canBlock={canBlock} />)}
          {reply.findings.length === 0 ? <Text style={[TYPE.body, { color: c.muted }]}>No known signs found in this data.</Text> : null}
          {reply.findings.length > SHOWN ? (
            <SoftButton label={all ? 'Show fewer' : `Show all (${reply.findings.length})`} onPress={() => setAll((v) => !v)} />
          ) : null}
        </Animated.View>
      ) : null}
      {url ? <AskBox url={url} contacts={contacts} demo={demo} blocked={canBlock ? b.list : []} report={report} /> : null}
    </Card>
  );
}

// Chip answers and fact sentences come straight from the data; busy / "can't see" texts get no label.
const NO_LABEL = ["I can't see that in your data.", 'The Jetson is busy, try again.'];
const askLabel = (r: AskReply) => (r.ai && !NO_LABEL.includes(r.answer) ? BRAIN_LABEL : NO_LABEL.includes(r.answer) ? null : 'From your data');

function AskBox({ url, contacts, demo, blocked, report }: { url: string; contacts: Contact[]; demo: boolean; blocked: string[]; report: ReportData | null }) {
  const t = useTheme();
  const c = t.colors;
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState<string | null>(null);
  const [reply, setReply] = useState<AskReply | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    setReply(null);
    setAsked(text);
    try {
      setReply(await askBrain(url, text, buildSnapshot(contacts, { demo, blocked, report })));
      setQ('');
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.gap}>
      <Text style={[TYPE.headline, { color: c.text }]} accessibilityRole="header">Ask about your data</Text>
      <View style={styles.buttons}>
        {ASK_CHIPS.map((chip) => <SmallButton key={chip} label={chip} onPress={() => { setQ(chip); void ask(chip); }} disabled={busy} />)}
      </View>
      <View style={styles.row}>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Ask about your data"
          placeholderTextColor={c.faint}
          maxLength={MAX_QUESTION}
          returnKeyType="send"
          onSubmitEditing={() => void ask(q)}
          editable={!busy}
          accessibilityLabel="Ask about your data"
          style={[styles.input, { color: c.text, backgroundColor: c.surface, borderColor: c.separator }]}
        />
        <SmallButton label="Ask" active onPress={() => void ask(q)} disabled={busy || !q.trim()} />
      </View>
      {busy ? (
        <View style={styles.row}><ActivityIndicator color={c.muted} /><Text style={[TYPE.body, { color: c.muted }]}>Asking the Jetson…</Text></View>
      ) : null}
      {error ? <Text style={[TYPE.footnote, { color: c.danger }]} accessibilityLiveRegion="polite">{error}</Text> : null}
      {reply && asked ? (
        <Animated.View entering={fade} style={[styles.bubble, { backgroundColor: c.track }]} accessibilityLiveRegion="polite">
          <Text style={[TYPE.footnote, { color: c.muted }]}>{asked}</Text>
          <Text style={[TYPE.body, { color: c.text }]}>{reply.answer}</Text>
          {demo ? <Text style={[TYPE.footnote, { color: c.demoText }]}>Based on demo data</Text> : null}
          {askLabel(reply) ? <Text style={[TYPE.footnote, { color: c.muted }]}>{askLabel(reply)}</Text> : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

function FindingCard({ f, url, canBlock }: { f: BrainFinding; url: string; canBlock: boolean }) {
  const t = useTheme();
  const c = t.colors;
  const b = useBlocking();
  const [open, setOpen] = useState<ExplainKind | null>(null);
  const [busy, setBusy] = useState<ExplainKind | null>(null);
  const [text, setText] = useState<Partial<Record<ExplainKind, ExplainReply>>>({});
  const [error, setError] = useState<string | null>(null);
  const domains = blockDomainsOf(f, canBlock);

  const ask = async (kind: ExplainKind) => {
    if (open === kind) return setOpen(null);
    setError(null);
    if (text[kind]) return setOpen(kind);
    setBusy(kind);
    try {
      const r = await explainFinding(url, f, kind);
      setText((x) => ({ ...x, [kind]: r }));
      setOpen(kind);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(null);
    }
  };

  const block = () => {
    const list = domains.slice(0, 5).join(', ') + (domains.length > 5 ? ` and ${domains.length - 5} more` : '');
    Alert.alert(`Block ${domains.length === 1 ? domains[0] : `${domains.length} domains`}?`, `${list}\n\nThis blocks them for every app on this phone and can break features that need them. You can undo it on the company page.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: () => void Promise.all(domains.map((d) => b.block(d))) },
    ]);
  };

  const shown = open ? text[open] : undefined;
  return (
    <View style={[styles.finding, { backgroundColor: c.track }]}>
      <View style={styles.row}>
        <Pill label={f.severity === 'high' ? 'High' : f.severity === 'medium' ? 'Medium' : 'Low'} tone={tone[f.severity] ?? 'neutral'} />
        <Text style={[TYPE.headline, { color: c.text, flex: 1 }]}>{f.title}</Text>
      </View>
      <View style={styles.buttons}>
        <SmallButton label="Why it matters" active={open === 'why'} busy={busy === 'why'} onPress={() => void ask('why')} />
        <SmallButton label="How to fix" active={open === 'fix'} busy={busy === 'fix'} onPress={() => void ask('fix')} />
        {domains.length ? <SmallButton label="Block" danger onPress={block} /> : null}
      </View>
      {busy ? <Text style={[TYPE.footnote, { color: c.muted }]}>Asking the Jetson…</Text> : null}
      {error ? <Text style={[TYPE.footnote, { color: c.danger }]}>{error}</Text> : null}
      {shown ? (
        <Animated.View entering={fade} style={styles.gap}>
          {shown.kind === 'why'
            ? <Text style={[TYPE.body, { color: c.text }]}>{shown.text[0]}</Text>
            : shown.text.map((s, i) => <Text key={i} style={[TYPE.body, { color: c.text }]}>{`${i + 1}. ${s}`}</Text>)}
          <Text style={[TYPE.footnote, { color: c.muted }]}>{shown.ai ? BRAIN_LABEL : 'Standard explanation'}</Text>
          {shown.kind === 'fix' && f.action && !domains.length ? <Text style={[TYPE.footnote, { color: c.muted }]}>Block is not available here: demo data never blocks, and blocking needs the Mycelium server or NextDNS.</Text> : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

function SmallButton({ label, onPress, active, busy, danger, disabled }: { label: string; onPress: () => void; active?: boolean; busy?: boolean; danger?: boolean; disabled?: boolean }) {
  const c = useTheme().colors;
  const fg = danger ? c.danger : active ? c.onAccent : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: danger || disabled !== undefined ? undefined : !!active, busy: !!busy, disabled: !!disabled }}
      onPress={onPress}
      disabled={busy || disabled}
      style={({ pressed }) => [styles.small, { backgroundColor: active ? c.accent : c.surface, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}
    >
      {busy ? <ActivityIndicator size="small" color={c.muted} /> : <Text style={[styles.smallText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACE.m - 4, padding: SPACE.l },
  gap: { gap: SPACE.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  finding: { gap: SPACE.s, padding: SPACE.m, borderRadius: 16, borderCurve: 'continuous' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.s },
  small: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  smallText: { fontSize: 15, fontWeight: '600' },
  input: { flex: 1, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, fontSize: 17 },
  bubble: { gap: SPACE.s - 2, padding: SPACE.m, borderRadius: 16, borderCurve: 'continuous' },
});
