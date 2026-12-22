import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Stack, useLocalSearchParams } from 'expo-router';
import { LAYOUTS, moveItem, type EntryLayout, type JournalEntry, type PhotoRef } from '@tj/core';
import { Button, C, Card, Chips, Field, Label, T, pairFont, F, s } from '@/components/ui';
import { importPhoto, photoUri } from '@/lib/storage';
import { store, useJournal } from '@/lib/store';

export default function EntryScreen() {
  const { id, entryId } = useLocalSearchParams<{ id: string; entryId: string }>();
  const { journal } = useJournal(id);
  const [busy, setBusy] = useState(false);
  const entry = journal?.entries.find((e) => e.id === entryId);
  if (!journal || !entry) return null;

  const setEntry = (fn: (e: JournalEntry) => JournalEntry) =>
    store.updateJournal(journal.id, (j) => ({ ...j, entries: j.entries.map((e) => (e.id === entry.id ? fn(e) : e)) }));
  const set = <K extends keyof JournalEntry>(k: K, v: JournalEntry[K]) => setEntry((e) => ({ ...e, [k]: v }));

  async function addPhotos(camera: boolean) {
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return Alert.alert('Camera access is needed to take a photo.');
    }
    const r = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, orderedSelection: true, selectionLimit: 30, quality: 1 });
    if (r.canceled) return;
    setBusy(true);
    try {
      const added: PhotoRef[] = [];
      for (const a of r.assets) added.push(await importPhoto(a.uri, a.width, a.height));
      setEntry((e) => ({ ...e, photos: [...e.photos, ...added] }));
    } catch (err) {
      Alert.alert('Could not add photo', (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const words = entry.text.trim() ? entry.text.trim().split(/\s+/).length : 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: entry.title || 'Memory' }} />
        <T v="eyebrow">Memory</T>
        <Field serif value={entry.title} onChangeText={(v) => set('title', v)} placeholder="Sunrise on Entoto" autoFocus={!entry.title} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="Date" value={entry.date ?? ''} onChangeText={(v) => set('date', v)} placeholder="2026-12-19" keyboardType="numbers-and-punctuation" />
          </View>
          <View style={{ flex: 1.3 }}>
            <Field label="Place" value={entry.location ?? ''} onChangeText={(v) => set('location', v)} placeholder="Entoto, Addis Ababa" />
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="Elevation" value={entry.elevation ?? ''} onChangeText={(v) => set('elevation', v)} placeholder="3,200 m" />
          </View>
          <View style={{ flex: 1.3 }}>
            <Field label="Coordinates" value={entry.coordinates ?? ''} onChangeText={(v) => set('coordinates', v)} placeholder="9.10° N, 38.76° E" />
          </View>
        </View>

        <Label>Page layout</Label>
        <Chips value={entry.layout} onChange={(v: EntryLayout) => set('layout', v)} options={(Object.keys(LAYOUTS) as EntryLayout[]).map((l) => [l, LAYOUTS[l].label])} />
        <T v="muted" style={{ fontSize: 12 }}>{LAYOUTS[entry.layout].hint}</T>

        <Field label={`Story · ${words} words`} value={entry.text} onChangeText={(v) => set('text', v)} multiline placeholder={'What happened? What did you see, hear, eat? How did it feel?\n\nLeave an empty line between paragraphs.'} />
        <Field label="A line to remember" value={entry.highlight ?? ''} onChangeText={(v) => set('highlight', v)} placeholder="One line you want to remember" />

        <Label>Photos · the first one opens the page</Label>
        <View style={{ gap: 10 }}>
          {entry.photos.map((p, i) => (
            <Card key={p.id}>
              <View style={{ flexDirection: 'row' }}>
                <Image source={{ uri: photoUri(p.ref) }} style={{ width: 110, height: 90 }} contentFit="cover" />
                <View style={{ flex: 1, padding: 8, gap: 4 }}>
                  <TextInput
                    value={p.caption ?? ''}
                    placeholder="Caption"
                    placeholderTextColor="#AAA39A"
                    onChangeText={(v) => setEntry((e) => ({ ...e, photos: e.photos.map((x) => (x.id === p.id ? { ...x, caption: v } : x)) }))}
                    style={{ fontSize: 14, color: C.ink, paddingVertical: 4, fontFamily: pairFont(F.sans, p.caption) }}
                  />
                  <View style={[s.row, { gap: 2 }]}>
                    <Button small kind="ghost" title="↑" onPress={() => setEntry((e) => ({ ...e, photos: moveItem(e.photos, i, i - 1) }))} />
                    <Button small kind="ghost" title="↓" onPress={() => setEntry((e) => ({ ...e, photos: moveItem(e.photos, i, i + 1) }))} />
                    <Button small kind="ghost" title="★ Cover" onPress={() => store.updateJournal(journal.id, (j) => ({ ...j, coverPhoto: p }))} />
                    <Button small kind="ghost" title="✕" onPress={() => setEntry((e) => ({ ...e, photos: e.photos.filter((x) => x.id !== p.id) }))} />
                  </View>
                </View>
              </View>
            </Card>
          ))}
          {busy ? <ActivityIndicator color={C.forest} /> : null}
          <View style={s.row}>
            <Button title="＋ From library" onPress={() => addPhotos(false)} disabled={busy} />
            <Button title="Camera" onPress={() => addPhotos(true)} disabled={busy} />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
