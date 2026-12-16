/**
 * 레시피 신고 바텀시트 — 레시피 상세(`app/recipe-detail.tsx`)와 AI 추천
 * 스와이프(`app/recipe-swipe.tsx`)에서 연다. Google Play 의 AI 생성 콘텐츠·
 * 사용자 제작 콘텐츠 정책이 요구하는 "앱을 벗어나지 않는 신고" 경로다
 * (docs/decisions/2026-10-24-recipe-content-report.md).
 *
 * - 사유(라디오, 필수) + 자세한 내용(선택, 500자) → `onSubmit(payload)`.
 *   대상별 API 호출은 부모가 고른다(상세: recipeId, 스와이프: 생성 DTO 스냅샷).
 * - 성공·409 DUPLICATE_REPORT(이미 신고)·404 RECIPE_NOT_FOUND 는 시트를 닫은 뒤 TopToast.
 *   RN <Modal> 은 별도 네이티브 창이라 열린 동안의 TopToast 는 스크림 뒤에
 *   깔린다 — 그 밖의 실패는 시트 안 inline 으로 보이고 입력을 유지한다.
 * - 제출 중에는 취소·배경 탭·핸들 드래그·Android 뒤로가기로 닫히지 않는다.
 * - 애니메이션·제스처는 useSheetGesture(RecipeSortSheet 와 같은 패턴), 키보드는
 *   keyboard-controller KAV(recipe-detail 의 부족 재료 시트와 같은 전제).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import {
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { useSheetGesture } from "@/hooks/useSheetGesture";
import { useToast } from "@/components/Toast";
import { SUPPORT_EMAIL } from "@/constants/config";
import {
  Colors,
  FontSize,
  FontWeight,
  Radius,
  Shadows,
  Spacing,
} from "@/constants/theme";
import { createSubmitGuard } from "@/utils/submitGuard";
import {
  RECIPE_REPORT_DETAIL_MAX_LENGTH,
  RECIPE_REPORT_REASONS,
  RECIPE_REPORT_SUCCESS_MESSAGE,
  buildRecipeReportMailtoUrl,
  buildRecipeReportPayload,
  resolveRecipeReportFailure,
  type RecipeReportFailure,
  type RecipeReportPayload,
  type RecipeReportReason,
} from "@/utils/recipeReport";

interface RecipeReportSheetProps {
  visible: boolean;
  /** 시트 상단에 보일 신고 대상 이름. */
  recipeName: string;
  /** 메일 대안 본문용 식별자. 저장 전 AI 추천 카드는 null. */
  recipeId: number | null;
  /** 서버 전송. reject 하면 `resolveRecipeReportFailure` 로 결과를 정한다. */
  onSubmit: (payload: RecipeReportPayload) => Promise<void>;
  /** 닫힘 애니메이션이 끝난 뒤 호출 — 부모가 visible 을 내린다. */
  onClose: () => void;
}

