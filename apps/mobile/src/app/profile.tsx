import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Button, Field, T, s } from '@/components/ui';
import { store, useStore } from '@/lib/store';

export default function Profile() {
  const { settings } = useStore();
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Field label="Your name" value={settings.name} onChangeText={(name) => store.setSettings({ name })} placeholder="Shown as the author on new journals" />
      <T v="muted" style={{ marginTop: 14 }}>
        Journals and photos are saved on this phone only. To move one to the web app, open it, tap Export and choose Send journal.
      </T>
      <Button title="Book designs" onPress={() => router.push('/templates')} style={{ marginTop: 20, alignSelf: 'flex-start' }} />
    </ScrollView>
  );
}
