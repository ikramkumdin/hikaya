import { useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { BUILT_IN_TEMPLATES, createEntry, createJournal, today, type PhotoRef } from '@tj/core';
import { CoverCard } from '@/components/CoverCard';
import { Button, C, Field, T, s } from '@/components/ui';
import { importPhoto, photoUri } from '@/lib/storage';
import { store, useStore, useTemplates } from '@/lib/store';

const STEPS = ['Name', 'When & where', 'Cover', 'Design', 'First memory'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default function NewJourney() {
  const { settings } = useStore();
  const templates = useTemplates();
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStart] = useState('');
  const [endDate, setEnd] = useState('');
  const [cover, setCover] = useState<PhotoRef>();
  const [templateId, setTemplateId] = useState(BUILT_IN_TEMPLATES[0].id);
  const [firstTitle, setFirstTitle] = useState('');
  const [busy, setBusy] = useState(false);

  const draft = useMemo(
    () => createJournal({ id: 'draft', title: title || 'My Journey', subtitle, destination, startDate, endDate, coverPhoto: cover, templateId }),
    [title, subtitle, destination, startDate, endDate, cover, templateId],
  );

  async function pickCover() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled) return;
    setBusy(true);
    try {
      const a = r.assets[0];
      setCover(await importPhoto(a.uri, a.width, a.height));
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    const t = templates.find(templateId);
    const j = createJournal({
      title: title.trim(), subtitle, destination,
      startDate: DATE.test(startDate) ? startDate : undefined,
      endDate: DATE.test(endDate) ? endDate : undefined,
      author: settings.name || undefined, coverPhoto: cover, templateId,
    });
    if (firstTitle.trim()) j.entries.push(createEntry(t, { title: firstTitle.trim(), date: DATE.test(startDate) ? startDate : today(), location: destination || undefined }));
    await store.addJournal(j);
    router.replace({ pathname: '/journal/[id]', params: { id: j.id } });
    if (j.entries[0]) router.push({ pathname: '/journal/[id]/entry/[entryId]', params: { id: j.id, entryId: j.entries[0].id } });
  }

  const next = () => (step < STEPS.length - 1 ? setStep(step + 1) : finish());
  const canNext = step !== 0 || title.trim().length > 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={s.screen} contentContainerStyle={[s.pad, { flexGrow: 1 }]} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 26 }}>
          {STEPS.map((x, i) => <View key={x} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= step ? C.forest : C.line }} />)}
        </View>
        <T v="eyebrow">Step {step + 1} of {STEPS.length} · {STEPS[step]}</T>

        {step === 0 ? (
          <>
            <T v="display" style={{ marginTop: 8 }}>Name your journey.</T>
            <T v="muted" style={{ marginBottom: 10 }}>Something you&apos;d print on the cover.</T>
            <Field serif autoFocus value={title} onChangeText={setTitle} placeholder="Highlands & Crater Lakes" />
            <Field label="Subtitle (optional)" value={subtitle} onChangeText={setSubtitle} placeholder="Three weekends around Addis Ababa" />
          </>
        ) : step === 1 ? (
          <>
            <T v="display" style={{ marginTop: 8 }}>When and where?</T>
            <Field label="Destination" serif autoFocus value={destination} onChangeText={setDestination} placeholder="Ethiopian Highlands" />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Field label="From" value={startDate} onChangeText={setStart} placeholder="2027-01-16" keyboardType="numbers-and-punctuation" /></View>
              <View style={{ flex: 1 }}><Field label="To" value={endDate} onChangeText={setEnd} placeholder="2027-01-17" keyboardType="numbers-and-punctuation" /></View>
            </View>
          </>
        ) : step === 2 ? (
          <>
            <T v="display" style={{ marginTop: 8 }}>Choose a cover photo.</T>
            <T v="muted" style={{ marginBottom: 16 }}>The one photo that says it all. Skip and the first photo you add is used.</T>
            <Pressable onPress={pickCover} style={{ minHeight: 260, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#D8CDBC', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: C.paper }}>
              {busy ? <ActivityIndicator color={C.forest} /> : cover ? <Image source={{ uri: photoUri(cover.ref) }} style={{ width: '100%', height: 300 }} contentFit="cover" /> : <T v="muted">＋ Choose from your photos</T>}
            </Pressable>
          </>
        ) : step === 3 ? (
          <>
            <T v="display" style={{ marginTop: 8 }}>Pick a book design.</T>
            <T v="muted" style={{ marginBottom: 16 }}>Your cover in each style. Fine-tune it later.</T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingVertical: 10, paddingRight: 20 }}>
              {templates.all.filter((t) => t.builtIn).map((t) => (
                <Pressable key={t.id} onPress={() => setTemplateId(t.id)} style={{ width: 170, opacity: t.id === templateId ? 1 : 0.75 }}>
                  <View style={{ height: 230, justifyContent: 'flex-end', alignItems: 'center' }}>
                    <CoverCard journal={draft} template={t} width={150} style={t.id === templateId ? { borderWidth: 2, borderColor: C.forest } : undefined} />
                  </View>
                  <T v="h3" style={{ marginTop: 10, color: t.id === templateId ? C.forest : C.ink }}>{t.id === templateId ? '● ' : ''}{t.name}</T>
                  <T v="muted" style={{ fontSize: 12.5, lineHeight: 17 }} numberOfLines={3}>{t.description}</T>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : (
          <>
            <T v="display" style={{ marginTop: 8 }}>Start adding memories.</T>
            <T v="muted" style={{ marginBottom: 10 }}>What&apos;s the first moment you want to remember?</T>
            <Field serif autoFocus value={firstTitle} onChangeText={setFirstTitle} placeholder="Sunrise on Entoto" />
          </>
        )}

        <View style={{ flex: 1, minHeight: 30 }} />
        <View style={[s.row, { justifyContent: 'space-between', flexWrap: 'nowrap' }]}>
          {step > 0 ? <Button kind="ghost" title="← Back" onPress={() => setStep(step - 1)} /> : <View />}
          <View style={[s.row, { flexWrap: 'nowrap' }]}>
            {step === 1 || step === 2 ? <Button kind="ghost" title="Skip" onPress={next} /> : null}
            <Button kind="primary" title={step === STEPS.length - 1 ? 'Create journal' : 'Continue →'} onPress={next} disabled={!canNext || busy} />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
