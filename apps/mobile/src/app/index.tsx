import { Alert, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router, Stack } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { SAMPLE_JOURNAL, formatRange, uid, type Journal } from '@tj/core';
import { CoverCard } from '@/components/CoverCard';
import { Button, C, F, T, s } from '@/components/ui';
import { readBundle } from '@/lib/storage';
import { sortedJournals, store, useStore, useTemplates } from '@/lib/store';

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Library() {
  const { ready, journals, settings } = useStore();
  const templates = useTemplates();
  const { width } = useWindowDimensions();
  const colW = (width - 20 * 2 - 16) / 2;
  const list = sortedJournals(journals);
  const recent = list[0];

  async function demo() {
    const now = new Date().toISOString();
    const j: Journal = { ...JSON.parse(JSON.stringify(SAMPLE_JOURNAL)), id: uid('j_'), author: settings.name || SAMPLE_JOURNAL.author, createdAt: now, updatedAt: now };
    j.entries = j.entries.map((e) => ({ ...e, id: uid('e_') }));
    await store.addJournal(j);
    router.push({ pathname: '/journal/[id]', params: { id: j.id } });
  }

  async function importFile() {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
    if (res.canceled) return;
    try {
      const { journal, templates: tpls } = await readBundle(res.assets[0].uri);
      for (const t of tpls) await store.saveTemplate(t);
      await store.addJournal(journal);
      router.push({ pathname: '/journal/[id]', params: { id: journal.id } });
    } catch (e) {
      Alert.alert('Could not import', (e as Error).message);
    }
  }

  const open = (j: Journal) => router.push({ pathname: '/journal/[id]', params: { id: j.id } });
  const confirmDelete = (j: Journal) =>
    Alert.alert('Delete journal?', `"${j.title}" and its photos will be removed from this phone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => store.deleteJournal(j) },
    ]);

  // two-column masonry: place each cover in the shorter column
  const cols: Journal[][] = [[], []];
  const heights = [0, 0];
  for (const j of list) {
    const t = templates.find(j.templateId);
    const ratio = t.pageSize === 'Square' ? 1 : t.pageSize === 'A5' ? 1.42 : 1.37;
    const c = heights[0] <= heights[1] ? 0 : 1;
    cols[c].push(j);
    heights[c] += ratio + 0.35;
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { paddingTop: 4 }]}>
      <Stack.Screen
        options={{
          headerLeft: () => <T style={{ fontFamily: F.serif, fontSize: 19 }}><T style={{ color: C.terracotta, fontSize: 14 }}>✦ </T>Travel Journal</T>,
          headerRight: () => (
            <Pressable onPress={() => router.push('/profile')} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}>
              <T style={{ fontFamily: F.serif, color: C.forest }}>{settings.name ? settings.name.trim()[0]?.toUpperCase() : '✦'}</T>
            </Pressable>
          ),
        }}
      />
      <T v="eyebrow">{greeting()}{settings.name ? `, ${settings.name}` : ''}</T>
      <T v="display" style={{ marginTop: 6 }}>{list.length ? 'Your journeys' : 'Every journey has a story.'}</T>
      <T v="muted" style={{ marginBottom: 14 }}>{list.length ? 'Capture the little moments.' : 'Write about each day, add photos, choose a book design and keep it as a beautiful PDF.'}</T>
      <View style={s.row}>
        <Button kind="primary" title="＋ Create journal" onPress={() => router.push('/new')} />
        {!list.length ? <Button title="Open the demo" onPress={demo} /> : null}
        <Button kind="ghost" title="Import" onPress={importFile} />
      </View>

      {recent ? (
        <Pressable onPress={() => open(recent)} style={{ flexDirection: 'row', gap: 16, marginTop: 24, padding: 16, borderRadius: 18, backgroundColor: '#F0E8DB', alignItems: 'center' }}>
          <CoverCard journal={recent} template={templates.find(recent.templateId)} width={96} />
          <View style={{ flex: 1, gap: 4 }}>
            <T v="eyebrow" style={{ fontSize: 9.5 }}>Continue writing</T>
            <T v="h2" numberOfLines={2}>{recent.title || 'Untitled journal'}</T>
            <T v="tiny" numberOfLines={1}>{[recent.destination, formatRange(recent.startDate, recent.endDate)].filter(Boolean).join(' · ')}</T>
            <T v="muted" style={{ fontSize: 13, marginTop: 4 }}>{recent.entries.length} {recent.entries.length === 1 ? 'memory' : 'memories'}</T>
          </View>
        </Pressable>
      ) : null}

      {list.length ? <T v="h2" style={{ marginTop: 30, marginBottom: 14 }}>All journeys</T> : null}
      <View style={{ flexDirection: 'row', gap: 16 }}>
        {cols.map((col, ci) => (
          <View key={ci} style={{ flex: 1, gap: 22 }}>
            {col.map((j) => (
              <Pressable key={j.id} onPress={() => open(j)} onLongPress={() => confirmDelete(j)}>
                <CoverCard journal={j} template={templates.find(j.templateId)} width={colW} />
                <T v="h3" style={{ marginTop: 10 }} numberOfLines={2}>{j.title || 'Untitled journal'}</T>
                <T v="tiny" style={{ marginTop: 3 }} numberOfLines={1}>{[j.destination, formatRange(j.startDate, j.endDate)].filter(Boolean).join(' · ') || `${j.entries.length} memories`}</T>
              </Pressable>
            ))}
          </View>
        ))}
      </View>
      {ready && list.length ? <T v="muted" style={{ fontSize: 12, marginTop: 18 }}>Long-press a cover to delete it.</T> : null}
      {ready && list.length ? <Button kind="ghost" small title="Add the demo journal" onPress={demo} style={{ alignSelf: 'flex-start', paddingLeft: 0 }} /> : null}
    </ScrollView>
  );
}
