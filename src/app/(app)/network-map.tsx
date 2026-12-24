import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, type LayoutChangeEvent, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EventPickerSheet } from '@/components/network/event-picker-sheet';
import { EventTimeline } from '@/components/network/event-timeline';
import { GroupInviteModal } from '@/components/network/group-invite-modal';
import { NetworkBreadcrumb } from '@/components/network/network-breadcrumb';
import { NetworkGalaxy } from '@/components/network/network-galaxy';
import { NetworkOrbit, EVENT_ORBIT_TOP_N, type OrbitMember } from '@/components/network/network-orbit';
import { PersonRelevanceRadar } from '@/components/network/person-relevance-radar';
import { ProblemBoard } from '@/components/network/problem-board';
import { ProblemSubjects } from '@/components/network/problem-subjects';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AppText } from '@/components/ui/text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import type { Constellation, NetworkEvent, Person, RelevanceScore, User } from '@/data/types';
import { useTabRoot } from '@/hooks/use-tab-root';
import { useTheme } from '@/hooks/use-theme';
import { getEvents } from '@/services/data/events';
import { listSubjectSnapshots, type SubjectSnapshot } from '@/services/data/experts';
import { createGroupThread } from '@/services/data/groups';
import { getConversations } from '@/services/data/messages';
import { getNetworkPeople, type NetworkMember, type NetworkTie } from '@/services/data/network';
import { buildConstellations, KIND_COLOR } from '@/services/matching/clustering';
import { eventFitsViewer, eventsForConstellation, inferFocusTags, sharesFocus } from '@/services/matching/event-focus';
import { relevanceScore } from '@/services/matching/relevance';

type Level = 'galaxy' | 'orbit' | 'person';
type OrbitView = 'map' | 'timeline' | 'problems';

