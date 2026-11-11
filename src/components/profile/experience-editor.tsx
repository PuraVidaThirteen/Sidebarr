import { Pressable, StyleSheet, View } from 'react-native';

import { Tag } from '@/components/ui/tag';
import { TextField } from '@/components/ui/text-field';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  MAX_EXPERIENCE,
  MAX_SUMMARY,
  blankExperienceDraft,
  type ExperienceDraft,
} from '@/services/profile/outline';

export function ExperienceEditor({
  drafts,
  onChange,
}: {
  drafts: ExperienceDraft[];
  onChange: (next: ExperienceDraft[]) => void;
}) {
  const theme = useTheme();

  const update = (id: string, patch: Partial<ExperienceDraft>) =>
    onChange(drafts.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)));

  return (
    <View style={styles.wrap}>
      <AppText variant="subhead" tone="secondary">
        Experience
      </AppText>
      <AppText variant="footnote" tone="tertiary">
        Up to {MAX_EXPERIENCE} roles. Title, organization, years, and one sentence about the work.
      </AppText>
      {drafts.map((draft, index) => (
        <View key={draft.id} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.cardHead}>
            <AppText variant="caption" tone="tertiary">
              Role {index + 1}
            </AppText>
            <Pressable hitSlop={8} onPress={() => onChange(drafts.filter((item) => item.id !== draft.id))}>
              <AppText variant="caption" tone="primary">
                Remove
              </AppText>
            </Pressable>
          </View>
          <TextField label="Title" placeholder="Product lead" value={draft.role} onChangeText={(role) => update(draft.id, { role })} />
          <TextField
            label="Organization"
            placeholder="Studio North"
            value={draft.organization}
            onChangeText={(organization) => update(draft.id, { organization })}
          />
          <View style={styles.years}>
            <View style={styles.year}>
              <TextField
                label="Start"
                placeholder="2019"
                keyboardType="number-pad"
                maxLength={4}
                value={draft.startYear}
                onChangeText={(startYear) => update(draft.id, { startYear })}
              />
            </View>
            {draft.current ? (
              <View style={styles.year} />
            ) : (
              <View style={styles.year}>
                <TextField
                  label="End"
                  placeholder="2022"
                  keyboardType="number-pad"
                  maxLength={4}
                  value={draft.endYear}
                  onChangeText={(endYear) => update(draft.id, { endYear })}
                />
              </View>
            )}
          </View>
          <Tag label="I still do this" selected={draft.current} onPress={() => update(draft.id, { current: !draft.current })} />
          <TextField
            label="One sentence"
            placeholder="What you did there"
            maxLength={MAX_SUMMARY}
            value={draft.summary}
            onChangeText={(summary) => update(draft.id, { summary })}
          />
        </View>
      ))}
      {drafts.length < MAX_EXPERIENCE ? (
        <Pressable onPress={() => onChange([...drafts, blankExperienceDraft()])} hitSlop={6}>
          <AppText variant="subhead" tone="primary">
            Add a role
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.md, marginTop: Spacing.xxl },
  card: { gap: Spacing.lg, borderWidth: 1, borderRadius: 16, padding: Spacing.lg },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  years: { flexDirection: 'row', gap: Spacing.md },
  year: { flex: 1 },
});
