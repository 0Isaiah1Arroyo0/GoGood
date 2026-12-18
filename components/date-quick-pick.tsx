// One-tap "good until" picker: a few quick choices that fit where the food is
// kept, plus a calendar for any other date. Nothing is pre-selected or guessed.
import { useState } from 'react';
import { View, Text, TouchableOpacity, LayoutAnimation, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import MiniCalendar from '@/components/mini-calendar';
import { dateInDays, quickExpiryChoices, type Location } from '@/app/lib/add-helpers';

export default function DateQuickPick({ value, location, onChange, colors, isDark }: {
  value: string | null | undefined;
  location: Location;
  onChange: (iso: string) => void;
  colors: any;
  isDark: boolean;
}) {
  const [calendar, setCalendar] = useState(false);
  const pick = (iso: string) => {
    Haptics.selectionAsync();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCalendar(false);
    onChange(iso);
  };
  return (
    <View>
      <View style={styles.row}>
        {quickExpiryChoices(location).map(c => {
          const iso = dateInDays(c.days);
          const on = value === iso;
          return (
            <TouchableOpacity
              key={c.label}
              style={[styles.chip, { backgroundColor: on ? colors.btnPrimary : isDark ? colors.surfaceAlt : colors.bg, borderColor: colors.border }]}
              onPress={() => pick(iso)}
              activeOpacity={0.8}
            >
              <Text style={[styles.chipText, { color: on ? '#fff' : colors.textSub }]} numberOfLines={1}>{c.label}</Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          style={[styles.chip, styles.calChip, { backgroundColor: calendar ? colors.chipBg : isDark ? colors.surfaceAlt : colors.bg, borderColor: colors.border }]}
          onPress={() => { Haptics.selectionAsync(); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setCalendar(v => !v); }}
          accessibilityLabel="Pick a date on a calendar"
        >
          <Ionicons name="calendar-outline" size={16} color={colors.brand} />
        </TouchableOpacity>
      </View>
      {calendar && <MiniCalendar value={value ?? ''} onChange={pick} colors={colors} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row:      { flexDirection: 'row', gap: 6 },
  chip:     { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center', borderWidth: 0.5 },
  calChip:  { flex: 0, width: 40, justifyContent: 'center' },
  chipText: { fontSize: 12, fontWeight: '600' },
});
