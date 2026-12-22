import { View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { BookView } from '@/components/BookView';
import { useJournal, useTemplates } from '@/lib/store';

/** Book Preview Mode: covers, spreads and page turns. Turn the phone sideways for two-page spreads. */
export default function Flip() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { journal } = useJournal(id);
  const templates = useTemplates();
  if (!journal) return null;
  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: journal.title || 'Book preview' }} />
      <BookView journal={journal} template={templates.find(journal.templateId)} mode="book" />
    </View>
  );
}
