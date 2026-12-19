import { Ionicons } from '@expo/vector-icons';
import { type Href, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/ui/load-error';
import { AppText } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import type { Person } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { findPeople, inviteFrom } from '@/services/data/find-people';
import { parseInviteCode } from '@/utils/invite-code';

type Found = { query: string; people: Person[]; invite: { code: string; from: Person } | null; failed: boolean };

/** Look up someone you already know, or use the invite code they sent you. */
export default function FindPeople() {
  const theme = useTheme();
  const router = useRouter();
  const [text, setText] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [found, setFound] = useState<Found | null>(null);

  const query = text.trim();
  const ready = query.length >= 2;

  useEffect(() => {
    if (!ready) return;
    let active = true;
    // Wait for a pause in typing, and ignore answers to earlier searches.
    const timer = setTimeout(async () => {
      const code = parseInviteCode(query);
      try {
        const [people, from] = await Promise.all([findPeople(query), code ? inviteFrom(code) : null]);
        if (active) setFound({ query, people, invite: code && from ? { code, from } : null, failed: false });
      } catch {
        if (active) setFound({ query, people: [], invite: null, failed: true });
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, ready, attempt]);

  const current = ready && found?.query === query ? found : null;

  const retry = () => {
    setFound(null);
    setAttempt((n) => n + 1);
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={26} color={theme.text} />
          </Pressable>
        </View>
        <AppText variant="title1" rounded>
          Find someone
        </AppText>
        <View style={styles.search}>
          <TextField
            icon="search"
            value={text}
            onChangeText={setText}
            placeholder="Name, email, phone, or invite code"
            accessibilityLabel="Name, email, phone, or invite code"
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            maxLength={254}
          />
        </View>

        <FlatList
          style={styles.flex}
          data={current?.people ?? []}
          keyExtractor={(person) => person.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            current?.invite ? (
              <PersonRow
                person={current.invite.from}
                detail="Sent you this invite"
                onPress={() => router.push(`/invite/${current.invite!.code}` as Href)}
              />
            ) : null
          }
          renderItem={({ item }) => (
            <PersonRow
              person={item}
              detail={[item.headline, item.company].filter(Boolean).join(' · ')}
              onPress={() => router.push(`/person/${item.id}` as Href)}
            />
          )}
          ListEmptyComponent={
            !ready ? (
              <AppText variant="subhead" tone="secondary">
                Type a full email address or phone number to find someone that way.
              </AppText>
            ) : !current ? (
              <ActivityIndicator color={theme.primary} />
            ) : current.failed ? (
              <LoadError what="your search" onRetry={retry} />
            ) : current.invite ? null : (
              <View style={styles.empty}>
                <AppText variant="subhead" tone="secondary">
                  {`No one found for "${current.query}". They may not be on Sidebarr, or their profile is private.`}
                </AppText>
                <Button
                  label="Invite Friends"
                  icon="person-add"
                  variant="secondary"
                  onPress={() => router.replace('/invite-friends' as Href)}
                />
              </View>
            )
          }
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PersonRow({ person, detail, onPress }: { person: Person; detail: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={person.name}
      style={({ pressed }) => [styles.row, { borderBottomColor: theme.border, opacity: pressed ? 0.6 : 1 }]}>
      <Avatar name={person.name} uri={person.avatar} size={48} />
      <View style={styles.flex}>
        <AppText variant="headline" numberOfLines={1}>
          {person.name}
        </AppText>
        {detail ? (
          <AppText variant="footnote" tone="secondary" numberOfLines={1}>
            {detail}
          </AppText>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  flex: { flex: 1 },
  header: { height: 44, justifyContent: 'center' },
  search: { marginTop: Spacing.md },
  list: { paddingVertical: Spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  empty: { gap: Spacing.lg },
});
