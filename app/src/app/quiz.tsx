import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { QuizResultView } from '@/components/quiz/QuizResultView';
import { Colors, Spacing } from '@/constants/theme';
import { getLocationPermissionInstructions } from '@/hooks/use-user-location';
import { formatDistanceM } from '@/lib/geo';
import {
  fetchSpotQuizzes,
  invalidateAfterItemUse,
  invalidateAfterQuizSubmit,
  resolveQuizBadgeInfo,
  submitQuizResult,
  useHintTicket,
  usePeekTicket,
} from '@/lib/quiz-api';
import {
  acquireQuizStartCoords,
  parseFallbackCoords,
} from '@/lib/quiz-location';
import type { Coordinates } from '@/types/map';
import type {
  QuizAnswerRecord,
  QuizBadgeInfo,
  QuizMode,
  QuizQuestion,
  SaveQuizResultResponse,
} from '@/types/quiz';

type QuizPhase =
  | 'locating'
  | 'gate_blocked'
  | 'empty'
  | 'error'
  | 'playing'
  | 'submitting'
  | 'result';

interface GateBlockedState {
  message: string;
  detail: string | null;
  loggedIn: boolean;
  peekTicketCount: number;
  isLocationError: boolean;
  permissionDenied: boolean;
  canAskAgain: boolean;
}

interface SubmitResultState {
  ok: boolean;
  status: number;
  data: SaveQuizResultResponse | null;
}

/**
 * Check-in gate & quiz gameplay screen reproducing Web `html/quiz.html` and
 * `html/script/quiz/quiz.js` (lines 1-732):
 * - Fresh GPS check at quiz start (`expo-location`) -> `GET /api/get_quizzes.php`
 * - Server-authoritative `mode` (`challenge` | `peek` | 403 gate with `peek_ticket` option)
 * - 60-minute snapshot window preserved by calling `get_quizzes.php` once at start
 * - One-by-one 4-choice questions with NO correctness revealed during answering
 * - Server-decided & persisted hint elimination (`POST /api/items/use.php` `hint_ticket`)
 * - Batch submit (`POST /api/save_quiz_result.php`) -> per-question review, XP/rewards,
 *   and Reanimated badge acquisition animation when cleared
 * - Cache invalidation so returning to the map reflects acquired badges & progress
 */
