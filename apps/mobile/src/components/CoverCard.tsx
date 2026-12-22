import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { PAGE_SIZES, formatRange, type BookTemplate, type Journal } from '@tj/core';
import { photoUri } from '@/lib/storage';
import { F, T } from './ui';

/** A native miniature of the book cover: follows the template's cover style and colours. */
export function CoverCard({ journal: j, template: t, width, style }: { journal: Journal; template: BookTemplate; width: number; style?: StyleProp<ViewStyle> }) {
  const size = PAGE_SIZES[t.pageSize];
  const height = (width * size.height) / size.width;
  const photo = j.coverPhoto ?? j.entries.find((e) => e.photos.length)?.photos[0];
  const cover = photo ? t.coverStyle : 'typographic';
  const k = width / 160; // scale type with the card
  const serifHeads = t.fonts.heading !== 'oswald' && t.fonts.heading !== 'montserrat' && t.fonts.heading !== 'jost' && t.fonts.heading !== 'inter';
  const titleStyle = {
    fontFamily: serifHeads ? F.serif : F.sansBold,
    fontSize: (t.headingCase === 'upper' ? 15 : 18) * k,
    lineHeight: (t.headingCase === 'upper' ? 17 : 20) * k,
    textTransform: t.headingCase === 'upper' ? ('uppercase' as const) : ('none' as const),
    letterSpacing: t.headingCase === 'upper' ? 0.6 * k : 0,
  };
  const meta = [j.destination, formatRange(j.startDate, j.endDate)].filter(Boolean).join(' · ');
  const img = photo ? <Image source={{ uri: photoUri(photo.ref) }} style={{ position: 'absolute', inset: 0 }} contentFit="cover" /> : null;
  const shade = (dir: 'top' | 'bottom') => (
    <View style={{ position: 'absolute', left: 0, right: 0, [dir]: 0, height: '45%', backgroundImage: `linear-gradient(to ${dir === 'top' ? 'bottom' : 'top'}, rgba(0,0,0,.55), rgba(0,0,0,0))` }} />
  );

  return (
    <View style={[{ width, height, backgroundColor: t.colors.cover, borderRadius: 3, overflow: 'hidden', shadowColor: '#3C2814', shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 5 }, style]}>
      {cover === 'gallery' ? (
        <>
          <View style={{ position: 'absolute', left: 14 * k, right: 14 * k, top: 14 * k, bottom: '31%' }}>{photo ? <Image source={{ uri: photoUri(photo.ref) }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
          <View style={{ position: 'absolute', left: 8, right: 8, bottom: 10 * k, top: '72%', alignItems: 'center', justifyContent: 'center' }}>
            <T style={[titleStyle, { color: t.colors.coverText, textAlign: 'center', fontFamily: F.sansLight, letterSpacing: 2 * k, fontSize: 11 * k, lineHeight: 14 * k }]} numberOfLines={2}>{j.title}</T>
          </View>
        </>
      ) : cover === 'framed' ? (
        <View style={{ flex: 1, padding: 12 * k, alignItems: 'center' }}>
          <T style={[titleStyle, { color: t.colors.coverText, textAlign: 'center' }]} numberOfLines={2}>{j.title}</T>
          <View style={{ flex: 1, alignSelf: 'stretch', marginTop: 8 * k, backgroundColor: '#fff', padding: 3 * k, transform: [{ rotate: t.personality === 'scrapbook' ? '-1.5deg' : '0deg' }] }}>
            {photo ? <Image source={{ uri: photoUri(photo.ref) }} style={{ flex: 1 }} contentFit="cover" /> : null}
          </View>
        </View>
      ) : cover === 'split' ? (
        <>
          <View style={{ height: '62%' }}>{img}</View>
          <View style={{ flex: 1, padding: 10 * k, justifyContent: 'center' }}>
            <View style={{ width: 18 * k, height: 2 * k, backgroundColor: t.colors.accent, marginBottom: 5 * k }} />
            <T style={[titleStyle, { color: t.colors.coverText }]} numberOfLines={2}>{j.title}</T>
          </View>
        </>
      ) : cover === 'typographic' ? (
        <View style={{ flex: 1, padding: 14 * k, justifyContent: 'center' }}>
          <View style={{ width: 22 * k, height: 3 * k, backgroundColor: t.colors.accent, marginBottom: 10 * k }} />
          <T style={[titleStyle, { color: t.colors.coverText, fontSize: titleStyle.fontSize * 1.2, lineHeight: titleStyle.lineHeight * 1.2 }]} numberOfLines={4}>{j.title}</T>
        </View>
      ) : cover === 'masthead' ? (
        <>
          {img}
          {shade('top')}
          {shade('bottom')}
          <View style={{ position: 'absolute', top: 9 * k, left: 8 * k, right: 8 * k, alignItems: 'center' }}>
            <T style={{ fontFamily: F.serif, color: '#fff', fontSize: 19 * k, lineHeight: 21 * k, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit>{j.title}</T>
            <View style={{ alignSelf: 'stretch', marginTop: 3 * k, height: 1, backgroundColor: 'rgba(255,255,255,.75)' }} />
          </View>
          {j.subtitle ? <T style={{ position: 'absolute', left: 9 * k, right: 30 * k, bottom: 12 * k, color: '#fff', fontFamily: F.serifItalic, fontSize: 10 * k, lineHeight: 12 * k }} numberOfLines={2}>{j.subtitle}</T> : null}
        </>
      ) : (
        <>
          {img}
          {shade('bottom')}
          <View style={{ position: 'absolute', left: 10 * k, right: 10 * k, bottom: 12 * k }}>
            {meta ? <T style={{ color: '#fff', fontFamily: F.sansMedium, fontSize: 6.5 * k, letterSpacing: 1.2 * k, textTransform: 'uppercase', marginBottom: 3 * k }} numberOfLines={1}>{meta}</T> : null}
            <T style={[titleStyle, { color: '#fff' }]} numberOfLines={3}>{j.title}</T>
          </View>
        </>
      )}
      {/* spine */}
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 * k, backgroundImage: 'linear-gradient(to right, rgba(0,0,0,.18), rgba(255,255,255,.08), rgba(0,0,0,0))' }} />
    </View>
  );
}
