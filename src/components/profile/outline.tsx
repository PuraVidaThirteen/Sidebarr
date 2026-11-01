import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Tag } from '@/components/ui/tag';
import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import type { ExperienceEntry } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { experienceSpan } from '@/services/profile/outline';

export function ExperienceList({ entries }: { entries: ExperienceEntry[] }) {
  const theme = useTheme();
  return (
    <View style={styles.list}>
      {entries.map((entry, index) => (
        <View key={entry.id} style={index > 0 ? [styles.item, { borderTopColor: theme.border }] : styles.itemGap}>
          <AppText variant="callout">{entry.role}</AppText>
          <AppText variant="footnote" tone="secondary">
            {entry.organization} · {experienceSpan(entry)}
          </AppText>
          {entry.summary ? (
            <AppText variant="footnote" tone="tertiary">
              {entry.summary}
            </AppText>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** Experience, expertise, and a LinkedIn link. Empty sections stay hidden unless the viewer can edit them. */
export function OutlineSections({
  experience,
  expertise,
  linkedinUrl,
  onEdit,
}: {
  experience: ExperienceEntry[];
  expertise: string[];
  linkedinUrl?: string | null;
  onEdit?: () => void;
}) {
  const theme = useTheme();
  const showExperience = experience.length > 0 || !!onEdit || !!linkedinUrl;
  const showExpertise = expertise.length > 0 || !!onEdit;
  if (!showExperience && !showExpertise && !linkedinUrl) return null;

  const openLinkedin = () => {
    if (linkedinUrl) Linking.openURL(linkedinUrl).catch(() => {});
  };

  return (
    <>
      {showExperience ? (
        <Card padded style={styles.section}>
          <View style={styles.header}>
            <AppText variant="headline">Experience</AppText>
            {onEdit ? (
              <Pressable hitSlop={8} accessibilityRole="button" onPress={onEdit}>
                <AppText variant="subhead" tone="primary">
                  Edit
                </AppText>
              </Pressable>
            ) : null}
          </View>
          {experience.length > 0 ? (
            <ExperienceList entries={experience} />
          ) : onEdit ? (
            <Pressable onPress={onEdit} hitSlop={6}>
              <AppText variant="subhead" tone="tertiary">
                Add up to four roles. A title, a place, the years, and one sentence.
              </AppText>
            </Pressable>
          ) : null}
          {linkedinUrl ? (
            <Pressable onPress={openLinkedin} style={styles.link} accessibilityRole="link">
              <Ionicons name="logo-linkedin" size={16} color={theme.primary} />
              <AppText variant="footnote" tone="primary">
                LinkedIn profile
              </AppText>
            </Pressable>
          ) : null}
        </Card>
      ) : null}

      {showExpertise ? (
        <Card padded style={styles.section}>
          <View style={styles.header}>
            <AppText variant="headline">Expertise</AppText>
            {onEdit ? (
              <Pressable hitSlop={8} accessibilityRole="button" onPress={onEdit}>
                <AppText variant="subhead" tone="primary">
                  Edit
                </AppText>
              </Pressable>
            ) : null}
          </View>
          {expertise.length > 0 ? (
            <View style={styles.tags}>
              {expertise.map((label) => (
                <Tag key={label} label={label} tone="accent" />
              ))}
            </View>
          ) : (
            <Pressable onPress={onEdit} hitSlop={6}>
              <AppText variant="subhead" tone="tertiary">
                Add what people can ask you about.
              </AppText>
            </Pressable>
          )}
        </Card>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: Spacing.xxl },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  list: { gap: Spacing.md },
  itemGap: { gap: 2 },
  item: { gap: 2, paddingTop: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  link: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginTop: Spacing.lg },
});
