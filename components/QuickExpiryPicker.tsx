import { useEffect, useMemo, useRef } from "react";
import { Text } from "@/components/Text";
import { View, Pressable, StyleSheet } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  Colors,
  FontSize,
  FontWeight,
  Press,
  Radius,
  Spacing,
} from "@/constants/theme";
import { type StorageType } from "@/constants/domain";
import { useIngredientMaster } from "@/context/IngredientMasterContext";
import { toISODate, formatDaysApprox } from "@/utils/dateUtils";
import {
  addDays,
  findStorageOptionForStorage,
  getStorageWindowDays,
} from "@/utils/ingredientEntryRules";

// 칩 글꼴 배율 상한(AppSearchChipsHeader 의 CHIP_MAX_FONT_SCALE 과 같은 값).
// 세 칩이 한 줄을 3등분한 고정 폭이라 200% 에서 '약 1개월'이 '약 1개 / 월'로
// 접혔다(QA L-5, 412dp). 값 줄은 한 줄로 두고, 좁은 기기에서 1.3x 로도 넘치면
// ('약 11개월', 360dp) 줄바꿈 대신 글자를 조금 줄인다(adjustsFontSizeToFit).
const EXPIRY_CHIP_MAX_FONT_SCALE = 1.3;

// ─── Props ────────────────────────────────────────────────────────────────────

interface QuickExpiryPickerProps {
  /** Master ingredient ID. Undefined when the user's item isn't in the catalog. */
  ingredientId: number | undefined;
  /** Null = 보관 미선택. 칩이 어떤 룩업을 해야 하는지 모르므로 렌더 안 됨. */
  storage: StorageType | null;
  /** Anchor used to compute the expiry date (purchase + window). */
  purchaseDate: Date;
  /**
   * 현재 만료일. 어느 칩 값과 정확히 일치하는지 비교해 해당 칩을 강조.
   * Null이면 어떤 칩도 강조되지 않음.
   */
  expirationDate: Date | null;
  onPick: (date: Date) => void;
}

// ─── Component ────────────────────────────────────────────────────────────────
// Renders nothing if we don't have a master record for the current
// (ingredient, storage) pair — caller doesn't need to guard.

export function QuickExpiryPicker({
  ingredientId,
  storage,
  purchaseDate,
  expirationDate,
  onPick,
}: QuickExpiryPickerProps) {
  const { snapshot } = useIngredientMaster();

  const match = useMemo(() => {
    if (ingredientId == null || storage == null) return undefined;
    const opts = snapshot?.optionsByIngredientId.get(ingredientId);
    if (!opts) return undefined;
    return findStorageOptionForStorage(opts, storage);
  }, [ingredientId, storage, snapshot]);

  // 보관 방법이 바뀌면 기준 부분을 짧게 움직여 결과가 달라진 것을 알린다.
  // 완전히 숨겼다 띄우지 않으므로 움직임이 끊겨도 내용은 보인다.
  const change = useSharedValue(0);
  const shownStorage = useRef(storage);
  useEffect(() => {
    if (shownStorage.current === storage) return;
    shownStorage.current = storage;
    change.set(1);
    // 시스템의 동작 줄이기가 켜져 있으면 바로 끝난다.
    change.set(
      withTiming(0, { duration: 200, reduceMotion: ReduceMotion.System }),
    );
  }, [storage, change]);
  const changedStyle = useAnimatedStyle(() => ({
    opacity: 1 - change.get() * 0.6,
    transform: [{ translateY: change.get() * -Spacing.sm }],
  }));

  if (!match) return null;

  const apply = (days: number) => {
    onPick(addDays(purchaseDate, days));
  };

  // Day counts used by both the label formatter and the date calculation
  // — same source so the chip's label and its onPick result can never drift.
  // For API-sourced data `metric` is always "Days" (multiplier 1); for seed
  // fallback the multiplier converts to days.
  const {
    min: minDays,
    avg: avgDays,
    max: maxDays,
  } = getStorageWindowDays(match);

  // Derive the active chip from the current expirationDate. Uses the *same*
  // formula as `apply` so clicking a chip and then comparing back hits 1-1.
  // Order matters on ties (min == max): min wins → then avg → then max.
  const activeMetric: "min" | "avg" | "max" | null = (() => {
    if (!expirationDate) return null;
    const expIso = toISODate(expirationDate);
    if (expIso === toISODate(addDays(purchaseDate, minDays))) return "min";
    if (expIso === toISODate(addDays(purchaseDate, avgDays))) return "avg";
    if (expIso === toISODate(addDays(purchaseDate, maxDays))) return "max";
    return null;
  })();

  return (
    <Animated.View style={[styles.wrap, changedStyle]}>
      <Text style={styles.basis} accessibilityLiveRegion="polite">
        {`${match.storageType} 보관 기준 · 구매일부터`}
      </Text>
      <View style={styles.buttons}>
        <Btn
          prefix="최소"
          days={minDays}
          active={activeMetric === "min"}
          onPress={() => apply(minDays)}
        />
        <Btn
          prefix="평균"
          days={avgDays}
          active={activeMetric === "avg"}
          onPress={() => apply(avgDays)}
        />
        <Btn
          prefix="최대"
          days={maxDays}
          active={activeMetric === "max"}
          onPress={() => apply(maxDays)}
        />
      </View>
    </Animated.View>
  );
}

// ─── Button ───────────────────────────────────────────────────────────────────

function Btn({
  prefix,
  days,
  active,
  onPress,
}: {
  prefix: string;
  /** Raw day count — used only for the approximate-unit label. */
  days: number;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        active && styles.btnActive,
        pressed && (active ? styles.btnActivePressed : styles.btnPressed),
      ]}
    >
      <Text
        style={[styles.btnPrefix, active && styles.btnPrefixActive]}
        maxFontSizeMultiplier={EXPIRY_CHIP_MAX_FONT_SCALE}
      >
        {prefix}
      </Text>
      <Text
        style={[styles.btnValue, active && styles.btnValueActive]}
        maxFontSizeMultiplier={EXPIRY_CHIP_MAX_FONT_SCALE}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {formatDaysApprox(days)}
      </Text>
    </Pressable>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  basis: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
  },
  buttons: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  btn: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surfaceContainer,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xxs,
  },
  btnPressed: {
    ...Press.filled,
  },
  btnActive: {
    backgroundColor: Colors.primary,
  },
  btnActivePressed: {
    ...Press.filled,
  },
  btnPrefix: {
    fontSize: FontSize.caption1,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
  },
  btnPrefixActive: {
    color: Colors.onPrimary,
    opacity: 0.8,
  },
  btnValue: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  btnValueActive: {
    color: Colors.onPrimary,
  },
});
