// ExpandableDatePicker
// 날짜 입력. 날짜 버튼을 누르면 바로 아래로 달력이 펼쳐진다. 카드 안에서는 카드 폭의
// 버튼이고, 화면 배경 위(`onPage`)에서는 왼쪽 이름과 오른쪽 버튼의 한 줄이다.

import { useState, useEffect, useMemo, type ReactNode } from "react";
import { Field, FieldError, fieldBox } from "@/components/Field";
import { Text } from "@/components/Text";
import {
  View,
  Pressable,
  Platform,
  StyleSheet,
  LayoutAnimation,
  UIManager,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { Calendar, LocaleConfig } from "react-native-calendars";
import type { DateData } from "react-native-calendars";
import { Pill } from "@/components/Pill";
import {
  Colors,
  FontSize,
  FontWeight,
  Press,
  Radius,
  Spacing,
} from "@/constants/theme";
import { toISODate, fromISODate } from "@/utils/dateUtils";

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// ─── Korean locale for react-native-calendars ────────────────────────────────

LocaleConfig.locales["ko"] = {
  monthNames: [
    "1월",
    "2월",
    "3월",
    "4월",
    "5월",
    "6월",
    "7월",
    "8월",
    "9월",
    "10월",
    "11월",
    "12월",
  ],
  monthNamesShort: [
    "1월",
    "2월",
    "3월",
    "4월",
    "5월",
    "6월",
    "7월",
    "8월",
    "9월",
    "10월",
    "11월",
    "12월",
  ],
  dayNames: [
    "일요일",
    "월요일",
    "화요일",
    "수요일",
    "목요일",
    "금요일",
    "토요일",
  ],
  dayNamesShort: ["일", "월", "화", "수", "목", "금", "토"],
  today: "오늘",
};
LocaleConfig.defaultLocale = "ko";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(date: Date): string {
  const y = String(date.getFullYear()).slice(2);
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}.${m}.${d}`;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

const QUICK_ACTIONS: { key: string; label: string; delta: number | "today" }[] =
  [
    { key: "minus1", label: "-1일", delta: -1 },
    { key: "today", label: "오늘", delta: "today" },
    { key: "plus1", label: "+1일", delta: 1 },
    { key: "plus7", label: "+7일", delta: 7 },
  ];

// ─── Calendar theme (mapped to design tokens) ────────────────────────────────

const calendarTheme = {
  backgroundColor: Colors.surfaceContainerLowest,
  calendarBackground: Colors.surfaceContainerLowest,
  textSectionTitleColor: Colors.onSurfaceVariant,
  selectedDayBackgroundColor: Colors.primary,
  selectedDayTextColor: Colors.onPrimary,
  todayTextColor: Colors.primary,
  dayTextColor: Colors.onSurface,
  textDisabledColor: Colors.outlineVariant,
  arrowColor: Colors.primary,
  monthTextColor: Colors.onSurface,
  textDayFontWeight: FontWeight.regular,
  textMonthFontWeight: FontWeight.semiBold,
  textDayHeaderFontWeight: FontWeight.semiBold,
  textDayFontSize: FontSize.subheadline,
  textMonthFontSize: FontSize.headline,
  textDayHeaderFontSize: FontSize.caption1,
};

// ─── Props ────────────────────────────────────────────────────────────────────

interface ExpandableDatePickerProps {
  /** null 이면 아직 날짜가 없다. */
  value: Date | null;
  onChange: (date: Date) => void;
  /** 입력 이름. */
  label: string;
  /** 이름 뒤의 옅은 보충 글자. */
  note?: string;
  /** 주면 날짜 대신 이 글자를 보이고, 달력에도 고른 날을 표시하지 않는다. */
  placeholder?: string;
  /** 카드가 아니라 화면 배경 위에 바로 둘 때. */
  onPage?: boolean;
  minimumDate?: Date;
  maximumDate?: Date;
  disabled?: boolean;
  disabledText?: string;
  suffix?: string;
  errorText?: string;
  /** 이름과 날짜 버튼 사이(빠른 선택). */
  above?: ReactNode;
  /** 날짜 버튼 아래의 옅은 설명. */
  helper?: string;
}

// ─── Custom day renderer (Task 2: today vs selected hierarchy) ────────────────

type DayState = "selected" | "disabled" | "inactive" | "today" | "";

interface DayComponentProps {
  date?: DateData;
  state?: DayState;
  marking?: { selected?: boolean };
  onPress?: (date?: DateData) => void;
}

function DayCell({ date, state, marking, onPress }: DayComponentProps) {
  if (!date) return <View style={dayStyles.cell} />;

  const isSelected = !!marking?.selected;
  const isToday = state === "today";
  const isDisabled = state === "disabled";

  const label = `${date.year}년 ${date.month}월 ${date.day}일`;
  const accessibilityLabel = isSelected
    ? `${label}, 선택됨`
    : isToday
      ? `${label}, 오늘`
      : isDisabled
        ? `${label}, 선택 불가`
        : label;

  return (
    <Pressable
      onPress={() => !isDisabled && onPress?.(date)}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: isSelected, disabled: isDisabled }}
      style={({ pressed }) => [
        dayStyles.cell,
        pressed && !isDisabled && !isSelected && Press.plain,
      ]}
    >
      <View
        style={[
          dayStyles.pill,
          isToday && !isSelected && dayStyles.pillToday,
          isSelected && dayStyles.pillSelected,
        ]}
      >
        <Text
          style={[
            dayStyles.text,
            isDisabled && dayStyles.textDisabled,
            isToday && !isSelected && dayStyles.textToday,
            isSelected && dayStyles.textSelected,
          ]}
        >
          {date.day}
        </Text>
      </View>
    </Pressable>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export function ExpandableDatePicker({
  value,
  onChange,
  label,
  note,
  placeholder,
  onPage = false,
  minimumDate,
  maximumDate,
  disabled = false,
  disabledText,
  suffix,
  errorText = "",
  above,
  helper,
}: ExpandableDatePickerProps) {
  const [expanded, setExpanded] = useState(false);
  // 아직 정해지지 않은 날짜는 오늘을 기준으로 달력을 연다.
  const shown = placeholder === undefined ? value : null;
  const anchor = shown ?? startOfToday();
  const selectedIso = toISODate(anchor);
  // Separate state so arrow navigation (onMonthChange) does NOT touch `value`.
  const [currentMonth, setCurrentMonth] = useState(selectedIso);

  useEffect(() => {
    setCurrentMonth(selectedIso);
  }, [selectedIso]);

  const toggle = () => {
    if (disabled) return;
    LayoutAnimation.configureNext(
      LayoutAnimation.create(
        220,
        LayoutAnimation.Types.easeInEaseOut,
        LayoutAnimation.Properties.opacity,
      ),
    );
    setExpanded((v) => !v);
  };

  const handleDayPress = (day: DateData) => {
    onChange(fromISODate(day.dateString));
    setCurrentMonth(day.dateString);
  };

  const handleQuickAction = (delta: number | "today") => {
    const next = delta === "today" ? startOfToday() : addDays(anchor, delta);
    onChange(next);
    setCurrentMonth(toISODate(next));
  };

  const handleMonthChange = (month: DateData) => {
    setCurrentMonth(month.dateString);
  };

  const hasDate = shown !== null;
  const dateText = shown
    ? `${formatDate(shown)}${suffix ? ` ${suffix}` : ""}`
    : (placeholder ?? "날짜 선택");
  const markedDates = useMemo(
    () =>
      hasDate
        ? {
            [selectedIso]: {
              selected: true,
              selectedColor: Colors.primary,
              selectedTextColor: Colors.onPrimary,
            },
          }
        : {},
    [hasDate, selectedIso],
  );

  const calendarKey = currentMonth.slice(0, 7);

  const button = (
    <Pressable
      onPress={toggle}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${dateText} 선택`}
      accessibilityState={{ disabled, expanded }}
      style={({ pressed }) => [
        styles.dateButton,
        onPage && styles.dateButtonOnPage,
        disabled && styles.dateButtonDisabled,
        pressed && Press.filled,
      ]}
    >
      <Ionicons name="calendar-outline" size={18} color={Colors.primary} />
      <Text
        style={[
          styles.dateText,
          !hasDate && styles.datePlaceholder,
          expanded && styles.dateTextExpanded,
        ]}
      >
        {disabled ? (disabledText ?? dateText) : dateText}
      </Text>
    </Pressable>
  );

  const calendar = (
    <>
      {expanded && !disabled && (
        <Animated.View
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(120)}
          layout={LinearTransition.duration(200)}
          style={styles.expandWrap}
        >
          {/* Task 3: quick-action pills */}
          <View style={styles.quickActionsRow}>
            {QUICK_ACTIONS.map((action) => (
              <Pill
                key={action.key}
                label={action.label}
                onPress={() => handleQuickAction(action.delta)}
                style={styles.quickPill}
                accessibilityLabel={
                  action.delta === "today"
                    ? "오늘 날짜로 이동"
                    : `${action.label} 이동`
                }
              />
            ))}
          </View>

          <View style={styles.calendarWrap}>
            <Calendar
              key={calendarKey}
              current={currentMonth}
              onDayPress={handleDayPress}
              onMonthChange={handleMonthChange}
              markedDates={markedDates}
              minDate={minimumDate ? toISODate(minimumDate) : undefined}
              maxDate={maximumDate ? toISODate(maximumDate) : undefined}
              theme={calendarTheme}
              enableSwipeMonths
              firstDay={0}
              dayComponent={DayCell}
            />
          </View>
        </Animated.View>
      )}
    </>
  );

  if (onPage) {
    return (
      <View style={styles.page}>
        <View style={styles.pageRow}>
          <View style={styles.pageLabelWrap}>
            <Text style={styles.pageLabel}>{label}</Text>
            {note !== undefined && <Text style={styles.helper}>{note}</Text>}
          </View>
          {button}
        </View>
        <FieldError text={errorText} />
        {calendar}
      </View>
    );
  }

  return (
    <Field label={label} note={note} errorText={errorText}>
      {above}
      {button}
      {helper !== undefined && <Text style={styles.helper}>{helper}</Text>}
      {calendar}
    </Field>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const CELL_SIZE = 36;

const styles = StyleSheet.create({
  page: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.base,
  },
  pageRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.md,
  },
  // 좁으면 보충 글자가 통째로 다음 줄로 내려간다.
  pageLabelWrap: {
    flexShrink: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: Spacing.sm,
  },
  pageLabel: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
  helper: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
  },
  dateButton: {
    ...fieldBox,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.base,
  },
  dateButtonOnPage: {
    backgroundColor: Colors.surfaceContainerLowest,
  },
  dateButtonDisabled: {
    opacity: 0.6,
  },
  dateText: {
    flexShrink: 1,
    fontSize: FontSize.body,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
  datePlaceholder: {
    fontSize: FontSize.subheadline,
    color: Colors.outline,
  },
  dateTextExpanded: {
    color: Colors.primary,
  },
  expandWrap: {
    gap: Spacing.sm,
  },
  quickActionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: Spacing.xs,
  },
  quickPill: {
    flex: 1,
  },
  calendarWrap: {
    borderRadius: Radius.lg,
    overflow: "hidden",
    backgroundColor: Colors.surfaceContainerLowest,
  },
});

// ─── Day cell styles (Task 2) ─────────────────────────────────────────────────

const dayStyles = StyleSheet.create({
  cell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  // borderRadius: 999 + overflow: 'hidden' forces perfect circle on Android.
  // Android's sub-pixel measurement can make half-size radius render as a rounded
  // square; 999 guarantees a circle regardless of measured size, and explicit
  // overflow clip ensures consistent rounding across devices/OS versions.
  pill: {
    width: CELL_SIZE - 4,
    height: CELL_SIZE - 4,
    borderRadius: Radius.full,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  // Unselected-today: soft primary-container halo, dark green text
  pillToday: {
    backgroundColor: Colors.secondaryContainer,
  },
  // Selected takes priority over today (Task 2 rule)
  pillSelected: {
    backgroundColor: Colors.primary,
  },
  text: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
  textToday: {
    color: Colors.primary,
    fontWeight: FontWeight.semiBold,
  },
  textSelected: {
    color: Colors.onPrimary,
    fontWeight: FontWeight.semiBold,
  },
  textDisabled: {
    color: Colors.outlineVariant,
  },
});
