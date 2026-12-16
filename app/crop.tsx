import { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  Pressable,
  ActivityIndicator,
  StyleSheet,
  Image,
  BackHandler,
} from "react-native";
import { useFocusEffect, useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import * as ImageManipulator from "expo-image-manipulator";

import {
  Colors,
  Spacing,
  FontSize,
  FontWeight,
  Radius,
  Shadows,
  LetterSpacing,
} from "@/constants/theme";
import { OCR_LOADING_TIPS } from "@/constants/ocrTips";
import {
  parseReceiptImage,
  ocrPending,
  OcrParseError,
} from "@/services/ocr";
import { useToast } from "@/components/Toast";
import {
  getOcrResize,
  OCR_MAX_UPLOAD_EDGE_PX,
} from "@/utils/ocrUploadBudget";
import { computeCropRect } from "@/utils/cropGeometry";

// ─── Corner Handle ────────────────────────────────────────────────────────────

function CornerHandle({ position }: { position: "tl" | "tr" | "bl" | "br" }) {
  const borderStyle = {
    tl: { borderTopWidth: 4, borderLeftWidth: 4, top: -2, left: -2, borderTopLeftRadius: 4 },
    tr: { borderTopWidth: 4, borderRightWidth: 4, top: -2, right: -2, borderTopRightRadius: 4 },
    bl: { borderBottomWidth: 4, borderLeftWidth: 4, bottom: -2, left: -2, borderBottomLeftRadius: 4 },
    br: { borderBottomWidth: 4, borderRightWidth: 4, bottom: -2, right: -2, borderBottomRightRadius: 4 },
  }[position];

  return <View style={[styles.cornerHandle, borderStyle as any]} />;
}

// ─── Processing Overlay ───────────────────────────────────────────────────────

function ProcessingOverlay({
  progress,
  tipIndex,
  bottomInset,
  onCancel,
}: {
  progress: number;
  tipIndex: number;
  bottomInset: number;
  onCancel: () => void;
}) {
  return (
    <View style={styles.overlayProcessing}>
      <View style={styles.overlayContent}>
        <ActivityIndicator size="large" color={Colors.primaryContainer} />
        <Text style={styles.progressText}>{Math.round(progress)}% 완료</Text>
        <View style={styles.progressBarTrack}>
          <View
            style={[styles.progressBarFill, { width: `${progress}%` }]}
          />
        </View>
        <View style={styles.tipBlock}>
          <Text style={styles.tipTitle}>그거 아셨나요?</Text>
          <Text style={styles.tipBody}>
            {OCR_LOADING_TIPS[tipIndex % OCR_LOADING_TIPS.length]}
          </Text>
        </View>
      </View>
      {/* The overlay covers the top-bar "취소", so it needs its own exit.
          Sits where the (disabled) OCR CTA is, pinned so tips don't move it. */}
      <View style={[styles.overlayCancelArea, { paddingBottom: bottomInset }]}>
        <Pressable
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel="인식 취소"
          style={({ pressed }) => [
            styles.overlayCancelBtn,
            pressed && { opacity: 0.6 },
          ]}
        >
          <Text style={styles.overlayCancelText}>취소</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ─── Crop Screen ──────────────────────────────────────────────────────────────

// Longer than a double-tap interval (~300ms), short enough not to be felt.
const TAP_THROUGH_GUARD_MS = 500;

// 업로드 전 긴 변 상한은 utils/ocrUploadBudget.ts 의 OCR_MAX_UPLOAD_EDGE_PX(2048).
// 12MP 촬영의 크롭(창이 정사각형이라 세로 사진 기준 ≈2420×2420)이 그대로 올라가면 수 MB라 저속망에서 120초
// 타임아웃을 잠식하고 서버 multipart 한도(1 MiB)에 걸린다. 여기서 긴 변을 먼저
// 줄이고, 파일 크기 예산(900 KiB)은 services/ocr.ts 가 업로드 직전에 재서 맞춘다.

const IMAGE_LOAD_FAILED_MESSAGE =
  "사진을 불러오지 못했어요. 취소 후 다른 사진을 선택해주세요";
const NO_CANDIDATES_MESSAGE =
  "인식된 식재료가 없어요. 영역을 다시 맞춰 시도하거나, 취소 후 직접 추가해주세요";

/**
 * 크롭 창 영역을 잘라 업로드 원본(JPEG compress 1.0)을 만든다. 원본은 한 번만
 * 디코드하고, 크롭 좌표는 그 비트맵의 실제 크기로 환산해 같은 비트맵에서 자른다
 * — Android `Image.getSize` 는 큰 사진을 다운샘플한 크기를 주기 때문이다
 * (utils/cropGeometry.ts). 디코드 사이에 취소됐으면 null.
 */
async function cropImageForOcr(
  uri: string,
  geometry: Omit<Parameters<typeof computeCropRect>[0], "pixel">,
  isStale: () => boolean,
): Promise<ImageManipulator.ImageResult | null> {
  const sourceContext = ImageManipulator.ImageManipulator.manipulate(uri);
  let source: ImageManipulator.ImageRef | null = null;
  let cropContext: ImageManipulator.ImageManipulatorContext | null = null;
  let cropped: ImageManipulator.ImageRef | null = null;
  try {
    source = await sourceContext.renderAsync();
    if (isStale()) return null;

    const {
      originX,
      originY,
      width,
      height,
      source: rectSource,
    } = computeCropRect({
      ...geometry,
      pixel: { width: source.width, height: source.height },
    });
    if (__DEV__) {
      console.log(
        `[crop] display ${geometry.display.width}x${geometry.display.height} pixel ${source.width}x${source.height} → ${width}x${height}@${originX},${originY} (${rectSource})`,
      );
    }
    if (width <= 0 || height <= 0) {
      // OcrParseError so the caller's catch toasts this message as-is.
      throw new OcrParseError("사진이 영역 안에 들어오도록 다시 맞춰주세요");
    }

    // crop 뒤에 한 축만 지정한 resize 로 비율을 유지하며 긴 변을
    // OCR_MAX_UPLOAD_EDGE_PX 로 줄인다. 작으면 업스케일하지 않는다.
    cropContext = ImageManipulator.ImageManipulator.manipulate(source).crop({
      originX,
      originY,
      width,
      height,
    });
    const resize = getOcrResize({ width, height }, OCR_MAX_UPLOAD_EDGE_PX);
    if (resize) cropContext.resize(resize);
    cropped = await cropContext.renderAsync();
    return await cropped.saveAsync({
      format: ImageManipulator.SaveFormat.JPEG,
      compress: 1.0,
    });
  } finally {
    cropped?.release();
    cropContext?.release();
    source?.release();
    sourceContext.release();
  }
}

export default function CropScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { showTopToast } = useToast();
  const { uri } = useLocalSearchParams<{ uri: string }>();

  const [isProcessing, setIsProcessing] = useState(false);
  const [inlineError, setInlineError] = useState("");
  const [progress, setProgress] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);
  const progressRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tipRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // OCR run bookkeeping. `runIdRef` is bumped on every start / cancel / unmount
  // so a response that arrives late can tell it's stale and must not navigate.
  const runIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The overlay "취소" sits exactly on the OCR CTA, so the second tap of a
  // double-tap lands on the opposite button (start → instant silent cancel,
  // cancel → instant restart). These timestamps let each press ignore that.
  const startedAtRef = useRef(0);
  const cancelledAtRef = useRef(0);

  // 화면 배치용 이미지 크기(Image.getSize). Android 는 Fresco 다운샘플 때문에 긴 변
  // 2048px 를 넘는 사진이면 실제보다 2·4배 작게 온다 — 크롭 좌표는 CTA 를 누른
  // 뒤 디코드한 실제 크기로 환산한다(cropImageForOcr).
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  // Image.getSize 실패. imageSize 가 {0,0} 인 채로 남아 "불러오는 중" 안내만
  // 반복되지 않게 실패를 따로 기억하고 CTA 를 잠근다. 성공하면 반드시 되돌린다.
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  // Container view layout dimensions
  const [layout, setLayout] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (uri) {
      Image.getSize(
        uri,
        (width, height) => {
          setImageSize({ width, height });
          setImageLoadFailed(false);
          setInlineError("");
        },
        () => {
          setImageLoadFailed(true);
          showTopToast({
            message: "사진을 불러오지 못했어요. 다시 선택해주세요",
            variant: "error",
          });
        }
      );
    }
  }, [uri, showTopToast]);

  // Gestures state
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const hasInteracted = useSharedValue(false);

  const pinchGesture = Gesture.Pinch()
    .onBegin(() => {
      hasInteracted.value = true;
    })
    .onUpdate((e) => {
      scale.value = savedScale.value * e.scale;
    })
    .onEnd(() => {
      savedScale.value = scale.value;
    });

  const panGesture = Gesture.Pan()
    .onBegin(() => {
      hasInteracted.value = true;
    })
    .onUpdate((e) => {
      translateX.value = savedTranslateX.value + e.translationX;
      translateY.value = savedTranslateY.value + e.translationY;
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  const composedGesture = Gesture.Simultaneous(pinchGesture, panGesture);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { translateX: translateX.value },
        { translateY: translateY.value },
        { scale: scale.value },
      ],
    };
  });

  const overlayAnimatedStyle = useAnimatedStyle(() => {
    return {
      opacity: withTiming(hasInteracted.value ? 0 : 1, { duration: 200 }),
    };
  });

  const cleanup = useCallback(() => {
    if (progressRef.current) clearInterval(progressRef.current);
    if (tipRef.current) clearInterval(tipRef.current);
  }, []);

  // Invalidates the in-flight run: aborts the upload and drops the pending
  // add-confirm navigation. Safe to call when nothing is running.
  const invalidateRun = useCallback(() => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    if (navTimerRef.current) {
      clearTimeout(navTimerRef.current);
      navTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanup();
      invalidateRun();
    };
  }, [cleanup, invalidateRun]);

  // User-initiated cancel (overlay button / Android back). Stays on this
  // screen so the user can re-crop or retry; deliberately no toast.
  const cancelProcessing = useCallback(() => {
    invalidateRun();
    cleanup();
    setIsProcessing(false);
    setProgress(0);
    setTipIndex(0);
  }, [cleanup, invalidateRun]);

  // Overlay button only — Android back / blur cancel immediately.
  const handleOverlayCancel = useCallback(() => {
    if (Date.now() - startedAtRef.current < TAP_THROUGH_GUARD_MS) return;
    cancelledAtRef.current = Date.now();
    cancelProcessing();
  }, [cancelProcessing]);

  // Leaving without unmounting (e.g. a notification tap pushes a route on top
  // of this modal) counts as a cancel — otherwise the late response would push
  // add-confirm over wherever the user went, and the back handler below would
  // swallow that screen's back press. Harmless after our own add-confirm push.
  useFocusEffect(
    useCallback(() => {
      return () => cancelProcessing();
    }, [cancelProcessing]),
  );

  // Registered only while processing — this screen stays mounted underneath
  // add-confirm, so an unconditional handler would hijack its back press.
  useEffect(() => {
    if (!isProcessing) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      cancelProcessing();
      return true;
    });
    return () => sub.remove();
  }, [isProcessing, cancelProcessing]);

  const startProcessing = async () => {
    if (!uri) {
      setInlineError("사진을 다시 선택해주세요");
      return;
    }
    // CTA 는 잠겨 있고 안내는 inline 으로 계속 보인다 — 방어용.
    if (imageLoadFailed) return;
    if (imageSize.width === 0 || layout.width === 0) {
      setInlineError("사진을 불러오는 중이에요. 잠시만 기다려주세요");
      return;
    }
    if (isProcessing) return;
    if (Date.now() - cancelledAtRef.current < TAP_THROUGH_GUARD_MS) return;
    startedAtRef.current = Date.now();

    invalidateRun();
    const runId = runIdRef.current;
    const isStale = () => runIdRef.current !== runId;
    const controller = new AbortController();
    abortRef.current = controller;

    setIsProcessing(true);
    setInlineError("");
    setProgress(0);
    setTipIndex(0);

    const startTime = Date.now();
    progressRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      let next: number;
      if (elapsed < 3000) {
        next = 80 * (1 - Math.pow(1 - elapsed / 3000, 2));
      } else {
        const slow = ((elapsed - 3000) / 7000) * 15;
        next = 80 + Math.min(slow, 15);
      }
      setProgress(Math.min(next, 95));
    }, 100);

    tipRef.current = setInterval(() => {
      setTipIndex((i) => (i + 1) % OCR_LOADING_TIPS.length);
    }, 3000);

    // 화면 변환은 첫 await 전에 읽어 둔다(디코드 중 값이 바뀌어도 누른 시점 기준).
    const cropGeometry = {
      layout,
      display: imageSize,
      transform: {
        translateX: translateX.value,
        translateY: translateY.value,
        scale: scale.value,
      },
    };

    try {
      // 1–2. Crop — 화면 크롭 창(styles.cropWindow)을 원본 픽셀 사각형으로 바꿔
      //      자르고 긴 변을 줄인다. 여기서는 compress 1.0 으로 저장하고, 업로드용
      //      JPEG(0.8부터 예산 사다리)는 parseReceiptImage 가 이 결과에서 매번 새로
      //      만든다. 디코드 실패는 아래 catch 의 "사진을 처리하지 못했어요"다.
      const manipResult = await cropImageForOcr(uri, cropGeometry, isStale);

      // Cancelled while cropping — don't start the upload.
      if (manipResult === null || isStale()) return;

      // 3. Upload to OCR — 크기(width/height)도 넘겨 예산 사다리의 축소 단계를
      //    계산하게 한다.
      const candidates = await parseReceiptImage(
        manipResult,
        controller.signal,
      );

      // Cancelled / left the screen while the response was in flight. The
      // canceller already reset the UI (and a newer run may own the timers),
      // so just drop the result.
      if (isStale()) return;

      // 후보 0건(형태 미관찰, BE-OCR-3): 100% 로 채우고 빈 카드로 넘기면 인식이
      // 된 것처럼 보인다. crop 에 머물러 inline 으로 알린다 — iOS fullScreenModal
      // 에선 토스트가 안 보일 수 있다. 사용자는 영역을 다시 맞춰 재시도하거나
      // 취소 후 직접 추가한다.
      if (candidates.length === 0) {
        cleanup();
        abortRef.current = null;
        setIsProcessing(false);
        setProgress(0);
        setTipIndex(0);
        setInlineError(NO_CANDIDATES_MESSAGE);
        return;
      }

      cleanup();
      setProgress(100);
      navTimerRef.current = setTimeout(() => {
        navTimerRef.current = null;
        if (isStale()) return;
        abortRef.current = null;
        setIsProcessing(false);
        setProgress(0);
        setTipIndex(0);
        ocrPending.set(candidates);
        router.push("/add-confirm" as never);
      }, 300);
    } catch (e: any) {
      // Cancel / unmount: checked before anything else so an aborted request
      // never surfaces as an "OCR 실패" toast. The canceller already reset the
      // UI (and a newer run may own the timers), so don't touch them here.
      if (isStale()) return;

      cleanup();
      abortRef.current = null;
      setIsProcessing(false);
      setProgress(0);
      setTipIndex(0);
      if (e instanceof OcrParseError && e.cancelled) return;
      // 확정 세션 만료는 원래 요청의 401 로 돌아온다(services/api.ts). 곧 /login
      // 으로 교체되므로 토스트만 생략한다 — 위의 상태 복구는 이미 끝났다.
      if (e instanceof OcrParseError && e.status === 401) return;
      // Non-OcrParseError (e.g. a native ImageManipulator failure) carries a
      // raw, often English message — never show it.
      const msg =
        e instanceof OcrParseError
          ? e.message
          : "사진을 처리하지 못했어요. 다시 시도해주세요";
      showTopToast({ message: msg, variant: "error" });
    }
  };

  // 로드 실패 안내는 상태에서 파생시켜 onLayout 의 inlineError 초기화에 지워지지 않는다.
  const shownInlineError = imageLoadFailed
    ? IMAGE_LOAD_FAILED_MESSAGE
    : inlineError;
  const isCtaDisabled = isProcessing || imageLoadFailed;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* ── Top Bar ── */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => {
            if (isProcessing) cancelProcessing();
            router.back();
          }}
          style={({ pressed }) => [
            styles.cancelBtn,
            pressed && { opacity: 0.6 },
          ]}
        >
          <Text style={styles.cancelText}>취소</Text>
        </Pressable>
      </View>

      {/* ── Main area ── */}
      <View style={styles.mainArea}>
        <View 
          style={styles.imageContainer}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setLayout({ width, height });
            // 크기가 바뀔 때만 안내를 지운다. inline 안내가 나타나면 mainArea 의
            // 가운데 정렬이 밀려 이 뷰의 y 만 바뀌어도 onLayout 이 다시 오는데,
            // 여기서 무조건 지우면 방금 띄운 안내가 같은 프레임에 사라진다.
            if (width !== layout.width || height !== layout.height) {
              setInlineError("");
            }
          }}
        >
          {uri ? (
            <GestureDetector gesture={composedGesture}>
              <Animated.Image
                source={{ uri }}
                style={[styles.image, animatedStyle]}
                resizeMode="cover"
              />
            </GestureDetector>
          ) : (
            <View style={[styles.image, styles.imagePlaceholder]}>
              <Ionicons name="image-outline" size={48} color={Colors.outline} />
            </View>
          )}

          {/* 4-panel dimmed overlay — center is transparent */}
          <View style={styles.dimTop} pointerEvents="none" />
          <View style={styles.dimMiddleRow} pointerEvents="none">
            <View style={styles.dimLeft} />
            <View style={styles.cropWindow} />
            <View style={styles.dimRight} />
          </View>
          <View style={styles.dimBottom} pointerEvents="none" />

          {/* Crop frame (handles + grid + pinch icon) */}
          <View style={styles.cropRegion} pointerEvents="none">
            <Animated.View style={[styles.cropBox, overlayAnimatedStyle]}>
              <View style={styles.gridVertical1} />
              <View style={styles.gridVertical2} />
              <View style={styles.gridHorizontal1} />
              <View style={styles.gridHorizontal2} />
            </Animated.View>

            <CornerHandle position="tl" />
            <CornerHandle position="tr" />
            <CornerHandle position="bl" />
            <CornerHandle position="br" />

            {/* Hint icon only, since pinch applies anywhere */}
            <Animated.View style={[styles.pinchIcon, overlayAnimatedStyle]}>
              <Ionicons name="resize" size={28} color="#FFFFFF" />
            </Animated.View>
          </View>
        </View>

        <View style={styles.helpBubble}>
          <Text style={styles.helpText}>
            영역을 맞추세요 (핀치로 확대/축소)
          </Text>
        </View>
        {shownInlineError !== "" && (
          <View style={styles.inlineValidation}>
            <Ionicons name="alert-circle" size={17} color={Colors.error} />
            <Text style={styles.inlineValidationText}>{shownInlineError}</Text>
          </View>
        )}
      </View>

      {/* ── Bottom CTA ── */}
      <View
        style={[
          styles.bottomArea,
          { paddingBottom: Math.max(insets.bottom, 16) + 8 },
        ]}
      >
        <Pressable
          onPress={startProcessing}
          disabled={isCtaDisabled}
          // Label on the Pressable so the screen reader still has a name for
          // the button while its visible text is hidden during processing.
          accessibilityRole="button"
          accessibilityLabel="식재료 인식하기"
          style={({ pressed }) => [
            styles.ocrButton,
            isCtaDisabled ? styles.ocrButtonDisabled : styles.ocrButtonActive,
            !isCtaDisabled &&
              pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
          ]}
        >
          {/* Label hidden while processing: the overlay "취소" sits exactly
              on this button, and any bleed-through mixed the two labels
              ("식재료 취소 인식하기" on device). The pill keeps its height. */}
          {!isProcessing && (
            <Text
              style={[
                styles.ocrButtonText,
                imageLoadFailed && styles.ocrButtonTextDisabled,
              ]}
            >
              식재료 인식하기
            </Text>
          )}
        </Pressable>
      </View>

      {/* ── Processing Overlay ── */}
      {isProcessing && (
        <ProcessingOverlay
          progress={progress}
          tipIndex={tipIndex}
          bottomInset={Math.max(insets.bottom, 16) + 8}
          onCancel={handleOverlayCancel}
        />
      )}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  topBar: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
    zIndex: 60,
  },
  cancelBtn: {
    paddingVertical: Spacing.sm,
    paddingRight: Spacing.base,
  },
  cancelText: {
    fontSize: FontSize.titleLg,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  mainArea: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    justifyContent: "center",
    alignItems: "center",
  },
  imageContainer: {
    width: "100%",
    aspectRatio: 3 / 4,
    borderRadius: Radius.xl,
    overflow: "hidden",
    backgroundColor: Colors.surfaceContainerLow,
  },
  image: {
    width: "100%",
    height: "100%",
  },
  imagePlaceholder: {
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Colors.surfaceContainerLow,
  },
  // 4-panel dimmed overlay (top 20%, middle sides 10% each, bottom 20%)
  dimTop: {
    ...StyleSheet.absoluteFillObject,
    bottom: "80%",
    backgroundColor: "rgba(0, 0, 0, 0.50)",
  },
  dimBottom: {
    ...StyleSheet.absoluteFillObject,
    top: "80%",
    backgroundColor: "rgba(0, 0, 0, 0.50)",
  },
  dimMiddleRow: {
    position: "absolute",
    top: "20%",
    left: 0,
    right: 0,
    height: "60%",
    flexDirection: "row",
  },
  dimLeft: {
    width: "10%",
    backgroundColor: "rgba(0, 0, 0, 0.50)",
  },
  cropWindow: {
    flex: 1, // transparent center — shows image through
  },
  dimRight: {
    width: "10%",
    backgroundColor: "rgba(0, 0, 0, 0.50)",
  },

  // Crop frame overlay (handles, pinch)
  cropRegion: {
    position: "absolute",
    top: "20%",
    left: "10%",
    width: "80%",
    height: "60%",
  },
  cropBox: {
    flex: 1,
    borderRadius: Radius.md,
    overflow: "hidden",
  },
  gridVertical1: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: "33.333%",
    width: 1,
    backgroundColor: "rgba(255, 255, 255, 0.45)",
  },
  gridVertical2: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: "66.666%",
    width: 1,
    backgroundColor: "rgba(255, 255, 255, 0.45)",
  },
  gridHorizontal1: {
    position: "absolute",
    top: "33.333%",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.45)",
  },
  gridHorizontal2: {
    position: "absolute",
    top: "66.666%",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.45)",
  },
  cornerHandle: {
    position: "absolute",
    width: 24,
    height: 24,
    borderColor: "#FFFFFF",
  },
  pinchIcon: {
    position: "absolute",
    top: "50%",
    left: "50%",
    marginTop: -28,
    marginLeft: -28,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255, 255, 255, 0.20)",
    justifyContent: "center",
    alignItems: "center",
  },
  helpBubble: {
    marginTop: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surfaceContainerLow,
    borderRadius: Radius.xl,
  },
  helpText: {
    fontSize: FontSize.titleSm,
    fontWeight: FontWeight.medium,
    color: Colors.onSurfaceVariant,
  },
  inlineValidation: {
    width: "100%",
    marginTop: Spacing.md,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.errorContainer,
  },
  inlineValidationText: {
    flex: 1,
    fontSize: FontSize.bodySm,
    lineHeight: 18,
    fontWeight: FontWeight.semiBold,
    color: Colors.error,
  },
  bottomArea: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.base,
  },
  // Matches detail.tsx "수정 완료" (saveBtn) so all primary CTAs share the
  // same flat single-color shape, no gradient/glow.
  ocrButton: {
    height: 56,
    borderRadius: Radius.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  ocrButtonActive: {
    backgroundColor: Colors.primary,
    ...Shadows.fab,
  },
  ocrButtonDisabled: {
    backgroundColor: Colors.surfaceContainerHigh,
  },
  ocrButtonText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
    letterSpacing: LetterSpacing.tight,
  },
  // 사진 로드 실패로 잠긴 CTA: 회색 배경 위에 흰 글자가 남지 않게.
  ocrButtonTextDisabled: {
    color: Colors.onSurfaceVariant,
  },
  overlayProcessing: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 9999,
    elevation: 9999,
  },
  overlayContent: {
    alignItems: "center",
    paddingHorizontal: Spacing.xxl,
    gap: Spacing.lg,
  },
  progressText: {
    fontSize: FontSize.headlineMd,
    fontWeight: FontWeight.extraBold,
    color: "#FFFFFF",
    letterSpacing: LetterSpacing.tight,
  },
  progressBarTrack: {
    width: 200,
    height: 6,
    borderRadius: Radius.full,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryContainer,
  },
  tipBlock: {
    marginTop: Spacing.xl,
    alignItems: "center",
    gap: Spacing.sm,
  },
  tipTitle: {
    fontSize: FontSize.titleSm,
    fontWeight: FontWeight.bold,
    color: "rgba(255, 255, 255, 0.70)",
    letterSpacing: LetterSpacing.wide,
  },
  tipBody: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.medium,
    color: "#FFFFFF",
    textAlign: "center",
    lineHeight: 24,
  },
  // Mirrors bottomArea / ocrButton geometry so "취소" lands on the CTA's spot.
  overlayCancelArea: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.xl,
  },
  // Opaque, same as ConfirmModal's cancel button — a translucent face let
  // the disabled CTA underneath show through (device QA 2026-09-24).
  overlayCancelBtn: {
    height: 56,
    borderRadius: Radius.xl,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surfaceContainerHigh,
  },
  overlayCancelText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onSurfaceVariant,
    letterSpacing: LetterSpacing.tight,
  },
});