export default function QuizScreen() {
  const isDark = useColorScheme() === 'dark';
  const colors = Colors[isDark ? 'dark' : 'light'];

  const params = useLocalSearchParams<{
    spot_id?: string;
    name?: string;
    lat?: string;
    lng?: string;
  }>();

  const spotId = Number(params.spot_id);
  const paramSpotName = typeof params.name === 'string' ? params.name : '';
  const fallbackLat = typeof params.lat === 'string' ? params.lat : undefined;
  const fallbackLng = typeof params.lng === 'string' ? params.lng : undefined;

  const [phase, setPhase] = useState<QuizPhase>('locating');
  const [spotTitle, setSpotTitle] = useState<string>(paramSpotName || '読み込み中...');
  const [quizMode, setQuizMode] = useState<QuizMode>('challenge');
  const [quizzes, setQuizzes] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [answerRecords, setAnswerRecords] = useState<QuizAnswerRecord[]>([]);
  const [hintTicketCount, setHintTicketCount] = useState<number | null>(null);
  const [isUsingHint, setIsUsingHint] = useState<boolean>(false);
  const [isUsingPeek, setIsUsingPeek] = useState<boolean>(false);
  const [gateBlocked, setGateBlocked] = useState<GateBlockedState | null>(null);
  const [badgeInfo, setBadgeInfo] = useState<QuizBadgeInfo | null>(null);
  const [submitResult, setSubmitResult] = useState<SubmitResultState>({
    ok: false,
    status: 0,
    data: null,
  });

  const verifiedCoordsRef = useRef<Coordinates | null>(null);
  const isSubmittingRef = useRef<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

  const navigateBackToMap = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }, []);

  const loadQuizzesAndStart = useCallback(
    async (
      coords: Coordinates | null,
      badgePromise: Promise<QuizBadgeInfo | null>,
      signal?: AbortSignal
    ) => {
      const apiResult = await fetchSpotQuizzes(spotId, coords, signal);
      if (signal?.aborted) return;

      if (apiResult.kind === 'forbidden') {
        const errData = apiResult.data;
        const msg =
          typeof errData?.message === 'string' && errData.message.trim().length > 0
            ? errData.message.trim()
            : 'スポットから離れています';

        let detail: string | null = null;
        if (
          typeof errData?.distance_m === 'number' &&
          Number.isFinite(errData.distance_m) &&
          typeof errData?.effective_radius_m === 'number' &&
          Number.isFinite(errData.effective_radius_m)
        ) {
          detail = `現在 ${formatDistanceM(errData.distance_m)} / 許可 ${errData.effective_radius_m}m 以内`;
        }

        setSpotTitle((prev) =>
          prev === '読み込み中...'
            ? paramSpotName || `スポット ID: ${spotId}`
            : prev
        );
        setGateBlocked({
          message: msg,
          detail,
          loggedIn: Boolean(errData?.logged_in),
          peekTicketCount: Math.max(0, Number(errData?.peek_ticket_count || 0)),
          isLocationError: errData?.error === 'location_required',
          permissionDenied: false,
          canAskAgain: true,
        });
        setPhase('gate_blocked');
        return;
      }

      const resolvedBadge = await badgePromise;
      if (signal?.aborted) return;
      setBadgeInfo(resolvedBadge);

      if (apiResult.kind === 'ok' && apiResult.quizzes.length > 0) {
        const canonicalName =
          apiResult.quizzes[0].spotName ||
          paramSpotName ||
          resolvedBadge?.name ||
          `スポット ID: ${spotId}`;

        setSpotTitle(canonicalName);
        setQuizMode(apiResult.mode);
        setQuizzes(apiResult.quizzes);
        setHintTicketCount(apiResult.hintTicketCount);
        setCurrentIndex(0);
        setSelectedChoice(null);
        setAnswerRecords([]);
        setGateBlocked(null);
        setPhase('playing');
        return;
      }

      if (apiResult.kind === 'ok') {
        setSpotTitle(paramSpotName || resolvedBadge?.name || `スポット ID: ${spotId}`);
        setPhase('empty');
        return;
      }

      setSpotTitle('読み込みエラー');
      setPhase('error');
    },
    [paramSpotName, spotId]
  );

  const initQuizSession = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setPhase('locating');
    setGateBlocked(null);
    setSpotTitle(paramSpotName || '読み込み中...');
    setSelectedChoice(null);
    setAnswerRecords([]);

    const badgePromise = resolveQuizBadgeInfo(spotId, controller.signal);

    // Match Web quiz.js `initQuizPage` (lines 296-317):
    // Acquire fresh GPS via expo-location (fallback to route lat/lng only if fresh fails).
    const fallbackCoords = parseFallbackCoords(fallbackLat, fallbackLng);
    const locResult = await acquireQuizStartCoords(fallbackCoords);
    if (controller.signal.aborted) return;

    if (!locResult.coords) {
      setSpotTitle(paramSpotName || `スポット ID: ${spotId}`);
      setGateBlocked({
        message:
          '位置情報が取得できないためクイズを開始できません。位置情報を許可して再読み込みしてください。',
        detail: null,
        loggedIn: false,
        peekTicketCount: 0,
        isLocationError: true,
        permissionDenied: locResult.permissionDenied,
        canAskAgain: locResult.canAskAgain,
      });
      setPhase('gate_blocked');
      return;
    }

    verifiedCoordsRef.current = locResult.coords;

    try {
      await loadQuizzesAndStart(locResult.coords, badgePromise, controller.signal);
    } catch {
      if (controller.signal.aborted) return;
      setSpotTitle('読み込みエラー');
      setPhase('error');
    }
  }, [fallbackLat, fallbackLng, loadQuizzesAndStart, paramSpotName, spotId]);

  useEffect(() => {
    if (!Number.isFinite(spotId) || spotId <= 0) {
      Alert.alert('エラー', 'スポットが指定されていません', [
        { text: 'OK', onPress: navigateBackToMap },
      ]);
      return;
    }

    void initQuizSession();

    return () => {
      abortControllerRef.current?.abort();
    };
  }, [initQuizSession, navigateBackToMap, spotId]);

  const handleUsePeekOnGate = async () => {
    if (isUsingPeek) return;
    setIsUsingPeek(true);
    try {
      const outcome = await usePeekTicket(spotId);
      if (!outcome.ok || !outcome.data || outcome.data.status !== 'success') {
        Alert.alert(
          'エラー',
          outcome.data?.message || 'おためしチケットの使用に失敗しました'
        );
        return;
      }

      void invalidateAfterItemUse();

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setPhase('locating');
      const badgePromise = resolveQuizBadgeInfo(spotId, controller.signal);
      await loadQuizzesAndStart(
        verifiedCoordsRef.current,
        badgePromise,
        controller.signal
      );
    } catch {
      Alert.alert('エラー', 'おためしチケットの使用に失敗しました');
    } finally {
      setIsUsingPeek(false);
    }
  };

  const handleUseHint = async () => {
    const q = quizzes[currentIndex];
    if (!q || selectedChoice !== null || isUsingHint || q.hintUsed) {
      return;
    }

    setIsUsingHint(true);
    try {
      const outcome = await useHintTicket(q.id, verifiedCoordsRef.current);
      const data = outcome.data;

      if (!outcome.ok || !data || data.status !== 'success') {
        // If server returned 409 because a hint was already persisted for this quiz,
        // still apply the server's eliminated_choice so UI stays authoritative.
        if (
          outcome.status === 409 &&
          typeof data?.eliminated_choice === 'number' &&
          data.eliminated_choice >= 1 &&
          data.eliminated_choice <= 4
        ) {
          const alreadyEliminated = data.eliminated_choice;
          setQuizzes((prev) =>
            prev.map((item, index) =>
              index === currentIndex
                ? {
                    ...item,
                    hintUsed: true,
                    hintEliminatedChoice: alreadyEliminated,
                  }
                : item
            )
          );
        }
        Alert.alert(
          'ヒント',
          data?.message || 'ヒントチケットの使用に失敗しました'
        );
        return;
      }

      const eliminatedChoice = Number(data.eliminated_choice);
      if (
        !Number.isFinite(eliminatedChoice) ||
        eliminatedChoice < 1 ||
        eliminatedChoice > 4
      ) {
        Alert.alert('ヒント', 'ヒントチケットの使用に失敗しました');
        return;
      }

      setQuizzes((prev) =>
        prev.map((item, index) =>
          index === currentIndex
            ? {
                ...item,
                hintUsed: true,
                hintEliminatedChoice: eliminatedChoice,
              }
            : item
        )
      );

      if (typeof data.remaining === 'number' && Number.isFinite(data.remaining)) {
        setHintTicketCount(Math.max(0, data.remaining));
      } else {
        setHintTicketCount((prev) => (prev !== null ? Math.max(0, prev - 1) : prev));
      }

      void invalidateAfterItemUse();
    } catch {
      Alert.alert('ヒント', 'ヒントチケットの使用に失敗しました');
    } finally {
      setIsUsingHint(false);
    }
  };

  const handleSelectChoice = (choiceNum: number) => {
    if (selectedChoice !== null) return;
    const q = quizzes[currentIndex];
    if (!q) return;

    // Prevent tapping a server-eliminated choice.
    if (
      quizMode === 'challenge' &&
      hintTicketCount !== null &&
      q.hintUsed &&
      q.hintEliminatedChoice === choiceNum
    ) {
      return;
    }

    setSelectedChoice(choiceNum);

    // Record selection only; NO correctness feedback during answering (matches quiz.js:483-501).
    const nextRecord: QuizAnswerRecord = {
      quiz_id: q.id,
      question_order: q.questionOrder || currentIndex + 1,
      selected_choice: choiceNum,
    };
    setAnswerRecords((prev) => [...prev, nextRecord]);
  };

  const executeQuizSubmit = useCallback(
    async (recordsToSubmit: QuizAnswerRecord[], totalCount: number) => {
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setPhase('submitting');

      try {
        const coords = verifiedCoordsRef.current;
        const outcome = await submitQuizResult({
          spot_id: spotId,
          total_questions: totalCount,
          answers: recordsToSubmit,
          ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        });

        setSubmitResult(outcome);
        setPhase('result');
        scrollRef.current?.scrollTo({ y: 0, animated: true });

        if (outcome.ok && outcome.data?.status === 'success') {
          await invalidateAfterQuizSubmit(spotId, {
            isCleared: outcome.data.is_cleared === true,
          });
        }
      } finally {
        isSubmittingRef.current = false;
      }
    },
    [spotId]
  );

  const handleNextPress = () => {
    if (selectedChoice === null) return;

    const nextIdx = currentIndex + 1;
    if (nextIdx < quizzes.length) {
      setCurrentIndex(nextIdx);
      setSelectedChoice(null);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }

    // Finished all questions
    if (quizMode === 'peek') {
      // Peek mode never submits to save_quiz_result.php (matches quiz.js:679-686).
      setPhase('result');
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }

    void executeQuizSubmit(answerRecords, quizzes.length);
  };

  const handleOpenSettings = async () => {
    try {
      await Linking.openSettings();
    } catch {
      // Ignore if platform cannot open settings.
    }
  };

  const progressText =
    phase === 'playing' && quizzes.length > 0
      ? `${currentIndex + 1} / ${quizzes.length} 問目`
      : phase === 'submitting' || phase === 'result'
        ? '完了'
        : '';

  const currentQuestion = phase === 'playing' ? quizzes[currentIndex] : null;
  const showPeekBanner = phase === 'playing' && quizMode === 'peek';

  const pageBackground = isDark ? colors.background : '#E8F8ED';
  const cardBackground = isDark ? colors.backgroundElement : '#FFFFFF';
  const accentGreen = isDark ? '#4ADE80' : '#0B6647';

  return (
    <ScrollView
      ref={scrollRef}
      style={[styles.screen, { backgroundColor: pageBackground }]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: cardBackground,
            borderColor: isDark ? colors.border : '#CCE8D4',
          },
        ]}
      >
        {/* Spot header & progress (matches quiz.html:23-26) */}
        <View style={[styles.spotHeader, { borderBottomColor: accentGreen }]}>
          <Text style={[styles.spotTitle, { color: accentGreen }]} numberOfLines={2}>
            {spotTitle}
          </Text>
          {progressText ? (
            <Text style={[styles.progressText, { color: colors.textSecondary }]}>
              {progressText}
            </Text>
          ) : null}
        </View>

        {/* Peek mode warning banner (matches quiz.html:28) */}
        {showPeekBanner ? (
          <View
            style={[
              styles.peekBanner,
              {
                backgroundColor: isDark ? '#451A03' : '#FFFBEB',
                borderColor: isDark ? '#B45309' : '#FCD34D',
              },
            ]}
          >
            <Text style={[styles.peekBannerText, { color: isDark ? '#FDE68A' : '#92400E' }]}>
              おためし中：このモードでは解答は保存されず、XPやバッジは獲得できません
            </Text>
          </View>
        ) : null}

        {/* Locating / loading */}
        {phase === 'locating' ? (
          <View style={styles.centerBlock}>
            <ActivityIndicator size="large" color={accentGreen} />
            <Text style={[styles.statusMessage, { color: colors.text }]}>
              現在地を確認中…
            </Text>
          </View>
        ) : null}

        {/* Gate blocked (location unavailable or server 403 out_of_range / location_required) */}
        {phase === 'gate_blocked' && gateBlocked ? (
          <View style={styles.stateBlock}>
            <Text style={[styles.questionText, { color: colors.text }]}>
              {gateBlocked.message}
            </Text>
            {gateBlocked.detail ? (
              <Text style={[styles.detailText, { color: colors.textSecondary }]}>
                {gateBlocked.detail}
              </Text>
            ) : null}

            {gateBlocked.permissionDenied ? (
              <View
                style={[
                  styles.guideBox,
                  {
                    backgroundColor: isDark ? colors.background : '#F8FAFC',
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.guideText, { color: colors.text }]}>
                  位置情報の許可手順：{getLocationPermissionInstructions()}
                </Text>
              </View>
            ) : null}

            <View style={styles.actionStack}>
              {gateBlocked.loggedIn && gateBlocked.peekTicketCount >= 1 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: isUsingPeek, busy: isUsingPeek }}
                  disabled={isUsingPeek}
                  onPress={() => void handleUsePeekOnGate()}
                  style={({ pressed }) => [
                    styles.peekUseButton,
                    isUsingPeek && styles.disabledButton,
                    pressed && !isUsingPeek && styles.pressed,
                  ]}
                >
                  {isUsingPeek ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.actionButtonText}>
                      おためしチケットを使う（残り{gateBlocked.peekTicketCount}枚）
                    </Text>
                  )}
                </Pressable>
              ) : null}

              {gateBlocked.isLocationError && gateBlocked.permissionDenied && !gateBlocked.canAskAgain ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleOpenSettings()}
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    { borderColor: colors.border, backgroundColor: colors.background },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.secondaryButtonText, { color: colors.text }]}>
                    設定を開く
                  </Text>
                </Pressable>
              ) : null}

              {gateBlocked.isLocationError ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void initQuizSession()}
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    { borderColor: colors.border, backgroundColor: colors.background },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.secondaryButtonText, { color: colors.text }]}>
                    再読み込み
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={navigateBackToMap}
                style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
              >
                <Text style={styles.actionButtonText}>マップに戻る</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Empty quiz set */}
        {phase === 'empty' ? (
          <View style={styles.stateBlock}>
            <Text style={[styles.questionText, { color: colors.text }]}>
              このスポットのクイズは登録されていません。
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={navigateBackToMap}
              style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
            >
              <Text style={styles.actionButtonText}>マップに戻る</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Load error */}
        {phase === 'error' ? (
          <View style={styles.stateBlock}>
            <Text style={[styles.questionText, { color: colors.text }]}>
              クイズデータの読み込みに失敗しました。通信環境を確認して、もう一度お試しください。
            </Text>
            <View style={styles.actionStack}>
              <Pressable
                accessibilityRole="button"
                onPress={() => void initQuizSession()}
                style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
              >
                <Text style={styles.actionButtonText}>再読み込み</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={navigateBackToMap}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  { borderColor: colors.border, backgroundColor: colors.background },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.secondaryButtonText, { color: colors.text }]}>
                  マップに戻る
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Active question view (matches quiz.html:30-40 & quiz.js:429-502) */}
        {phase === 'playing' && currentQuestion ? (
          <Animated.View
            key={`question-${currentQuestion.id}-${currentIndex}`}
            entering={FadeIn.duration(180)}
            style={styles.questionSection}
          >
            <Text style={[styles.questionText, { color: colors.text }]}>
              {currentQuestion.questionText}
            </Text>

            <View style={styles.choicesBox}>
              {currentQuestion.choices.map((choiceText, idx) => {
                const choiceNum = idx + 1;
                const isEliminated =
                  quizMode === 'challenge' &&
                  hintTicketCount !== null &&
                  currentQuestion.hintUsed &&
                  currentQuestion.hintEliminatedChoice === choiceNum;
                const isSelected = selectedChoice === choiceNum;
                const isDisabled = selectedChoice !== null || isEliminated;

                const choiceBg = isSelected
                  ? isDark
                    ? '#0C4A6E'
                    : '#E0F2FE'
                  : isEliminated
                    ? isDark
                      ? '#1E293B'
                      : '#F1F5F9'
                    : isDark
                      ? '#0F172A'
                      : '#F9FBF9';
                const choiceBorder = isSelected
                  ? '#0284C7'
                  : isDark
                    ? '#475569'
                    : '#CBD5E1';
                const choiceTextColor = isEliminated
                  ? isDark
                    ? '#64748B'
                    : '#64748B'
                  : colors.text;

                return (
                  <Pressable
                    key={choiceNum}
                    accessibilityRole="button"
                    accessibilityState={{
                      disabled: isDisabled,
                      selected: isSelected,
                    }}
                    disabled={isDisabled}
                    onPress={() => handleSelectChoice(choiceNum)}
                    style={({ pressed }) => [
                      styles.choiceButton,
                      {
                        backgroundColor: choiceBg,
                        borderColor: choiceBorder,
                      },
                      isEliminated && styles.choiceEliminated,
                      pressed && !isDisabled && styles.choicePressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.choiceButtonText,
                        { color: choiceTextColor },
                        isEliminated && styles.choiceEliminatedText,
                      ]}
                    >
                      {choiceNum}. {choiceText}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Hint ticket area: challenge mode only (matches quiz.js:345-427) */}
            {quizMode === 'challenge' && hintTicketCount !== null ? (
              <View style={styles.hintArea}>
                {currentQuestion.hintUsed ? (
                  <Text style={[styles.hintStatus, { color: colors.textSecondary }]}>
                    ヒント使用済み
                  </Text>
                ) : hintTicketCount > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{
                      disabled: selectedChoice !== null || isUsingHint,
                      busy: isUsingHint,
                    }}
                    disabled={selectedChoice !== null || isUsingHint}
                    onPress={() => void handleUseHint()}
                    style={({ pressed }) => [
                      styles.hintButton,
                      {
                        backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                        borderColor: isDark ? '#64748B' : '#94A3B8',
                      },
                      (selectedChoice !== null || isUsingHint) && styles.disabledButton,
                      pressed && selectedChoice === null && !isUsingHint && styles.pressed,
                    ]}
                  >
                    {isUsingHint ? (
                      <ActivityIndicator size="small" color={colors.text} />
                    ) : (
                      <Text
                        style={[
                          styles.hintButtonText,
                          { color: isDark ? '#E2E8F0' : '#334155' },
                        ]}
                      >
                        ヒントチケットを使う（残り{hintTicketCount}枚）
                      </Text>
                    )}
                  </Pressable>
                ) : (
                  <Text style={[styles.hintStatus, { color: colors.textSecondary }]}>
                    ヒントチケットがありません
                  </Text>
                )}
              </View>
            ) : null}

            {/* Next-question box (matches #feedback-box in quiz.html:35-39 & quiz.js:490-502) */}
            {selectedChoice !== null ? (
              <Animated.View
                entering={FadeIn.duration(160)}
                style={[
                  styles.nextBox,
                  { backgroundColor: isDark ? '#0F172A' : '#F1F5F9' },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  onPress={handleNextPress}
                  style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
                >
                  <Text style={styles.actionButtonText}>
                    {currentIndex + 1 < quizzes.length ? '次の問題へ' : '結果を見る'}
                  </Text>
                </Pressable>
              </Animated.View>
            ) : null}
          </Animated.View>
        ) : null}

        {/* Submitting answers */}
        {phase === 'submitting' ? (
          <View style={styles.centerBlock}>
            <Text style={[styles.submittingHeading, { color: colors.text }]}>
              クイズ終了！
            </Text>
            <ActivityIndicator size="large" color={accentGreen} />
            <Text style={[styles.submittingText, { color: isDark ? '#FDBA74' : '#E65100' }]}>
              採点中…
            </Text>
          </View>
        ) : null}

        {/* Final result screen */}
        {phase === 'result' ? (
          <QuizResultView
            mode={quizMode}
            spotTitle={spotTitle}
            quizzes={quizzes}
            answerRecords={answerRecords}
            submitOk={submitResult.ok}
            submitStatus={submitResult.status}
            submitData={submitResult.data}
            badgeInfo={badgeInfo}
            onRetrySubmit={
              quizMode === 'challenge'
                ? () => void executeQuizSubmit(answerRecords, quizzes.length)
                : undefined
            }
            onReturnToMap={navigateBackToMap}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingVertical: 18,
    paddingBottom: 40,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 600,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 20,
    paddingHorizontal: 18,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  spotHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 2,
    paddingBottom: 10,
    marginBottom: 16,
  },
  spotTitle: {
    flex: 1,
    fontSize: 19,
    fontWeight: '700',
    lineHeight: 25,
  },
  progressText: {
    fontSize: 14,
    fontWeight: '700',
  },
  peekBanner: {
    marginBottom: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
  },
  peekBannerText: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 20,
  },
  centerBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 14,
  },
  statusMessage: {
    fontSize: 16,
    fontWeight: '600',
  },
  submittingHeading: {
    fontSize: 20,
    fontWeight: '700',
  },
  submittingText: {
    fontSize: 20,
    fontWeight: '700',
  },
  stateBlock: {
    gap: 14,
  },
  detailText: {
    fontSize: 13,
    fontWeight: '600',
  },
  guideBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  guideText: {
    fontSize: 13,
    lineHeight: 19,
  },
  actionStack: {
    gap: 10,
    marginTop: 4,
  },
  questionSection: {
    gap: 0,
  },
  questionText: {
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 26,
    marginBottom: 16,
  },
  choicesBox: {
    gap: 10,
  },
  choiceButton: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 2,
    borderRadius: 10,
  },
  choiceButtonText: {
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 22,
  },
  choicePressed: {
    opacity: 0.85,
  },
  choiceEliminated: {
    opacity: 0.45,
  },
  choiceEliminatedText: {
    textDecorationLine: 'line-through',
  },
  hintArea: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  hintButton: {
    minHeight: 38,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  hintStatus: {
    fontSize: 13,
    fontWeight: '600',
  },
  nextBox: {
    marginTop: 20,
    padding: 14,
    borderRadius: 10,
  },
  actionButton: {
    height: 46,
    borderRadius: 8,
    backgroundColor: '#0B6647',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  peekUseButton: {
    height: 46,
    borderRadius: 8,
    backgroundColor: '#0284C7',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryButton: {
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.85,
  },
});