function OrbitSwitch({ value, onChange }: { value: OrbitView; onChange: (next: OrbitView) => void }) {
  const theme = useTheme();
  const options: { id: OrbitView; label: string }[] = [
    { id: 'map', label: 'Map' },
    { id: 'timeline', label: 'Events' },
    { id: 'problems', label: 'Problems' },
  ];
  return (
    <View style={[styles.switch, { backgroundColor: theme.surfaceSunken }]}>
      {options.map((option) => {
        const on = value === option.id;
        return (
          <Pressable
            key={option.id}
            onPress={() => onChange(option.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[
              styles.switchItem,
              on && { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <AppText variant="caption" tone={on ? 'primary' : 'tertiary'}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function formatEventDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function mapSubtitle(level: Level, orbitView: OrbitView, inviteMode: boolean): string {
  if (inviteMode) return 'Tap people to invite, then choose an event.';
  if (level === 'galaxy') return 'A relevance map of your network. Tap a constellation, or a problem by subject.';
  if (level === 'person') return 'Why this person matters — and what to do about it.';
  if (orbitView === 'problems') return 'Problems in this constellation, closest to you first.';
  if (orbitView === 'timeline') return 'Events in this constellation, soonest first.';
  return 'Closer to the center means more relevant to you right now.';
}

export default function NetworkMap() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const [canvas, setCanvas] = useState(() => Math.min(width, 440) - Spacing.xl * 2);
  const fitCanvas = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    const next = Math.max(220, Math.floor(Math.min(w, h) - 8));
    setCanvas((prev) => (Math.abs(prev - next) < 4 ? prev : next));
  };

  const [roster, setRoster] = useState<NetworkMember[]>([]);
  const [events, setEvents] = useState<NetworkEvent[]>([]);
  const [activityById, setActivityById] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);

  const [level, setLevel] = useState<Level>('galaxy');
  const [cluster, setCluster] = useState<Constellation | null>(null);
  const [person, setPerson] = useState<Person | null>(null);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [orbitView, setOrbitView] = useState<OrbitView>('map');
  const [subjects, setSubjects] = useState<SubjectSnapshot[]>([]);

  // Invite mode: multi-select people → pick an event → AI group invite → chat.
  const [inviteMode, setInviteMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [eventPickerOpen, setEventPickerOpen] = useState(false);
  const [eventOverflowOpen, setEventOverflowOpen] = useState(false);
  const [inviteEvent, setInviteEvent] = useState<NetworkEvent | null>(null);

  // Recompute the map from fresh data whenever the tab regains focus.
  // Opening a person or event and coming back keeps your place. Pressing the
  // Discover tab returns to the galaxy.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        getNetworkPeople(),
        getEvents().catch(() => [] as NetworkEvent[]),
        getConversations().catch(() => []),
        listSubjectSnapshots().catch(() => [] as SubjectSnapshot[]),
      ])
        .then(([ppl, evs, convos, snaps]) => {
          if (!active) return;
          setRoster(ppl);
          setEvents(evs);
          setActivityById(new Map(convos.map((c) => [c.person.id, c.lastAt])));
          setSubjects(snaps);
        })
        .finally(() => active && setLoading(false));
      return () => {
        active = false;
      };
    }, []),
  );

  const people = useMemo(() => roster.map((m) => m.person), [roster]);
  const tieById = useMemo(() => new Map(roster.map((m) => [m.person.id, m.tie])), [roster]);
  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const scores = useMemo<Map<string, RelevanceScore>>(
    () =>
      new Map(
        user ? people.map((p) => [p.id, relevanceScore(user, p, { lastActivityAt: activityById.get(p.id) })]) : [],
      ),
    [user, people, activityById],
  );
  const constellations = useMemo(() => (user ? buildConstellations(user, people) : []), [user, people]);

  // Events land on a constellation only when they match the viewer's city
  // (or are virtual) and at least one selected focus area — not every Luma
  // row that happens to share a city name.
  const eventsByCluster = useMemo(() => {
    const map = new Map<string, NetworkEvent[]>();
    if (!user) return map;
    for (const c of constellations) {
      const matches = eventsForConstellation(events, c, user);
      if (matches.length) map.set(c.id, matches);
    }
    return map;
  }, [constellations, events, user]);

  const members: OrbitMember[] = useMemo(() => {
    if (!cluster) return [];
    return cluster.memberIds
      .map((id) => {
        const p = peopleById.get(id);
        return p ? { person: p, overall: scores.get(id)?.overall ?? 0, tie: tieById.get(id) ?? 'suggested' } : null;
      })
      .filter((m): m is OrbitMember => m !== null);
  }, [cluster, peopleById, scores, tieById]);

  const selectedPeople = useMemo(
    () => roster.filter((m) => selectedIds.has(m.person.id)).map((m) => m.person),
    [roster, selectedIds],
  );

  const personEvents = useMemo(() => {
    if (!person || !user) return [];
    const focus = [...person.interests, cluster?.label ?? ''].filter(Boolean);
    return events
      .filter((e) => eventFitsViewer(e, user) && sharesFocus(inferFocusTags(e), focus))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .slice(0, 2);
  }, [person, cluster, events, user]);

  const goHome = useCallback(() => {
    setLevel('galaxy');
    setPerson(null);
    setOrbitView('map');
    setOverflowOpen(false);
    setEventOverflowOpen(false);
    setInviteMode(false);
    setSelectedIds((prev) => (prev.size === 0 ? prev : new Set()));
    setInviteEvent(null);
    setEventPickerOpen(false);
  }, []);
  useTabRoot(undefined, goHome);

  if (!user) return null;

  const selectCluster = (c: Constellation) => {
    setCluster(c);
    setOverflowOpen(false);
    setOrbitView('map');
    setLevel('orbit');
  };
  const openSubject = (subject: string) => {
    const match = constellations.find(
      (c) => (c.kind === 'interest' || c.kind === 'role') && sharesFocus([c.label], [subject]),
    );
    if (match) {
      setCluster(match);
      setOverflowOpen(false);
      setPerson(null);
      exitInvite();
      setOrbitView('problems');
      setLevel('orbit');
      return;
    }
    router.push(`/problems?subject=${encodeURIComponent(subject)}` as Href);
  };
  const selectPerson = (p: Person) => {
    setPerson(p);
    setLevel('person');
  };
  const jump = (index: number) => {
    if (index === 0) {
      goHome();
    } else if (index === 1) {
      setLevel('orbit');
      setPerson(null);
      setOverflowOpen(false);
    }
  };

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const selectedCountFor = (c: Constellation) => c.memberIds.filter((id) => selectedIds.has(id)).length;
  const exitInvite = () => {
    setInviteMode(false);
    setSelectedIds(new Set());
    setInviteEvent(null);
    setEventPickerOpen(false);
  };
  const startGroup = async (message: string) => {
    if (!inviteEvent || selectedPeople.length === 0) return;
    // A failure propagates to the invite sheet, which stays open and says why.
    const threadId = await createGroupThread({
      title: inviteEvent.title,
      eventId: inviteEvent.id,
      members: selectedPeople,
      firstMessage: message,
    });
    exitInvite();
    router.push(`/group/${threadId}` as Href);
  };

  const clusterColor = cluster ? theme[KIND_COLOR[cluster.kind]] : theme.primary;
  const clusterEvents = cluster ? (eventsByCluster.get(cluster.id) ?? []) : [];

  function getBreadcrumbs() {
    const crumbs = [{ key: 'root', label: 'Discover' }];
    if (level !== 'galaxy' && cluster) crumbs.push({ key: 'cluster', label: cluster.label });
    if (level === 'person' && person) crumbs.push({ key: 'person', label: person.name.split(' ')[0] });

    return crumbs;
  }

  function renderHeaderActions(user: User) {
    return (
      <View style={styles.headerActions}>
        <Pressable
          onPress={() => router.push('/messages' as Href)}
          accessibilityLabel="Messages"
          style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="chatbubble-ellipses-outline" size={18} color={theme.text} />
        </Pressable>
        {level === 'orbit' && orbitView !== 'problems' ? (
          <Pressable
            onPress={() => (inviteMode ? exitInvite() : setInviteMode(true))}
            accessibilityLabel={inviteMode ? 'Cancel invite' : 'Invite people to an event'}
            style={[
              styles.iconBtn,
              { backgroundColor: inviteMode ? theme.primary : theme.surface, borderColor: theme.border },
            ]}>
            <Ionicons
              name={inviteMode ? 'close' : 'paper-plane-outline'}
              size={18}
              color={inviteMode ? theme.onPrimary : theme.text}
            />
          </Pressable>
        ) : null}
        <Pressable onPress={() => router.push('/(app)/profile' as Href)} accessibilityLabel="Your profile" hitSlop={6}>
          <Avatar name={user.name} uri={user.avatar} size={40} />
        </Pressable>
      </View>
    );
  }

  function renderHeader(user: User) {
    // Key for the node badges: how each person is tied to you.
    const tieKey: { tie: NetworkTie; icon: keyof typeof Ionicons.glyphMap; color: string; label: string }[] = [
      { tie: 'connected', icon: 'checkmark', color: theme.success, label: 'Connected' },
      { tie: 'requested', icon: 'time', color: theme.warning, label: 'Requested' },
      { tie: 'suggested', icon: 'sparkles', color: theme.primary, label: 'Suggested' },
    ];
    const showLegend =
      !loading && constellations.length > 0 && (level === 'galaxy' || (level === 'orbit' && orbitView === 'map'));
    return (
      <SafeAreaView edges={['top']} style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.flex}>
            <AppText variant="title1" rounded>
              Discover
            </AppText>
            <AppText variant="footnote" tone="secondary" style={styles.subtitle}>
              {mapSubtitle(level, orbitView, inviteMode)}
            </AppText>
          </View>
          {renderHeaderActions(user)}
        </View>
        <View style={styles.breadcrumbRow}>
          <View style={styles.flex}>
            <NetworkBreadcrumb crumbs={getBreadcrumbs()} onJump={jump} />
          </View>
        </View>
        {level === 'orbit' && cluster ? (
          <OrbitSwitch
            value={orbitView}
            onChange={(next) => {
              setOverflowOpen(false);
              if (next === 'problems') exitInvite();
              setOrbitView(next);
            }}
          />
        ) : null}
        {level === 'galaxy' && !loading ? <ProblemSubjects snapshots={subjects} onOpen={openSubject} /> : null}
        {showLegend ? (
          <View style={styles.legend}>
            {tieKey.map((k) => (
              <View key={k.tie} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: k.color }]}>
                  <Ionicons name={k.icon} size={9} color="#FFFFFF" />
                </View>
                <AppText variant="caption" tone="tertiary">
                  {k.label}
                </AppText>
              </View>
            ))}
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: theme.event }]}>
                <Ionicons name="calendar" size={9} color="#FFFFFF" />
              </View>
              <AppText variant="caption" tone="tertiary">
                Events
              </AppText>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: theme.attending }]}>
                <Ionicons name="checkmark" size={9} color="#FFFFFF" />
              </View>
              <AppText variant="caption" tone="tertiary">
                Attending
              </AppText>
            </View>
          </View>
        ) : null}
      </SafeAreaView>
    );
  }

  function renderOrbit(user: User, cluster: Constellation) {
    if (orbitView === 'problems')
      return (
        <ProblemBoard
          subject={cluster.kind === 'interest' || cluster.kind === 'role' ? cluster.label : null}
          memberIds={cluster.memberIds}
          viewer={user}
          onOpenSubject={openSubject}
        />
      );
    if (orbitView === 'timeline')
      return (
        <EventTimeline
          events={clusterEvents}
          emptyLabel={`No events tagged ${cluster.label} yet.`}
          onSelect={(e) => router.push(`/event/${e.id}` as Href)}
        />
      );
    if (overflowOpen)
      return (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {members.map((m) => (
            <Pressable
              key={m.person.id}
              onPress={() => selectPerson(m.person)}
              style={({ pressed }) => [styles.listRow, { borderColor: theme.border }, pressed && { opacity: 0.6 }]}>
              <Avatar name={m.person.name} uri={m.person.avatar} size={44} />
              <View style={styles.flex}>
                <AppText variant="callout">{m.person.name}</AppText>
                <AppText variant="footnote" tone="secondary" numberOfLines={1}>
                  {m.person.headline}
                </AppText>
              </View>
              <AppText variant="footnote" color={clusterColor}>
                {m.overall}%
              </AppText>
            </Pressable>
          ))}
        </ScrollView>
      );
    return (
      <View style={styles.center} onLayout={fitCanvas}>
        <NetworkOrbit
          width={canvas}
          height={canvas}
          user={user}
          constellation={cluster}
          members={members}
          events={clusterEvents}
          inviteMode={inviteMode}
          selectedIds={selectedIds}
          onToggleSelect={toggleSelect}
          onSelectPerson={selectPerson}
          onSelectEvent={(e) => router.push(`/event/${e.id}` as Href)}
          onOverflow={() => setOverflowOpen(true)}
          onEventOverflow={() => setEventOverflowOpen(true)}
        />
      </View>
    );
  }

  function renderPerson(user: User, person: Person) {
    return (
      <ScrollView contentContainerStyle={styles.detail} showsVerticalScrollIndicator={false}>
        <View style={styles.personHead}>
          <Avatar name={person.name} uri={person.avatar} size={72} ring={clusterColor} />
          <AppText variant="title3" rounded style={styles.personName}>
            {person.name}
          </AppText>
          <AppText variant="subhead" tone="secondary" center>
            {person.headline}
          </AppText>
          <View style={[styles.scorePill, { backgroundColor: theme.surfaceSunken }]}>
            <Ionicons name="pulse" size={14} color={clusterColor} />
            <AppText variant="footnote" color={clusterColor}>
              {scores.get(person.id)?.overall ?? 0}% match
            </AppText>
          </View>
        </View>

        <Card padded style={styles.radarCard}>
          <AppText variant="headline" style={styles.cardTitle}>
            Why you match
          </AppText>
          <PersonRelevanceRadar score={scores.get(person.id) ?? relevanceScore(user, person)} color={clusterColor} />
        </Card>

        {personEvents.length > 0 ? (
          <Card padded style={styles.radarCard}>
            <AppText variant="headline" style={styles.cardTitle}>
              Where your paths could cross
            </AppText>
            <View style={styles.events}>
              {personEvents.map((e) => (
                <Pressable
                  key={e.id}
                  onPress={() => router.push(`/event/${e.id}` as Href)}
                  style={({ pressed }) => [styles.eventRow, pressed && { opacity: 0.6 }]}>
                  <Image source={{ uri: e.cover }} style={styles.eventThumb} contentFit="cover" />
                  <View style={styles.flex}>
                    <AppText variant="callout" numberOfLines={1}>
                      {e.title}
                    </AppText>
                    <AppText variant="footnote" tone="secondary">
                      {formatEventDate(e.startsAt)} · {e.city}
                    </AppText>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={theme.textTertiary} />
                </Pressable>
              ))}
            </View>
          </Card>
        ) : null}

        <View style={styles.actions}>
          <Button
            label="Message"
            icon="chatbubble-ellipses-outline"
            onPress={() => router.push(`/chat/${person.id}` as Href)}
          />
          <Button
            label="View full profile"
            variant="secondary"
            icon="person-outline"
            onPress={() => router.push(`/person/${person.id}` as Href)}
          />
        </View>
      </ScrollView>
    );
  }

  function renderMap(user: User) {
    if (loading)
      return (
        <View style={styles.center}>
          <ActivityIndicator color={theme.primary} />
        </View>
      );
    if (constellations.length === 0)
      return (
        <View style={styles.center}>
          <Ionicons name="planet-outline" size={56} color={theme.textTertiary} />
          <AppText variant="title3" center style={styles.emptyTitle}>
            Your map is taking shape
          </AppText>
          <AppText variant="subhead" tone="secondary" center style={styles.emptyBody}>
            Connect with a few more people and shared themes will cluster into constellations here.
          </AppText>
          <Button label="Find people" icon="compass-outline" onPress={() => router.push('/(app)/discover' as Href)} />
        </View>
      );
    if (level === 'galaxy')
      return (
        <View style={styles.center} onLayout={fitCanvas}>
          <NetworkGalaxy
            width={canvas}
            height={canvas}
            user={user}
            constellations={constellations}
            eventsByCluster={eventsByCluster}
            inviteMode={inviteMode}
            selectedCountFor={selectedCountFor}
            onSelect={selectCluster}
          />
        </View>
      );
    if (level === 'orbit' && cluster) return renderOrbit(user, cluster);
    if (level === 'person' && person) return renderPerson(user, person);
    return null;
  }

  function renderInvitations(user: User) {
    return (
      <>
        {inviteMode ? (
          <View style={[styles.inviteBar, { backgroundColor: theme.surfaceElevated, borderTopColor: theme.border }]}>
            <View style={styles.flex}>
              <AppText variant="headline">
                {selectedPeople.length} {selectedPeople.length === 1 ? 'person' : 'people'} selected
              </AppText>
              <AppText variant="footnote" tone="tertiary" numberOfLines={1}>
                {selectedPeople.length > 0 ? 'Add more, or choose an event' : 'Tap people to add them'}
              </AppText>
            </View>
            <View style={styles.inviteBtn}>
              <Button
                label="Choose event"
                icon="calendar-outline"
                disabled={selectedPeople.length === 0}
                onPress={() => setEventPickerOpen(true)}
              />
            </View>
          </View>
        ) : null}

        <EventPickerSheet
          visible={eventPickerOpen}
          events={clusterEvents}
          onClose={() => setEventPickerOpen(false)}
          onPick={(e) => {
            setEventPickerOpen(false);
            setInviteEvent(e);
          }}
        />
        <EventPickerSheet
          visible={eventOverflowOpen}
          title={cluster ? `More in ${cluster.label}` : 'More events'}
          emptyLabel="No more events in this constellation."
          events={clusterEvents.slice(EVENT_ORBIT_TOP_N)}
          onClose={() => setEventOverflowOpen(false)}
          onPick={(e) => {
            setEventOverflowOpen(false);
            router.push(`/event/${e.id}` as Href);
          }}
        />
        <GroupInviteModal
          visible={inviteEvent !== null}
          user={user}
          people={selectedPeople}
          event={inviteEvent}
          onClose={() => setInviteEvent(null)}
          onStart={startGroup}
        />
      </>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      {renderHeader(user)}

      {renderMap(user)}

      {renderInvitations(user)}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  subtitle: { marginTop: 2 },
  inviteBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xxl,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inviteBtn: { minWidth: 150 },
  breadcrumb: { marginTop: Spacing.md },
  breadcrumbRow: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  switch: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    borderRadius: Radius.pill,
    padding: 3,
  },
  switchItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md, marginTop: Spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  legendDot: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl, gap: Spacing.sm },
  emptyTitle: { marginTop: Spacing.sm },
  emptyBody: { marginBottom: Spacing.md },
  flex: { flex: 1 },
  list: { padding: Spacing.xl, gap: Spacing.sm, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  detail: {
    padding: Spacing.xl,
    gap: Spacing.lg,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingBottom: Spacing.huge,
  },
  personHead: { alignItems: 'center', gap: Spacing.xs },
  personName: { marginTop: Spacing.sm },
  scorePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    marginTop: Spacing.sm,
  },
  radarCard: { gap: Spacing.md },
  cardTitle: { marginBottom: Spacing.xs },
  events: { gap: Spacing.sm },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  eventThumb: { width: 44, height: 44, borderRadius: Radius.md, backgroundColor: '#0002' },
  actions: { gap: Spacing.sm },
});