export function RecipeReportSheet({
  visible,
  recipeName,
  recipeId,
  onSubmit,
  onClose,
}: RecipeReportSheetProps) {
  const insets = useSafeAreaInsets();
  const { showTopToast } = useToast();

  const [reason, setReason] = useState<RecipeReportReason | null>(null);
  const [detail, setDetail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [validationMessage, setValidationMessage] = useState<string | null>(
    null,
  );
  // 시트에 머무는 실패(미배포·거절·재시도 가능). 다음 제출에서 비운다.
  const [failure, setFailure] = useState<RecipeReportFailure | null>(null);
  const [mailOpenFailed, setMailOpenFailed] = useState(false);

  // 같은 tick 의 두 번째 탭 차단 — submitting state 는 다음 렌더에야 버튼을 잠근다.
  const submitGuardRef = useRef(createSubmitGuard());
  // 닫힘 애니메이션이 끝난 뒤 띄울 TopToast(AddMenuSheet 의 pendingActionRef 패턴).
  const pendingToastRef = useRef<{
    message: string;
    variant: "success" | "info";
  } | null>(null);
  // inline 오류·메일 안내는 스크롤 내용 맨 끝에 붙는다. 작은 화면(maxHeight 88%)
  // 에서는 접힌 아래라 제출이 실패해도 버튼 문구만 돌아와 아무 일도 없어 보인다.
  // 실패를 넣을 때 표시해 두고, 새 높이가 반영된 뒤(onContentSizeChange) 끝까지
  // 내린다 — 같은 tick 의 scrollToEnd 는 늘어나기 전 높이 기준일 수 있다.
  const scrollRef = useRef<ScrollView>(null);
  const revealFeedbackRef = useRef(false);

  // 열 때마다 새 신고로 시작한다(이전 입력·오류가 남지 않게).
  useEffect(() => {
    if (!visible) return;
    setReason(null);
    setDetail("");
    setSubmitting(false);
    setValidationMessage(null);
    setFailure(null);
    setMailOpenFailed(false);
    pendingToastRef.current = null;
    revealFeedbackRef.current = false;
  }, [visible]);

  const handleContentSizeChange = () => {
    if (!revealFeedbackRef.current) return;
    revealFeedbackRef.current = false;
    scrollRef.current?.scrollToEnd({ animated: true });
  };

  const handleAfterClose = useCallback(() => {
    onClose();
    const toast = pendingToastRef.current;
    pendingToastRef.current = null;
    if (toast) showTopToast(toast);
  }, [onClose, showTopToast]);

  const { pan, sheetStyle, backdropStyle, close } = useSheetGesture(
    visible,
    handleAfterClose,
  );
  // 제출 중에는 핸들 드래그로도 닫지 않는다.
  pan.enabled(!submitting);

  // 취소·배경 탭·Android 뒤로가기 공용.
  const requestClose = () => {
    if (submitting) return;
    Keyboard.dismiss();
    close();
  };

  const handleSubmit = () => {
    void submitGuardRef.current(async () => {
      const built = buildRecipeReportPayload({ reason, detail });
      if (!built.ok) {
        revealFeedbackRef.current = true;
        setValidationMessage(built.message);
        return;
      }
      Keyboard.dismiss();
      setValidationMessage(null);
      setFailure(null);
      setMailOpenFailed(false);
      setSubmitting(true);
      try {
        await onSubmit(built.payload);
        // 닫히는 동안에도 submitting 을 유지해 버튼·뒤로가기를 잠가 둔다.
        pendingToastRef.current = {
          message: RECIPE_REPORT_SUCCESS_MESSAGE,
          variant: "success",
        };
        close();
      } catch (e) {
        const resolved = resolveRecipeReportFailure(e, SUPPORT_EMAIL);
        if (resolved.closeSheet) {
          pendingToastRef.current = resolved.toast;
          close();
          return;
        }
        revealFeedbackRef.current = true;
        setFailure(resolved);
        setSubmitting(false);
      }
    });
  };

  const handleOpenMail = () => {
    if (!SUPPORT_EMAIL) return;
    const url = buildRecipeReportMailtoUrl(SUPPORT_EMAIL, {
      recipeName,
      recipeId,
      reason,
      detail,
    });
    // 메일 앱이 없으면 reject 한다 — 주소는 selectable 이라 길게 눌러 복사할 수 있다.
    Linking.openURL(url)
      .then(() => setMailOpenFailed(false))
      .catch(() => setMailOpenFailed(true));
  };

  const canSubmit = reason !== null && !submitting;
  const inlineError = validationMessage ?? failure?.inlineMessage ?? null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={requestClose}
    >
      {/* Modal 내부 제스처용 root — Modal 이 별도 native window 라 앱 루트의
          GestureHandlerRootView 가 닿지 않는다. */}
      <GestureHandlerRootView style={styles.root}>
        {/* keyboard-controller 의 KAV — RN Modal 은 키보드를 피하지 않고(edge-to-
            edge 에서는 ADJUST_RESIZE 도 무효), RN 코어 KAV 는 Modal 안에서
            Keyboard 이벤트가 보장되지 않는다. padding 이 들어가면 시트와 안쪽
            ScrollView(flexShrink)가 줄어 하단 버튼이 키보드 위에 남는다. */}
        <KeyboardAvoidingView style={styles.container} behavior="padding">
          <Animated.View
            style={[styles.backdrop, backdropStyle]}
            pointerEvents={visible ? "auto" : "none"}
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={requestClose} />
          </Animated.View>

          <Animated.View
            testID="recipe-report.sheet.root"
            accessibilityViewIsModal
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 20) },
              sheetStyle,
            ]}
          >
            <GestureDetector gesture={pan}>
              <View style={styles.handleZone}>
                <View style={styles.handleBar} />
              </View>
            </GestureDetector>

            <ScrollView
              ref={scrollRef}
              style={styles.scroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={handleContentSizeChange}
            >
              <Text style={styles.title} accessibilityRole="header">
                레시피 신고하기
              </Text>
              <Text style={styles.recipeName} numberOfLines={2}>
                {recipeName}
              </Text>

              <Text style={styles.sectionLabel}>신고 사유</Text>
              <View accessibilityRole="radiogroup" style={styles.reasonList}>
                {RECIPE_REPORT_REASONS.map((item) => {
                  const selected = item.value === reason;
                  return (
                    <Pressable
                      key={item.value}
                      testID={`recipe-report.reason-${item.value.toLowerCase()}`}
                      onPress={() => {
                        setReason(item.value);
                        setValidationMessage(null);
                      }}
                      disabled={submitting}
                      accessibilityRole="radio"
                      accessibilityLabel={item.label}
                      accessibilityState={{
                        checked: selected,
                        disabled: submitting,
                      }}
                      style={({ pressed }) => [
                        styles.reasonRow,
                        selected && styles.reasonRowSelected,
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <Ionicons
                        name={
                          selected ? "radio-button-on" : "radio-button-off"
                        }
                        size={22}
                        color={selected ? Colors.primary : Colors.outline}
                      />
                      <Text
                        style={[
                          styles.reasonLabel,
                          selected && styles.reasonLabelSelected,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* 글자 수는 입력칸 아래가 아니라 라벨 줄에 둔다. 키보드가 열려
                  KAV 가 시트를 줄이면 입력칸 바로 아래는 ScrollView 보이는 영역
                  밖으로 밀려 입력 중에 'N/500' 을 볼 수 없었다(QA B2). */}
              <View style={styles.detailLabelRow}>
                <Text style={[styles.sectionLabel, styles.detailLabel]}>
                  자세한 내용 (선택)
                </Text>
                <Text
                  style={styles.counter}
                  accessibilityLabel={`${detail.length}자 입력, 최대 ${RECIPE_REPORT_DETAIL_MAX_LENGTH}자`}
                >
                  {detail.length}/{RECIPE_REPORT_DETAIL_MAX_LENGTH}
                </Text>
              </View>
              <TextInput
                testID="recipe-report.detail.input"
                value={detail}
                onChangeText={(value) => {
                  setDetail(value);
                  setValidationMessage(null);
                }}
                placeholder="어떤 점이 문제였는지 적어 주세요"
                placeholderTextColor={Colors.outline}
                multiline
                maxLength={RECIPE_REPORT_DETAIL_MAX_LENGTH}
                textAlignVertical="top"
                editable={!submitting}
                accessibilityLabel="자세한 내용"
                style={styles.detailInput}
              />

              {inlineError !== null && (
                <View
                  testID="recipe-report.error"
                  style={styles.inlineError}
                  accessibilityLiveRegion="polite"
                >
                  <Ionicons name="alert-circle" size={17} color={Colors.error} />
                  <Text style={styles.inlineErrorText}>{inlineError}</Text>
                </View>
              )}

              {/* 신고 API 에 닿지 못할 때의 보조 수단. 메일 앱은 앱을 벗어나므로
                  주 경로가 아니라 실패 뒤에만 보인다. */}
              {validationMessage === null &&
                failure?.supportHint != null &&
                SUPPORT_EMAIL !== null && (
                  <View style={styles.supportBox}>
                    <Text style={styles.supportText} selectable>
                      {failure.supportHint}
                    </Text>
                    <Pressable
                      testID="recipe-report.mail-button"
                      onPress={handleOpenMail}
                      accessibilityRole="button"
                      accessibilityLabel="메일 앱으로 신고 내용 보내기"
                      style={({ pressed }) => [
                        styles.supportBtn,
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <Ionicons
                        name="mail-outline"
                        size={16}
                        color={Colors.primary}
                      />
                      <Text style={styles.supportBtnText}>메일 보내기</Text>
                    </Pressable>
                    {mailOpenFailed && (
                      <Text
                        style={styles.supportNote}
                        accessibilityLiveRegion="polite"
                      >
                        메일 앱을 열지 못했어요. 주소를 길게 눌러 복사해 주세요
                      </Text>
                    )}
                  </View>
                )}
            </ScrollView>

            <View style={styles.actions}>
              <Pressable
                testID="recipe-report.cancel-button"
                onPress={requestClose}
                disabled={submitting}
                accessibilityRole="button"
                accessibilityState={{ disabled: submitting }}
                style={({ pressed }) => [
                  styles.cancelBtn,
                  submitting && styles.btnDisabled,
                  pressed && !submitting && { opacity: 0.7 },
                ]}
              >
                <Text style={styles.cancelText}>취소</Text>
              </Pressable>
              <Pressable
                testID="recipe-report.submit-button"
                onPress={handleSubmit}
                disabled={!canSubmit}
                accessibilityRole="button"
                accessibilityLabel="신고하기"
                accessibilityState={{ disabled: !canSubmit, busy: submitting }}
                style={({ pressed }) => [
                  styles.submitBtn,
                  !canSubmit && !submitting && styles.submitBtnDisabled,
                  pressed &&
                    canSubmit && {
                      opacity: 0.85,
                      transform: [{ scale: 0.97 }],
                    },
                ]}
              >
                {submitting ? (
                  <ActivityIndicator color={Colors.onPrimary} />
                ) : (
                  <Text
                    style={[
                      styles.submitText,
                      !canSubmit && styles.submitTextDisabled,
                    ]}
                  >
                    신고하기
                  </Text>
                )}
              </Pressable>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(25, 28, 29, 0.45)",
  },
  sheet: {
    backgroundColor: Colors.surfaceContainerLowest,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingHorizontal: Spacing.xl,
    maxHeight: "88%",
    // 키보드가 KAV padding 으로 공간을 줄이면 시트가 위로 넘치지 않고 줄어든다.
    flexShrink: 1,
    ...Shadows.ambient,
  },
  // 드래그 hit zone — RecipeSortSheet 와 같은 크기.
  handleZone: {
    alignItems: "center",
    paddingTop: Spacing.md,
    paddingBottom: Spacing.base,
    paddingHorizontal: Spacing.xl,
  },
  handleBar: {
    width: 36,
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainerHighest,
  },
  scroll: {
    flexGrow: 0,
    // 시트가 줄면 스크롤 영역이 줄고 하단 actions 는 남는다.
    flexShrink: 1,
  },
  title: {
    fontSize: FontSize.titleLg,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
  },
  recipeName: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.medium,
    color: Colors.onSurfaceVariant,
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  sectionLabel: {
    fontSize: FontSize.labelMd,
    fontWeight: FontWeight.bold,
    color: Colors.onSurfaceVariant,
    marginBottom: Spacing.sm,
  },
  reasonList: {
    marginBottom: Spacing.lg,
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    minHeight: 48,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.lg,
  },
  reasonRowSelected: {
    backgroundColor: "rgba(0, 109, 55, 0.07)",
  },
  reasonLabel: {
    flex: 1,
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
  },
  reasonLabelSelected: {
    color: Colors.primary,
    fontWeight: FontWeight.bold,
  },
  detailInput: {
    minHeight: 96,
    maxHeight: 160,
    backgroundColor: Colors.fieldBackground,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
    fontSize: FontSize.bodyMd,
    lineHeight: 20,
    color: Colors.onSurface,
  },
  detailLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  detailLabel: {
    flexShrink: 1,
    marginBottom: 0,
  },
  counter: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
  },
  inlineError: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.errorContainer,
    marginTop: Spacing.md,
  },
  inlineErrorText: {
    flex: 1,
    fontSize: FontSize.bodySm,
    lineHeight: 18,
    fontWeight: FontWeight.semiBold,
    color: Colors.error,
  },
  supportBox: {
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surfaceContainerLow,
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  supportText: {
    fontSize: FontSize.bodySm,
    lineHeight: 18,
    fontWeight: FontWeight.medium,
    color: Colors.onSurfaceVariant,
  },
  // 앱 밖으로 나가는 유일한 대안이라 터치 영역을 Android 최소 48dp 로 둔다
  // (시트의 다른 컨트롤도 48–52dp). hitSlop 대신 실제 높이로 잡는다.
  supportBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: Spacing.xs,
    minHeight: 48,
    paddingRight: Spacing.md,
  },
  supportBtnText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  supportNote: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
  },
  actions: {
    flexDirection: "row",
    gap: Spacing.md,
    paddingTop: Spacing.base,
    paddingBottom: Spacing.sm,
  },
  cancelBtn: {
    height: 52,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: Colors.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.bold,
    color: Colors.onSurfaceVariant,
  },
  btnDisabled: {
    opacity: 0.4,
  },
  submitBtn: {
    flex: 1,
    height: 52,
    borderRadius: Radius.xl,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...Shadows.fab,
  },
  submitBtnDisabled: {
    backgroundColor: Colors.surfaceContainerHighest,
    shadowOpacity: 0,
    elevation: 0,
  },
  submitText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
  },
  submitTextDisabled: {
    color: Colors.onSurfaceVariant,
    opacity: 0.45,
  },
});
