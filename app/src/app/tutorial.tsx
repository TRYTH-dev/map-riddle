import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useI18n } from '@/i18n';
import { saveTutorialSeen } from '@/lib/tutorial';

const pages = [
  { number: 1, image: require('../../assets/images/tutorial/tutorial-p1-welcome.jpg'), aspectRatio: 4 / 3 },
  { number: 2, image: require('../../assets/images/tutorial/tutorial-p2-spots.jpg'), aspectRatio: 720 / 1565 },
  { number: 3, image: require('../../assets/images/tutorial/tutorial-p3-quiz.jpg'), aspectRatio: 720 / 1565 },
  { number: 4, image: require('../../assets/images/tutorial/tutorial-p4-stamps.jpg'), aspectRatio: 720 / 1565 },
  { number: 5, image: require('../../assets/images/tutorial/tutorial-p5-avatar.jpg'), aspectRatio: 720 / 1565 },
  { number: 6, image: require('../../assets/images/tutorial/tutorial-p6-footprints.jpg'), aspectRatio: 720 / 1565 },
  { number: 7, image: require('../../assets/images/icon.png') },
] as const;

export default function TutorialScreen() {
  const { t } = useI18n();
  const { replay } = useLocalSearchParams<{ replay?: string }>();
  const router = useRouter();
  const dark = useColorScheme() === 'dark';
  const carousel = useRef<ComponentRef<typeof ScrollView>>(null);
  const finishing = useRef(false);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [textHeight, setTextHeight] = useState(190);
  const [index, setIndex] = useState(0);
  const last = index === pages.length - 1;

  async function finish() {
    if (finishing.current) return;
    finishing.current = true;
    if (replay !== '1') await saveTutorialSeen();
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }

  function next() {
    carousel.current?.scrollTo({ x: (index + 1) * width });
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: dark ? '#1E293B' : '#FFFFFF' }]}>
      <View style={styles.top}>
        {!last && (
          <Pressable accessibilityRole="button" onPress={finish} hitSlop={10}>
            <Text style={[styles.label, { color: dark ? '#6EE7B7' : '#13805B' }]}>
              {t('tutorial.skip')}
            </Text>
          </Pressable>
        )}
      </View>
      <View style={styles.root} onLayout={(event) => setSize(event.nativeEvent.layout)}>
        {width > 0 && height > 0 && (
          <ScrollView
            key={width}
            ref={carousel}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onLayout={() => carousel.current?.scrollTo({ x: index * width, animated: false })}
            scrollEventThrottle={16}
            onScroll={({ nativeEvent }) => {
              const current = Math.round(nativeEvent.contentOffset.x / width);
              setIndex(Math.max(0, Math.min(pages.length - 1, current)));
            }}>
            {pages.map((page, position) => {
              let image;
              if (page.number === 7) {
                image = <Image source={page.image} resizeMode="contain" style={styles.icon} />;
              } else {
                const aspect = page.aspectRatio;
                const availW = width - 48;
                const availH = height - 48 - 16 - textHeight;
                const boxH = Math.max(0, Math.min(availH, availW / aspect));
                const boxW = boxH * aspect;
                image = (
                  <View style={{ width: boxW, height: boxH, borderRadius: 24, overflow: 'hidden', alignSelf: 'center' }}>
                    <Image source={page.image} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                  </View>
                );
              }

              return (
                <View
                  key={page.number}
                  style={[styles.page, { width, height }]}
                  accessibilityElementsHidden={position !== index}
                  importantForAccessibility={position === index ? 'auto' : 'no-hide-descendants'}>
                  <View style={styles.imageArea}>{image}</View>
                  <View
                    style={styles.textBlock}
                    onLayout={(event) => setTextHeight((prev) => Math.max(prev, event.nativeEvent.layout.height))}>
                    <Text accessibilityRole="header" style={[styles.title, { color: dark ? '#F1F5F9' : '#0B1C30' }]}>
                      {t(`tutorial.p${page.number}Title`)}
                    </Text>
                    <Text style={[styles.body, { color: dark ? '#94A3B8' : '#475569' }]}>
                      {t(`tutorial.p${page.number}Body`)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}
      </View>
      <View style={styles.dots}>
        {pages.map(({ number }, position) => (
          <View key={number} style={[styles.dot, position === index && styles.active]} />
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={last ? finish : next}
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]}>
        <Text style={styles.label}>{t(last ? 'tutorial.start' : 'tutorial.next')}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { height: 48, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 24 },
  page: { padding: 24, gap: 16, overflow: 'hidden' },
  imageArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  textBlock: { flexShrink: 0, alignItems: 'center', gap: 16 },
  icon: { width: 112, height: 112, borderRadius: 24 },
  title: { fontSize: 24, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: 16, lineHeight: 25, textAlign: 'center', maxWidth: 480 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 16 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#CBD5E1' },
  active: { backgroundColor: '#13805B', width: 20 },
  button: {
    marginHorizontal: 24,
    marginBottom: 16,
    backgroundColor: '#13805B',
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
