import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type PlaceSuggestion, searchPlaces } from '@/services/data/places';

import { TextField } from './text-field';
import { AppText } from './text';

type Props = {
  label?: string;
  value: string;
  /** Called with the standardized, canonical location string. */
  onChange: (value: string) => void;
  placeholder?: string;
  /** Override city search — e.g. `searchVenues` for a cafe/office/park. */
  search?: (query: string, signal?: AbortSignal) => Promise<PlaceSuggestion[]>;
  /** Fired when a suggestion is picked, with the full Photon result. */
  onSelect?: (place: PlaceSuggestion) => void;
};

/**
 * Type-ahead location picker. As the user types we query the places service
 * (debounced) and show standardized suggestions; picking one stores the exact
 * canonical string so locations stay consistent across members.
 */
export function LocationField({
  label = 'Location',
  value,
  onChange,
  placeholder = 'Start typing a city',
  search = searchPlaces,
  onSelect,
}: Props) {
  const theme = useTheme();
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  // True right after a suggestion is picked, so we don't immediately re-query.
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
      const results = await search(q, controller.signal);
      if (!controller.signal.aborted) {
        setSuggestions(results);
        setLoading(false);
      }
    }, 280);

    return () => {
      controller.abort();
      clearTimeout(t);
    };
  }, [value, search]);

  const pick = (place: PlaceSuggestion) => {
    justPicked.current = true;
    onChange(place.name ?? place.label);
    onSelect?.(place);
    setSuggestions([]);
    setOpen(false);
  };

  const showList = open && value.trim().length >= 2 && (loading || suggestions.length > 0);

  return (
    <View style={styles.wrap}>
      <TextField
        label={label}
        icon="location-outline"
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
                onPress={() => pick(s)}
                style={({ pressed }) => [
                  styles.row,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                  pressed && { backgroundColor: theme.surfaceSunken },
                ]}
                accessibilityRole="button">
                <Ionicons name="location-outline" size={16} color={theme.textTertiary} />
                <View style={styles.rowText}>
                  <AppText variant="callout">{s.name ?? s.label}</AppText>
                  {s.name && s.city ? (
                    <AppText variant="caption" tone="tertiary" numberOfLines={1}>
                      {s.city}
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
  wrap: { position: 'relative', zIndex: 10 },
  dropdown: {
    marginTop: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  rowText: { flex: 1, gap: 1 },
});
