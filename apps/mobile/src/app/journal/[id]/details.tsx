import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import type { Journal } from '@tj/core';
import { Button, C, Field, Label, T, s } from '@/components/ui';
import { importPhoto, photoUri } from '@/lib/storage';
import { store, useJournal } from '@/lib/store';

export default function Details() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { journal } = useJournal(id);
  if (!journal) return null;
  const set = <K extends keyof Journal>(k: K, v: Journal[K]) => store.updateJournal(journal.id, (j) => ({ ...j, [k]: v }));

  async function pickCover() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled) return;
    const a = r.assets[0];
    set('coverPhoto', await importPhoto(a.uri, a.width, a.height));
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
        <Field serif value={journal.title} onChangeText={(v) => set('title', v)} placeholder="Journal title" />
        <Field label="Subtitle" value={journal.subtitle ?? ''} onChangeText={(v) => set('subtitle', v)} placeholder="Three weekends around Addis Ababa" />
        <Field label="Destination" value={journal.destination ?? ''} onChangeText={(v) => set('destination', v)} placeholder="Ethiopian Highlands" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="From" value={journal.startDate ?? ''} onChangeText={(v) => set('startDate', v)} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" /></View>
          <View style={{ flex: 1 }}><Field label="To" value={journal.endDate ?? ''} onChangeText={(v) => set('endDate', v)} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" /></View>
        </View>
        <Field label="Author" value={journal.author ?? ''} onChangeText={(v) => set('author', v)} placeholder="Your name" />
        <Field label="Dedication" value={journal.dedication ?? ''} onChangeText={(v) => set('dedication', v)} placeholder="For everyone who said yes to the early alarm." />

        <Label>Cover photo</Label>
        {journal.coverPhoto ? (
          <Image source={{ uri: photoUri(journal.coverPhoto.ref) }} style={{ width: '100%', aspectRatio: 3 / 2, borderRadius: 10 }} contentFit="cover" />
        ) : (
          <T v="muted">None yet. The first photo of your first memory is used.</T>
        )}
        <View style={[s.row, { marginTop: 8 }]}>
          <Button small title={journal.coverPhoto ? 'Change' : 'Choose a photo'} onPress={pickCover} />
          {journal.coverPhoto ? <Button small kind="danger" title="Remove" onPress={() => set('coverPhoto', undefined)} /> : null}
        </View>
        <T v="muted" style={{ fontSize: 12, marginTop: 6, color: C.soft }}>Tip: on any photo in a memory, tap ★ to make it the cover.</T>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
