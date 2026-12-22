import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Brand colours: Ivory · Sand · Sage · Forest · Terracotta · Ink */
export const C = {
  ivory: '#FAF6EF',
  sand: '#E9DFCF',
  sage: '#A3B09A',
  forest: '#2F4A3A',
  terracotta: '#C0653F',
  ink: '#1E1B18',
  paper: '#FFFDF9',
  muted: '#857B70',
  soft: '#B3A99C',
  line: '#E7DFD2',
  desk: '#E9E4DA',
  danger: '#A5412E',
};

/** Font families registered in _layout.tsx. */
export const F = {
  serif: 'Fraunces',
  serifLight: 'Fraunces-Light',
  serifItalic: 'Fraunces-Italic',
  sans: 'Inter',
  sansLight: 'Inter-Light',
  sansMedium: 'Inter-Medium',
  sansBold: 'Inter-SemiBold',
  ethSerif: 'NotoSerifEthiopic',
  ethSans: 'NotoSansEthiopic',
  ethSansBold: 'NotoSansEthiopic-SemiBold',
};

const ETHIOPIC = /[\u1200-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]/;
const SERIFS = new Set<string>([F.serif, F.serifLight, F.serifItalic]);

/** Amharic text gets the Ethiopic partner of the Latin font (serif ↔ Noto Serif Ethiopic, sans ↔ Noto Sans Ethiopic). */
export function pairFont(family: string, text: unknown): string {
  if (typeof text !== 'string' || !ETHIOPIC.test(text)) return family;
  if (SERIFS.has(family)) return F.ethSerif;
  return family === F.sansBold || family === F.sansMedium ? F.ethSansBold : F.ethSans;
}

type Variant = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'muted' | 'eyebrow' | 'tiny' | 'label';
const V: Record<Variant, TextStyle> = {
  display: { fontFamily: F.serif, fontSize: 34, lineHeight: 38, color: C.ink, letterSpacing: -0.5 },
  h1: { fontFamily: F.serif, fontSize: 28, lineHeight: 33, color: C.ink, letterSpacing: -0.3 },
  h2: { fontFamily: F.serif, fontSize: 22, lineHeight: 27, color: C.ink },
  h3: { fontFamily: F.serif, fontSize: 17, lineHeight: 21, color: C.ink },
  body: { fontFamily: F.sans, fontSize: 15, lineHeight: 22, color: C.ink },
  muted: { fontFamily: F.sans, fontSize: 14, lineHeight: 20, color: C.muted },
  eyebrow: { fontFamily: F.sansBold, fontSize: 11, letterSpacing: 2.2, textTransform: 'uppercase', color: C.terracotta },
  tiny: { fontFamily: F.sansMedium, fontSize: 10.5, letterSpacing: 1.4, textTransform: 'uppercase', color: C.muted },
  label: { fontFamily: F.sansBold, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', color: C.muted, marginTop: 18, marginBottom: 7 },
};

export function T({ v = 'body', style, children, ...rest }: TextProps & { v?: Variant }) {
  const base = V[v];
  const flat = StyleSheet.flatten([base, style]) as TextStyle;
  const text = Array.isArray(children) ? children.join('') : children;
  return (
    <Text {...rest} style={[flat, { fontFamily: pairFont(flat.fontFamily ?? F.sans, text) }]}>
      {children}
    </Text>
  );
}

export function Button({ title, onPress, kind = 'default', small, disabled, style }: { title: string; onPress: () => void; kind?: 'primary' | 'default' | 'accent' | 'danger' | 'ghost'; small?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.btn, small && s.btnSmall, kind === 'primary' && s.btnPrimary, kind === 'accent' && s.btnAccent, kind === 'ghost' && s.btnGhost, (pressed || disabled) && { opacity: 0.55 }, style]}>
      <Text style={[s.btnText, small && { fontSize: 13 }, (kind === 'primary' || kind === 'accent') && { color: C.ivory }, kind === 'danger' && { color: C.danger }]}>{title}</Text>
    </Pressable>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <T v="label">{children}</T>;
}

export function Field({ label, serif, ...props }: TextInputProps & { label?: string; serif?: boolean }) {
  const family = props.multiline || serif ? F.serifLight : F.sans;
  return (
    <View>
      {label ? <Label>{label}</Label> : null}
      <TextInput
        placeholderTextColor={C.soft}
        {...props}
        style={[s.input, props.multiline && s.multi, serif && { fontSize: 22 }, props.style, { fontFamily: pairFont(family, props.value) }]}
      />
    </View>
  );
}

export function Chip({ label, active, onPress, children }: { label?: string; active?: boolean; onPress: () => void; children?: ReactNode }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, active && s.chipOn]}>
      {children}
      {label ? <Text style={[s.chipText, active && { color: C.ivory }]}>{label}</Text> : null}
    </Pressable>
  );
}

export function Chips<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingVertical: 2 }}>
      {options.map(([v, l]) => (
        <Chip key={String(v)} label={l} active={v === value} onPress={() => onChange(v)} />
      ))}
    </ScrollView>
  );
}

export function Swatches({ colors }: { colors: string[] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3 }}>
      {colors.map((c, i) => (
        <View key={i} style={{ width: 13, height: 13, borderRadius: 7, backgroundColor: c, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,.2)' }} />
      ))}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

/** A bottom sheet with a gentle slide-up. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(400)).current;
  useEffect(() => {
    if (open) Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 22, stiffness: 220 }).start();
    else y.setValue(400);
  }, [open, y]);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} />
      <Animated.View style={[s.sheet, { paddingBottom: insets.bottom + 16, transform: [{ translateY: y }] }]}>
        <View style={s.grabber} />
        {title ? <T v="h2" style={{ marginBottom: 10 }}>{title}</T> : null}
        {children}
      </Animated.View>
    </Modal>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.ivory },
  pad: { padding: 20, gap: 6, paddingBottom: 56 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  input: { backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 13, paddingVertical: 11, fontSize: 16, color: C.ink },
  multi: { minHeight: 200, textAlignVertical: 'top', fontSize: 17, lineHeight: 27 },
  btn: { height: 44, paddingHorizontal: 18, borderRadius: 10, borderWidth: 1, borderColor: '#D8CDBC', backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { height: 34, paddingHorizontal: 12, borderRadius: 8 },
  btnPrimary: { backgroundColor: C.forest, borderColor: C.forest },
  btnAccent: { backgroundColor: C.terracotta, borderColor: C.terracotta },
  btnGhost: { backgroundColor: 'transparent', borderColor: 'transparent' },
  btnText: { fontFamily: F.sansMedium, fontSize: 15, color: C.ink },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.paper },
  chipOn: { backgroundColor: C.forest, borderColor: C.forest },
  chipText: { fontFamily: F.sans, fontSize: 13.5, color: C.ink },
  card: { backgroundColor: C.paper, borderRadius: 14, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  scrim: { flex: 1, backgroundColor: 'rgba(30,27,24,.35)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '80%', backgroundColor: C.ivory, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.line, marginBottom: 14 },
});
