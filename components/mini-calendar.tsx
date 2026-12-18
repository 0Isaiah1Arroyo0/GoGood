// A small month calendar for picking a date, drawn in plain React Native so it
// works with over-the-air updates (no native date picker needed).
import { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import type { ThemeColors } from '@/app/context/theme';
import { fromISODate, toISODate } from '@/app/lib/add-helpers';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function MiniCalendar({ value, onChange, colors }: {
  value: string;                       // YYYY-MM-DD or ''
  onChange: (iso: string) => void;
  colors: ThemeColors;
}) {
  const selected = fromISODate(value);
  const start = selected ?? new Date();
  const [month, setMonth] = useState(() => new Date(start.getFullYear(), start.getMonth(), 1));
  const todayIso = toISODate(new Date());

  const weeks = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cells: (Date | null)[] = Array(first.getDay()).fill(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(month.getFullYear(), month.getMonth(), d));
    while (cells.length % 7) cells.push(null);
    const rows: (Date | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
    return rows;
  }, [month]);

  const shift = (n: number) => { Haptics.selectionAsync(); setMonth(m => new Date(m.getFullYear(), m.getMonth() + n, 1)); };
  const title = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  return (
    <View style={[styles.wrap, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => shift(-1)} hitSlop={10} style={styles.arrow} accessibilityLabel="Previous month">
          <Ionicons name="chevron-back" size={18} color={colors.textSub} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <TouchableOpacity onPress={() => shift(1)} hitSlop={10} style={styles.arrow} accessibilityLabel="Next month">
          <Ionicons name="chevron-forward" size={18} color={colors.textSub} />
        </TouchableOpacity>
      </View>
      <View style={styles.row}>
        {WEEKDAYS.map((w, i) => (
          <Text key={i} style={[styles.weekday, { color: colors.textMuted }]}>{w}</Text>
        ))}
      </View>
      {weeks.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((d, c) => {
            if (!d) return <View key={c} style={styles.cell} />;
            const iso = toISODate(d);
            const on = iso === value;
            const isToday = iso === todayIso;
            const past = iso < todayIso;
            return (
              <TouchableOpacity
                key={c}
                style={styles.cell}
                onPress={() => { Haptics.selectionAsync(); onChange(iso); }}
                activeOpacity={0.7}
                accessibilityLabel={d.toDateString()}
              >
                <View style={[
                  styles.day,
                  on && { backgroundColor: colors.btnPrimary },
                  !on && isToday && { borderWidth: 1.5, borderColor: colors.btnPrimary },
                ]}>
                  <Text style={[
                    styles.dayText,
                    { color: on ? '#fff' : past ? colors.textMuted : colors.text },
                    on && { fontWeight: '700' },
                  ]}>{d.getDate()}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap:    { borderRadius: 16, padding: 10, marginTop: 10 },
  header:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 6 },
  arrow:   { padding: 6 },
  title:   { fontSize: 15, fontWeight: '700' },
  row:     { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', paddingVertical: 4 },
  cell:    { flex: 1, alignItems: 'center', paddingVertical: 2 },
  day:     { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 14, fontWeight: '500' },
});
