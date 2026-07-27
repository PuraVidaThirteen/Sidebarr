import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type CompanySuggestion, searchCompanies } from '@/services/data/companies';

import { TextField } from './text-field';
import { AppText } from './text';

type Props = {
  label?: string;
  value: string;
  /** Called with the standardized, canonical company name. */
  onChange: (value: string) => void;
  placeholder?: string;
};

/**
 * Type-ahead company picker. Debounced query to the companies service; picking
 * a suggestion stores the canonical company name so employers stay consistent
 * across members. Mirrors LocationField.
 */
export function CompanyField({ label = 'Company', value, onChange, placeholder = 'Where you work' }: Props) {
  const theme = useTheme();
  const [suggestions, setSuggestions] = useState<CompanySuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const justPicked = useRef(false);

  useEffect(() => {
    if (justPicked.current) {
      justPicked.current = false;
      return;
    }
    const q = value.trim();
    const controller = new AbortController();
    const t = setTimeout(async () => {
      if (q.length < 2) {
        setSuggestions([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      const results = await searchCompanies(q, controller.signal);
      if (!controller.signal.aborted) {
        setSuggestions(results);
        setLoading(false);
      }
    }, 280);

    return () => {
      controller.abort();
      clearTimeout(t);
    };
  }, [value]);

  const pick = (name: string) => {
    justPicked.current = true;
    onChange(name);
    setSuggestions([]);
    setOpen(false);
  };

  const showList = open && value.trim().length >= 2 && (loading || suggestions.length > 0);

  return (
    <View style={styles.wrap}>
      <TextField
        label={label}
        icon="business-outline"
        placeholder={placeholder}
        autoCapitalize="words"
        autoCorrect={false}
        value={value}
        onChangeText={(t) => {
          setOpen(true);
          onChange(t);
        }}
        onFocus={() => setOpen(true)}
      />
      {showList ? (
        <View style={[styles.dropdown, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
          {loading && suggestions.length === 0 ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={theme.textTertiary} />
              <AppText variant="footnote" tone="tertiary">
                Searching…
              </AppText>
            </View>
          ) : (
            suggestions.map((s, i) => (
              <Pressable
                key={s.id}
                onPress={() => pick(s.name)}
                style={({ pressed }) => [
                  styles.row,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                  pressed && { backgroundColor: theme.surfaceSunken },
                ]}
                accessibilityRole="button">
                <View style={[styles.logo, { backgroundColor: theme.surfaceSunken }]}>
                  {s.logo ? (
                    <Image source={{ uri: s.logo }} style={styles.logoImg} contentFit="contain" transition={120} />
                  ) : (
                    <Ionicons name="business" size={14} color={theme.textTertiary} />
                  )}
                </View>
                <View style={styles.rowText}>
                  <AppText variant="callout">{s.name}</AppText>
                  {s.domain ? (
                    <AppText variant="caption" tone="tertiary">
                      {s.domain}
                    </AppText>
                  ) : null}
                </View>
              </Pressable>
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative', zIndex: 20 },
  dropdown: {
    marginTop: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  logo: { width: 28, height: 28, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImg: { width: 28, height: 28 },
  rowText: { flex: 1, gap: 1 },
});
