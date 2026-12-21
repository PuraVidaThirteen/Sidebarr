import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AppText } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { inviteMessage } from '@/services/data/contacts';
import { getMyInviteCode } from '@/services/data/find-people';
import { inviteUrl, searchFriends, typedMethod, type Friend, type InviteMethod } from '@/services/invite/friends';
import {
  askForContacts,
  chooseMoreContacts,
  contactsAccess,
  readFriends,
  type ContactsAccess,
} from '@/services/invite/phone-contacts';

async function shareInvite(message: string) {
  if (Platform.OS !== 'web') {
    await Share.share({ message });
    return;
  }
  if (navigator.share) await navigator.share({ text: message });
  else await navigator.clipboard.writeText(message);
}

export default function InviteFriends() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [access, setAccess] = useState<ContactsAccess | null>(null);
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);

  // Without a code the invite still works; it just doesn't connect you.
  useEffect(() => {
    getMyInviteCode()
      .then(setCode)
      .catch(() => {});
  }, []);

  const apply = useCallback(async (next: ContactsAccess) => {
    setAccess(next);
    if (next === 'all' || next === 'limited') setFriends(await readFriends());
    else setFriends(null);
  }, []);

  // Check again on return, in case access was changed in the phone's settings.
  useEffect(() => {
    const refresh = () => {
      contactsAccess()
        .then(apply)
        .catch(() => setError("Couldn't read your contacts. You can still type a number or email."));
    };
    refresh();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => sub.remove();
  }, [apply]);

  const typed = typedMethod(query);
  const visible = useMemo(() => searchFriends(friends ?? [], query), [friends, query]);

  const findContacts = async () => {
    setError(null);
    try {
      if (access === 'denied') await Linking.openSettings();
      else await apply(await askForContacts());
    } catch {
      setError("Couldn't open your contacts. You can still type a number or email.");
    }
  };

  const chooseMore = async () => {
    try {
      await chooseMoreContacts();
      setFriends(await readFriends());
    } catch {
      setError("Couldn't open the contact picker. Try again.");
    }
  };

  const share = async (message: string) => {
    setError(null);
    try {
      await shareInvite(message);
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) setError("Couldn't open sharing. Try again.");
    }
  };

  const invite = async (method: InviteMethod, name?: string) => {
    setError(null);
    const message = inviteMessage(name ? [name] : [], code, Platform.OS === 'android');
    try {
      await Linking.openURL(inviteUrl(method, message, Platform.OS));
    } catch {
      await share(message); // no Messages or Mail set up on this device
    }
  };

  const press = (friend: Friend) => {
    // A contact with no name is listed by its number, which isn't a greeting.
    if (friend.methods.length === 1) invite(friend.methods[0], nameOf(friend));
    else setOpenId((id) => (id === friend.id ? null : friend.id));
  };

  const reading = (access === 'all' || access === 'limited') && friends === null && !error;

  const header = (
    <View style={styles.listHeader}>
      {typed ? (
        <MethodRow method={typed} prefix={typed.kind === 'phone' ? 'Text' : 'Email'} onPress={() => invite(typed)} />
      ) : null}
      {access === 'ask' || access === 'denied' ? (
        <Card padded style={styles.access}>
          <AppText variant="headline">Find friends in your contacts</AppText>
          <AppText variant="footnote" tone="secondary">
            Your contacts stay on this phone. Sidebarr doesn&apos;t upload them or message anyone.
          </AppText>
          <Button
            label={access === 'denied' ? 'Open Settings' : 'Continue'}
            icon="people-outline"
            variant="secondary"
            onPress={findContacts}
          />
        </Card>
      ) : null}
      {access === 'limited' ? (
        <Pressable onPress={chooseMore} accessibilityRole="button" hitSlop={8}>
          <AppText variant="footnote" tone="primary">
            You&apos;re sharing some contacts. Choose more
          </AppText>
        </Pressable>
      ) : null}
      {reading ? <ActivityIndicator color={theme.primary} /> : null}
    </View>
  );

  const empty =
    friends === null || typed ? null : (
      <AppText variant="subhead" tone="secondary">
        {query.trim()
          ? 'No contact matches that. Type their phone number or email instead.'
          : 'No contacts with a phone number or email.'}
      </AppText>
    );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={26} color={theme.text} />
          </Pressable>
        </View>
        <AppText variant="title1" rounded>
          Invite Friends
        </AppText>
        <View style={styles.search}>
          <TextField
            icon="search"
            value={query}
            onChangeText={setQuery}
            placeholder={Platform.OS === 'android' ? 'Phone number or email' : 'Name, phone number, or email'}
            accessibilityLabel={Platform.OS === 'android' ? 'Phone number or email' : 'Name, phone number, or email'}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          {error ? (
            <AppText variant="footnote" tone="accent">
              {error}
            </AppText>
          ) : null}
        </View>

        <FlatList
          style={styles.flex}
          data={visible}
          keyExtractor={(friend) => friend.id}
          extraData={openId}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.list}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          renderItem={({ item }) => {
            const many = item.methods.length > 1;
            const open = many && openId === item.id;
            return (
              <View style={[styles.friend, { borderBottomColor: theme.border }]}>
                <Pressable
                  onPress={() => press(item)}
                  style={styles.row}
                  accessibilityRole="button"
                  accessibilityState={many ? { expanded: open } : undefined}
                  accessibilityLabel={`Invite ${item.name}`}>
                  <Avatar name={item.name} size={44} />
                  <View style={styles.flex}>
                    <AppText variant="callout" numberOfLines={1}>
                      {item.name}
                    </AppText>
                    <AppText variant="footnote" tone="secondary" numberOfLines={1}>
                      {many ? `${item.methods.length} ways to reach them` : item.methods[0].value}
                    </AppText>
                  </View>
                  <Ionicons
                    name={many ? (open ? 'chevron-up' : 'chevron-down') : 'paper-plane-outline'}
                    size={20}
                    color={theme.primary}
                  />
                </Pressable>
                {open
                  ? item.methods.map((method) => (
                      <MethodRow
                        key={`${method.kind}:${method.value}`}
                        method={method}
                        prefix={method.label}
                        onPress={() => invite(method, nameOf(item))}
                      />
                    ))
                  : null}
              </View>
            );
          }}
        />

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.lg) }]}>
          <Button
            label="Share invite another way"
            icon="share-outline"
            variant="secondary"
            onPress={() => share(inviteMessage([], code, Platform.OS === 'android'))}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function nameOf(friend: Friend): string | undefined {
  return friend.name === friend.methods[0]?.value ? undefined : friend.name;
}

function MethodRow({ method, prefix, onPress }: { method: InviteMethod; prefix?: string; onPress: () => void }) {
  const theme = useTheme();
  const phone = method.kind === 'phone';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${phone ? 'Text' : 'Email'} ${method.value}`}
      style={({ pressed }) => [styles.method, { opacity: pressed ? 0.6 : 1 }]}>
      <Ionicons name={phone ? 'chatbubble-outline' : 'mail-outline'} size={20} color={theme.primary} />
      <AppText variant="callout" numberOfLines={1} style={styles.flex}>
        {prefix ? `${prefix} ` : ''}
        {method.value}
      </AppText>
      <Ionicons name="paper-plane-outline" size={18} color={theme.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Spacing.xl },
  flex: { flex: 1 },
  header: { height: 44, justifyContent: 'center' },
  search: { marginTop: Spacing.md, gap: Spacing.sm },
  list: { paddingBottom: Spacing.lg },
  listHeader: { paddingVertical: Spacing.md, gap: Spacing.md },
  access: { gap: Spacing.md },
  friend: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  method: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 44, paddingLeft: Spacing.sm },
  footer: { paddingTop: Spacing.sm },
});
