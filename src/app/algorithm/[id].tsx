import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { ElmoFire } from '@/components/elmo-fire';
import { TextField } from '@/components/ui/text-field';
import { AppText } from '@/components/ui/text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { FeedPost } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { buildRankContext, DEFAULT_ALGORITHM, rankFeed } from '@/services/algorithm/engine';
import { SIGNALS, type FeedAlgorithm, type SignalKey } from '@/services/algorithm/types';
import {
  BUILT_IN_ALGORITHMS,
  deleteAlgorithm,
  getActiveAlgorithmId,
  getCustomAlgorithms,
  saveAlgorithm,
  setActiveAlgorithmId,
} from '@/services/data/algorithms';
import { getFeed } from '@/services/data/feed';
import { getNetworkPeople, type NetworkMember } from '@/services/data/network';

// Importance levels keep weighting simple and legible (no slider gestures) while
// still producing a real weighted blend under the hood.
const LEVELS: { label: string; value: number }[] = [
  { label: 'Off', value: 0 },
  { label: 'Low', value: 25 },
  { label: 'Med', value: 60 },
  { label: 'High', value: 100 },
];

const ICON_CHOICES: { glyph: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { glyph: 'color-filter-outline', label: 'Blend' },
  { glyph: 'sparkles-outline', label: 'Sparkle' },
  { glyph: 'flame-outline', label: 'Hot' },
  { glyph: 'people-outline', label: 'People' },
  { glyph: 'trending-up-outline', label: 'Rising' },
  { glyph: 'compass-outline', label: 'Explore' },
  { glyph: 'heart-outline', label: 'Loved' },
  { glyph: 'bulb-outline', label: 'Ideas' },
  { glyph: 'dice-outline', label: 'Chance' },
];

