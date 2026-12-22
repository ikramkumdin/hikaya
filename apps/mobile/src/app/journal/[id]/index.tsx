import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createEntry, formatDate, moveItem, paginate } from '@tj/core';
import { BookView } from '@/components/BookView';
import { Button, C, F, Sheet, T, s } from '@/components/ui';
import { printBook, shareBundle, sharePdf } from '@/lib/book';
import { photoUri } from '@/lib/storage';
import { store, useJournal, useTemplates } from '@/lib/store';

function Tool({ icon, label, onPress, primary }: { icon: string; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 6, opacity: pressed ? 0.6 : 1 }]}>
      <View style={primary ? { width: 44, height: 44, borderRadius: 22, backgroundColor: C.forest, alignItems: 'center', justifyContent: 'center', marginTop: -14, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } } : { height: 26, justifyContent: 'center' }}>
        <T style={{ fontSize: primary ? 22 : 18, color: primary ? C.ivory : C.ink, fontFamily: F.sans }}>{icon}</T>
      </View>
      <T style={{ fontFamily: F.sansMedium, fontSize: 10.5, color: C.muted, letterSpacing: 0.3 }}>{label}</T>
    </Pressable>
  );
}

function Row({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderColor: C.line }}>
      {children}
    </Pressable>
  );
}

export default function JournalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ready, journal } = useJournal(id);
  const templates = useTemplates();
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState<'memories' | 'export' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  if (!ready) return null;
  if (!journal) return <T v="muted" style={{ padding: 20 }}>Journal not found.</T>;

  const template = templates.find(journal.templateId);
  const book = paginate(journal, template);
  const update = store.updateJournal.bind(store, journal.id);
  const openEntry = (entryId: string) => {
    setSheet(null);
    router.push({ pathname: '/journal/[id]/entry/[entryId]', params: { id: journal.id, entryId } });
  };
  function write() {
    const e = createEntry(template, { location: journal!.destination });
    update((j) => ({ ...j, entries: [...j.entries, e] }));
    openEntry(e.id);
  }
  async function run(label: string, fn: () => Promise<void>) {
    setSheet(null);
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Something went wrong', (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={[s.screen, { backgroundColor: C.desk }]}>
      <Stack.Screen
        options={{
          headerStyle: { backgroundColor: C.desk },
          headerTitle: () => (
            <View style={{ alignItems: 'center' }}>
              <T style={{ fontFamily: F.serif, fontSize: 16 }} numberOfLines={1}>{journal.title || 'Untitled journal'}</T>
              <T v="tiny" style={{ fontSize: 9 }}>{book.pages.length} pages · {template.name}</T>
            </View>
          ),
          headerRight: () => <Button small kind="ghost" title="Details" onPress={() => router.push({ pathname: '/journal/[id]/details', params: { id: journal.id } })} />,
        }}
      />
      <BookView journal={journal} template={template} />
      {busy ? (
        <View style={{ position: 'absolute', top: 12, alignSelf: 'center', flexDirection: 'row', gap: 8, backgroundColor: C.paper, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 }}>
          <ActivityIndicator color={C.forest} size="small" />
          <T v="muted">{busy}</T>
        </View>
      ) : null}

      {/* bottom editing toolbar */}
      <View style={{ flexDirection: 'row', paddingTop: 6, paddingBottom: insets.bottom + 4, paddingHorizontal: 6, backgroundColor: 'rgba(250,246,239,.97)', borderTopWidth: 1, borderColor: C.line }}>
        <Tool icon="☰" label="Memories" onPress={() => setSheet('memories')} />
        <Tool icon="◐" label="Design" onPress={() => router.push({ pathname: '/templates/[id]', params: { id: template.id, journal: journal.id } })} />
        <Tool icon="＋" label="Write" primary onPress={write} />
        <Tool icon="❏" label="Book" onPress={() => router.push({ pathname: '/journal/[id]/flip', params: { id: journal.id } })} />
        <Tool icon="↗" label="Export" onPress={() => setSheet('export')} />
      </View>

      <Sheet open={sheet === 'memories'} onClose={() => setSheet(null)} title="Memories">
        <ScrollView style={{ maxHeight: 420 }}>
          <Row onPress={() => { setSheet(null); router.push({ pathname: '/journal/[id]/details', params: { id: journal.id } }); }}>
            <View style={{ width: 44, height: 44, borderRadius: 6, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}><T style={{ color: C.forest }}>✦</T></View>
            <View style={{ flex: 1 }}><T v="h3">Cover &amp; details</T><T v="tiny">p. 1–2</T></View>
          </Row>
          {journal.entries.map((e, i) => (
            <Row key={e.id} onPress={() => openEntry(e.id)}>
              {e.photos[0] ? <Image source={{ uri: photoUri(e.photos[0].ref) }} style={{ width: 44, height: 44, borderRadius: 6 }} contentFit="cover" /> : <View style={{ width: 44, height: 44, borderRadius: 6, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}><T v="tiny">{String(i + 1).padStart(2, '0')}</T></View>}
              <View style={{ flex: 1 }}>
                <T v="h3" numberOfLines={1}>{e.title || 'Untitled'}</T>
                <T v="tiny">{[`p. ${book.entryStartPage[e.id]}`, formatDate(e.date, true)].filter(Boolean).join(' · ')}</T>
              </View>
              <Button small kind="ghost" title="↑" onPress={() => update((j) => ({ ...j, entries: moveItem(j.entries, i, i - 1) }))} />
              <Button small kind="ghost" title="↓" onPress={() => update((j) => ({ ...j, entries: moveItem(j.entries, i, i + 1) }))} />
              <Button small kind="ghost" title="✕" onPress={() => Alert.alert('Delete memory?', e.title || 'Untitled', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => update((j) => ({ ...j, entries: j.entries.filter((x) => x.id !== e.id) })) }])} />
            </Row>
          ))}
        </ScrollView>
        <Button kind="primary" title="＋ Add a memory" onPress={write} style={{ marginTop: 14 }} />
      </Sheet>

      <Sheet open={sheet === 'export'} onClose={() => setSheet(null)} title="Export">
        <View style={{ gap: 10 }}>
          <Button kind="primary" title="Save as PDF…" onPress={() => run('Making your PDF…', () => sharePdf(journal, template))} />
          <Button title="Print" onPress={() => run('Preparing…', () => printBook(journal, template))} />
          <Button title="Send journal to another device" onPress={() => run('Packing…', () => shareBundle(journal, templates.custom))} />
          <T v="muted" style={{ fontSize: 12.5 }}>The PDF is print-ready ({book.pages.length} pages). “Send journal” makes a .journal file with your photos that the web app can import.</T>
        </View>
      </Sheet>
    </View>
  );
}
