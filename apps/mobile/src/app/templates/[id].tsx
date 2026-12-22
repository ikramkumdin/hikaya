import { useMemo, useState } from 'react';
import { Alert, ScrollView, Switch, TextInput, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  FONTS, LAYOUTS, PAGE_SIZES, PALETTES, PERSONALITIES, SAMPLE_JOURNAL, customizeTemplate, findTemplate, uid,
  type BookTemplate, type EntryLayout, type FontId, type PageSizeId,
} from '@tj/core';
import { BookView } from '@/components/BookView';
import { Button, C, Chip, Chips, F, Field, Label, Swatches, T, s } from '@/components/ui';
import { store, useJournal, useTemplates } from '@/lib/store';

const HEX = /^#[0-9a-fA-F]{6}$/;

export default function TemplateDesigner() {
  const { id, journal: journalId } = useLocalSearchParams<{ id: string; journal?: string }>();
  const templates = useTemplates();
  const { journal } = useJournal(journalId);
  const ownId = journal ? `t_${journal.id}` : null;
  const [newId] = useState(() => uid('t_'));
  const [draft, setDraft] = useState<BookTemplate | null>(null);

  // inside a journal: always show the journal's current design
  const currentId = journal ? journal.templateId : id;
  const base = findTemplate(currentId, templates.custom);
  const t = useMemo(() => draft ?? (journal ? base : base.builtIn ? customizeTemplate(base, newId) : base), [draft, base, newId, journal]);

  function change(next: BookTemplate) {
    if (!journal) return setDraft(next);
    // edits become this journal's own style, saved live
    const own: BookTemplate =
      next.id === ownId ? next : { ...next, id: ownId!, name: `${journal.title || 'My journal'} style`, builtIn: false, basedOn: base.builtIn ? base.id : base.basedOn ?? base.id };
    store.previewTemplate(own);
    if (journal.templateId !== ownId) store.updateJournal(journal.id, (j) => ({ ...j, templateId: ownId! }));
  }
  const set = <K extends keyof BookTemplate>(k: K, v: BookTemplate[K]) => change({ ...t, [k]: v });
  const isSaved = templates.custom.some((c) => c.id === t.id);
  const preview = journal && journal.entries.length ? journal : SAMPLE_JOURNAL;

  async function save() {
    await store.saveTemplate({ ...t, builtIn: false });
    setDraft(null);
    router.back();
  }
  function remove() {
    Alert.alert('Delete design?', t.name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await store.deleteTemplate(t.id); router.back(); } },
    ]);
  }

  const fonts = (Object.keys(FONTS) as FontId[]).map((f) => [f, FONTS[f].label.replace(/ \(.*\)/, '')] as [FontId, string]);

  return (
    <View style={s.screen}>
      <Stack.Screen
        options={{
          title: journal ? 'Design' : base.builtIn ? `Customize ${base.name}` : t.name,
          headerRight: () => (journal ? <Button small kind="primary" title="Done" onPress={() => router.back()} /> : <Button small kind="primary" title="Save" onPress={save} />),
        }}
      />
      <View style={{ height: '40%' }}>
        <BookView journal={preview} template={t} />
      </View>
      <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
        {journal ? (
          <>
            <Label>Book design</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {templates.all.filter((x) => x.builtIn || x.id === ownId).map((x) => (
                <Chip key={x.id} active={x.id === journal.templateId} onPress={() => store.updateJournal(journal.id, (j) => ({ ...j, templateId: x.id }))}>
                  <View style={{ gap: 4 }}>
                    <T style={{ fontSize: 13, color: x.id === journal.templateId ? C.ivory : C.ink }}>{x.id === ownId ? 'My style' : x.name}</T>
                    <Swatches colors={[x.colors.cover, x.colors.page, x.colors.accent]} />
                  </View>
                </Chip>
              ))}
            </ScrollView>
            {t.id === ownId && t.basedOn ? <T v="muted" style={{ fontSize: 12, marginTop: 6 }}>Your own style, based on {findTemplate(t.basedOn).name}. Changes save automatically.</T> : <T v="muted" style={{ fontSize: 12, marginTop: 6 }}>Change anything below to make it your own.</T>}
          </>
        ) : (
          <Field label="Design name" value={t.name} onChangeText={(v) => set('name', v)} />
        )}

        <T v="h2" style={{ marginTop: 22 }}>Typography</T>
        <Label>Headings</Label>
        <Chips value={t.fonts.heading} onChange={(v: FontId) => set('fonts', { ...t.fonts, heading: v })} options={fonts} />
        <Label>Body</Label>
        <Chips value={t.fonts.body} onChange={(v: FontId) => set('fonts', { ...t.fonts, body: v })} options={fonts} />
        <Label>Heading weight</Label>
        <Chips value={t.weights.heading} onChange={(v) => set('weights', { ...t.weights, heading: v })} options={[[300, 'Thin'], [400, 'Regular'], [600, 'Semibold'], [700, 'Bold']]} />
        <Label>Body weight</Label>
        <Chips value={t.weights.body} onChange={(v) => set('weights', { ...t.weights, body: v })} options={[[300, 'Light'], [400, 'Regular']]} />
        <Label>Text size · {Math.round(t.fontScale * 100)}%</Label>
        <View style={s.row}>
          <Button small title="A−" onPress={() => set('fontScale', Math.max(0.85, Math.round((t.fontScale - 0.05) * 100) / 100))} />
          <Button small title="A+" onPress={() => set('fontScale', Math.min(1.2, Math.round((t.fontScale + 0.05) * 100) / 100))} />
        </View>
        <Label>Headings</Label>
        <View style={s.row}>
          <Chips value={t.headingCase} onChange={(v) => set('headingCase', v)} options={[['normal', 'Aa'], ['upper', 'AA']]} />
          <Chips value={t.align} onChange={(v) => set('align', v)} options={[['left', 'Left'], ['center', 'Centred']]} />
        </View>
        <Toggle label="Chapter numbers (N° 01)" value={t.chapterNumbers} onChange={(v) => set('chapterNumbers', v)} />

        <T v="h2" style={{ marginTop: 22 }}>Colour</T>
        <Label>Palettes</Label>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {PALETTES.map((p) => (
            <Chip key={p.name} onPress={() => set('colors', { ...p.colors })}>
              <View style={{ gap: 4 }}>
                <T style={{ fontSize: 12 }}>{p.name}</T>
                <Swatches colors={[p.colors.cover, p.colors.page, p.colors.accent, p.colors.text]} />
              </View>
            </Chip>
          ))}
        </ScrollView>
        <Label>Fine-tune (hex)</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([['page', 'Page'], ['text', 'Text'], ['muted', 'Soft text'], ['accent', 'Accent'], ['cover', 'Cover'], ['coverText', 'Cover text']] as const).map(([k, label]) => (
            <HexField key={k} label={label} value={t.colors[k]} onChange={(v) => set('colors', { ...t.colors, [k]: v })} />
          ))}
        </View>
        <Toggle label="Paper texture" value={t.texture} onChange={(v) => set('texture', v)} />

        <T v="h2" style={{ marginTop: 22 }}>Cover &amp; photos</T>
        <Label>Cover</Label>
        <Chips value={t.coverStyle} onChange={(v) => set('coverStyle', v)} options={[['masthead', 'Magazine'], ['gallery', 'Gallery'], ['full-photo', 'Full photo'], ['framed', 'Framed'], ['split', 'Split'], ['typographic', 'Text only']]} />
        <Label>Photo frames</Label>
        <Chips value={t.photoStyle} onChange={(v) => set('photoStyle', v)} options={[['clean', 'Clean'], ['rounded', 'Rounded'], ['polaroid', 'Polaroid'], ['tape', 'Washi tape']]} />
        <Label>Photo arrangement</Label>
        <Chips value={t.gridStyle} onChange={(v) => set('gridStyle', v)} options={[['even', 'Even'], ['asymmetric', 'Asymmetric'], ['scattered', 'Scattered']]} />
        <Label>Motifs</Label>
        <Chips value={t.personality} onChange={(v) => set('personality', v)} options={Object.entries(PERSONALITIES) as [BookTemplate['personality'], string][]} />

        <T v="h2" style={{ marginTop: 22 }}>Pages</T>
        <Label>Page size</Label>
        <Chips value={t.pageSize} onChange={(v: PageSizeId) => set('pageSize', v)} options={(Object.keys(PAGE_SIZES) as PageSizeId[]).map((p) => [p, p === 'Square' ? 'Square' : p])} />
        <Label>Margins</Label>
        <Chips value={t.margin} onChange={(v) => set('margin', v)} options={[['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Generous']]} />
        <Label>Divider</Label>
        <Chips value={t.divider} onChange={(v) => set('divider', v)} options={[['none', 'None'], ['hairline', 'Hairline'], ['line', 'Bar'], ['route', 'Route'], ['ornament', '❦'], ['dots', '• • •']]} />
        <Label>Default layout for new memories</Label>
        <Chips value={t.defaultLayout} onChange={(v: EntryLayout) => set('defaultLayout', v)} options={(Object.keys(LAYOUTS) as EntryLayout[]).map((l) => [l, LAYOUTS[l].label])} />
        <Toggle label="Contents page" value={t.showContents} onChange={(v) => set('showContents', v)} />
        <Toggle label="Page numbers" value={t.showPageNumbers} onChange={(v) => set('showPageNumbers', v)} />

        {!journal ? (
          <View style={{ gap: 8, marginTop: 24 }}>
            <Button kind="primary" title="Save design" onPress={save} />
            {isSaved ? <Button kind="danger" title="Delete design" onPress={remove} /> : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={[s.row, { justifyContent: 'space-between', marginTop: 12 }]}>
      <T>{label}</T>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: C.forest }} />
    </View>
  );
}

function HexField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setText(value);
  }
  return (
    <View style={{ width: '48%', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 8 }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: HEX.test(text) ? text : value, borderWidth: 1, borderColor: 'rgba(0,0,0,.15)' }} />
      <View style={{ flex: 1 }}>
        <T style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>{label}</T>
        <TextInput
          value={text}
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(v) => {
            setText(v);
            if (HEX.test(v)) onChange(v);
          }}
          style={{ fontSize: 14, color: C.ink, paddingVertical: 4, fontFamily: F.sans }}
        />
      </View>
    </View>
  );
}