const nearestLevel = (w: number) => LEVELS.reduce((a, b) => (Math.abs(b.value - w) < Math.abs(a.value - w) ? b : a)).value;
const parseList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export default function AlgorithmEditor() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  // `from` prefills a brand-new algorithm from a built-in one (duplicate-to-customize).
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const isNew = id === 'new';

  // When duplicating a built-in, seed the form's initial state from it (once).
  const seed = isNew && from ? BUILT_IN_ALGORITHMS.find((a) => a.id === from) : undefined;

  const [name, setName] = useState(() => (seed ? `${seed.name} copy` : ''));
  const [description, setDescription] = useState(() => seed?.description ?? '');
  const [icon, setIcon] = useState<keyof typeof Ionicons.glyphMap>(
    () => (seed?.icon as keyof typeof Ionicons.glyphMap) ?? 'color-filter-outline',
  );
  const [onlyMyNetwork, setOnlyMyNetwork] = useState(() => !!seed?.filters.onlyMyNetwork);
  const [mutedText, setMutedText] = useState(() => (seed?.filters.mutedKeywords ?? []).join(', '));
  const [interestsText, setInterestsText] = useState(() => (seed?.filters.interests ?? []).join(', '));
  const [weights, setWeights] = useState<Partial<Record<SignalKey, number>>>(() => seed?.weights ?? { recency: 60 });
  const [saving, setSaving] = useState(false);

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [members, setMembers] = useState<NetworkMember[]>([]);

  // Load the feed + network once to power the live preview.
  useEffect(() => {
    getFeed().then(setPosts).catch(() => {});
    getNetworkPeople().then(setMembers).catch(() => {});
  }, []);

  // Hydrate the form from storage when editing an existing custom algorithm.
  useEffect(() => {
    if (isNew) return;
    let alive = true;
    (async () => {
      const found = (await getCustomAlgorithms()).find((a) => a.id === id);
      if (!found || !alive) return;
      setName(found.name);
      setDescription(found.description ?? '');
      setIcon((found.icon as keyof typeof Ionicons.glyphMap) ?? 'color-filter-outline');
      setOnlyMyNetwork(!!found.filters.onlyMyNetwork);
      setMutedText((found.filters.mutedKeywords ?? []).join(', '));
      setInterestsText((found.filters.interests ?? []).join(', '));
      setWeights(found.weights ?? {});
    })();
    return () => {
      alive = false;
    };
  }, [id, isNew]);

  const draft: FeedAlgorithm = useMemo(
    () => ({
      id: isNew ? '' : id,
      name: name.trim() || 'Untitled',
      description: description.trim() || undefined,
      icon,
      builtIn: false,
      filters: {
        onlyMyNetwork,
        mutedKeywords: parseList(mutedText),
        interests: parseList(interestsText),
      },
      weights,
    }),
    [isNew, id, name, description, icon, onlyMyNetwork, mutedText, interestsText, weights],
  );

  const previewSalt = useMemo(() => Date.now(), []);

  const preview = useMemo(() => {
    const network = members.map((m) => m.person);
    const connectedIds = new Set(members.filter((m) => m.tie === 'connected').map((m) => m.person.id));
    const ctx = buildRankContext(user, network, connectedIds, Date.now(), previewSalt);
    return rankFeed(posts, draft, ctx).slice(0, 3);
  }, [posts, members, draft, user, previewSalt]);

  const activeSignals = SIGNALS.filter((s) => (weights[s.key] ?? 0) > 0);
  const canSave = name.trim().length > 0 && activeSignals.length > 0;

  const setLevel = (key: SignalKey, value: number) => setWeights((w) => ({ ...w, [key]: value }));

  const onSave = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      const saved = await saveAlgorithm(draft);
      await setActiveAlgorithmId(saved.id); // make the new/edited one active so its effect is visible
      router.back();
    } catch {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (isNew) return;
    try {
      await deleteAlgorithm(id);
      const active = await getActiveAlgorithmId();
      if (active === id) await setActiveAlgorithmId(DEFAULT_ALGORITHM.id);
    } finally {
      router.back();
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Cancel">
          <Ionicons name="close" size={26} color={theme.text} />
        </Pressable>
        <AppText variant="headline">{isNew ? 'New algorithm' : 'Edit algorithm'}</AppText>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. Deep work, Founders only" maxLength={60} />
          <TextField
            label="Description"
            value={description}
            onChangeText={setDescription}
            placeholder="What this algorithm surfaces (optional)"
            maxLength={140}
          />

          <AppText variant="caption" tone="tertiary" style={styles.sectionLabel}>
            ICON
          </AppText>
          <View style={styles.iconRow}>
            {ICON_CHOICES.map(({ glyph, label }) => {
              const selected = glyph === icon;
              return (
                <Pressable
                  key={glyph}
                  onPress={() => setIcon(glyph)}
                  accessibilityRole="button"
                  accessibilityLabel={`${label} icon`}
                  accessibilityState={{ selected }}
                  style={[styles.iconChoice, { backgroundColor: selected ? theme.primary : theme.surfaceSunken, borderColor: selected ? theme.primary : theme.border }]}>
                  <Ionicons name={glyph} size={18} color={selected ? theme.onPrimary : theme.textSecondary} />
                  <AppText variant="caption" color={selected ? theme.onPrimary : theme.textTertiary} style={styles.iconLabel} numberOfLines={1}>
                    {label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {/* Signals */}
          <AppText variant="caption" tone="tertiary" style={styles.sectionLabel}>
            RANK BY
          </AppText>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {SIGNALS.map((sig, i) => {
              const level = nearestLevel(weights[sig.key] ?? 0);
              return (
                <View key={sig.key} style={[styles.signal, { borderColor: theme.border, borderBottomWidth: i === SIGNALS.length - 1 ? 0 : StyleSheet.hairlineWidth }]}>
                  <View style={styles.signalHead}>
                    <View style={styles.signalEmoji}>
                      {sig.key === 'popularity' ? <ElmoFire size={22} /> : <AppText style={styles.signalGlyph}>{sig.emoji}</AppText>}
                    </View>
                    <View style={styles.flex}>
                      <AppText variant="callout">{sig.label}</AppText>
                      <AppText variant="footnote" tone="tertiary">
                        {sig.hint}
                      </AppText>
                    </View>
                  </View>
                  <View style={[styles.segment, { backgroundColor: theme.surfaceSunken }]}>
                    {LEVELS.map((lvl) => {
                      const on = level === lvl.value;
                      return (
                        <Pressable
                          key={lvl.label}
                          onPress={() => setLevel(sig.key, lvl.value)}
                          style={[styles.segItem, on && { backgroundColor: theme.primary }]}
                          accessibilityRole="button"
                          accessibilityState={{ selected: on }}>
                          <AppText variant="footnote" color={on ? theme.onPrimary : theme.textSecondary} style={styles.segLabel}>
                            {lvl.label}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>

          {/* Filters */}
          <AppText variant="caption" tone="tertiary" style={styles.sectionLabel}>
            FILTERS
          </AppText>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.filterRow, { borderColor: theme.border }]}>
              <View style={styles.flex}>
                <AppText variant="callout">Only my network</AppText>
                <AppText variant="footnote" tone="tertiary">
                  Hide posts from people you aren&apos;t connected to
                </AppText>
              </View>
              <Switch
                value={onlyMyNetwork}
                onValueChange={setOnlyMyNetwork}
                trackColor={{ true: theme.primary, false: theme.borderStrong }}
                thumbColor="#FFFFFF"
              />
            </View>
            <View style={styles.filterField}>
              <TextField
                label="Only these interests"
                value={interestsText}
                onChangeText={setInterestsText}
                placeholder="AI, Design, Climate (comma-separated)"
                autoCapitalize="none"
              />
            </View>
            <View style={styles.filterField}>
              <TextField
                label="Mute keywords"
                value={mutedText}
                onChangeText={setMutedText}
                placeholder="hiring, crypto (comma-separated)"
                autoCapitalize="none"
              />
            </View>
          </View>

          {/* Live preview */}
          <AppText variant="caption" tone="tertiary" style={styles.sectionLabel}>
            PREVIEW · TOP OF YOUR FEED
          </AppText>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {preview.length ? (
              preview.map((p, i) => (
                <View key={p.id} style={[styles.previewRow, { borderColor: theme.border, borderBottomWidth: i === preview.length - 1 ? 0 : StyleSheet.hairlineWidth }]}>
                  <AppText variant="footnote" tone="tertiary" style={styles.previewRank}>
                    {i + 1}
                  </AppText>
                  <View style={styles.flex}>
                    <AppText variant="subhead" numberOfLines={1}>
                      {p.title}
                    </AppText>
                    <AppText variant="caption" tone="tertiary" numberOfLines={1}>
                      {p.author.name} · {p.upvotes} reactions · {p.comments} comments
                    </AppText>
                  </View>
                </View>
              ))
            ) : (
              <View style={styles.previewEmpty}>
                <AppText variant="footnote" tone="tertiary" center>
                  No posts match these filters yet.
                </AppText>
              </View>
            )}
          </View>

          {!isNew ? (
            <Pressable onPress={onDelete} accessibilityRole="button" style={styles.deleteBtn} hitSlop={8}>
              <Ionicons name="trash-outline" size={18} color={theme.accent} />
              <AppText variant="callout" color={theme.accent}>
                Delete algorithm
              </AppText>
            </Pressable>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          {!canSave ? (
            <AppText variant="caption" tone="tertiary" center style={styles.saveHint}>
              {name.trim() ? 'Turn on at least one signal to rank by.' : 'Give your algorithm a name.'}
            </AppText>
          ) : null}
          <Button label={isNew ? 'Create & use' : 'Save changes'} icon="checkmark" loading={saving} disabled={!canSave} onPress={onSave} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  flex: { flex: 1 },
  header: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSpacer: { width: 26 },
  scroll: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingTop: Spacing.md, paddingBottom: Spacing.xxl, gap: Spacing.md },
  iconRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  iconChoice: {
    width: 64,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  iconLabel: { fontWeight: '700' },
  sectionLabel: { marginTop: Spacing.md, marginLeft: 2, letterSpacing: 0.6 },
  card: { borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  signal: { padding: Spacing.md, gap: Spacing.sm },
  signalHead: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  signalEmoji: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  signalGlyph: { fontSize: 20, lineHeight: 24 },
  segment: { flexDirection: 'row', borderRadius: Radius.md, padding: 3, gap: 3 },
  segItem: { flex: 1, height: 32, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  segLabel: { fontWeight: '700' },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  filterField: { padding: Spacing.md },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md },
  previewRank: { width: 16, fontWeight: '800' },
  previewEmpty: { padding: Spacing.lg },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, marginTop: Spacing.lg, paddingVertical: Spacing.md },
  footer: { paddingBottom: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.sm },
  saveHint: {},
});
