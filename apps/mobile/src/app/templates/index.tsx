import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { SAMPLE_JOURNAL, type BookTemplate } from '@tj/core';
import { CoverCard } from '@/components/CoverCard';
import { Swatches, T, s } from '@/components/ui';
import { useTemplates } from '@/lib/store';

export default function TemplatesScreen() {
  const { all, custom } = useTemplates();
  const { width } = useWindowDimensions();
  const coverW = Math.min(130, width * 0.32);
  const row = (t: BookTemplate) => (
    <Pressable key={t.id} onPress={() => router.push({ pathname: '/templates/[id]', params: { id: t.id } })} style={{ flexDirection: 'row', gap: 16, alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderColor: '#E7DFD2' }}>
      <View style={{ width: coverW + 10, alignItems: 'center' }}>
        <CoverCard journal={SAMPLE_JOURNAL} template={t} width={coverW} />
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <T v="h2">{t.name}</T>
        <T v="muted" style={{ fontSize: 13 }} numberOfLines={3}>{t.description}</T>
        <View style={[s.row, { marginTop: 2 }]}>
          <Swatches colors={[t.colors.cover, t.colors.page, t.colors.accent, t.colors.text]} />
          <T v="tiny">{t.pageSize}{t.builtIn ? '' : ' · yours'}</T>
        </View>
      </View>
    </Pressable>
  );
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <T v="muted">Each design has its own personality. Tap one to customize it.</T>
      {custom.length ? <T v="label">My designs</T> : null}
      {custom.map(row)}
      <T v="label">Built-in</T>
      {all.filter((t) => t.builtIn).map(row)}
    </ScrollView>
  );
}
