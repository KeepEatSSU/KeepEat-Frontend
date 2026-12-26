/**
 * 레시피 목록 카드 — explore(공용 검색)와 recipe(내 레시피) 탭이 공유.
 *
 * 카드 모양 자체(제목 / 메타 행 / 조리법 pill + 좋아요·싫어요)는 두 탭에서
 * 동일하므로 한 컴포넌트로 묶었다. 두 탭 모두 `RecipeListItem` /
 * `MyRecipeListEntryDto` 같이 미묘하게 다른 shape의 행을 다루기 때문에
 * 카드 입력은 그 둘에 공통으로 들어맞는 작은 인터페이스(`RecipeCardItem`)
 * 만 받는다.
 *
 * 좋아요/싫어요 토글 헬퍼(`applyReaction`)도 같이 export한다 — 두 탭의
 * 낙관적 업데이트가 동일 로직이라 분리할 이유가 없다.
 */

import { Text } from "@/components/Text";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Press,
  Radius,
  Separator,
  Spacing,
} from "@/constants/theme";
import type { ReactionType } from "@/constants/domain";
import { mapDifficulty } from "@/services/recipes";

/** 카드가 필요로 하는 최소 필드. RecipeListItem / MyRecipeListEntryDto
 *  둘 다 이 모양에 호환된다. */
export interface RecipeCardItem {
  recipeId: number;
  recipeName: string;
  difficulty: string;
  cookingMethod?: string;
  cookingTime: string;
  calories: number;
  likeCount: number;
  dislikeCount: number;
  myReaction: ReactionType | null;
}

interface Props {
  item: RecipeCardItem;
  onPress: () => void;
  onReact: (recipeId: number, type: ReactionType) => void;
  onLongPress?: () => void;
  /** 선택 모드에서의 선택 여부(스크린 리더 상태용). 선택 모드가 아니면 생략. */
  selected?: boolean;
  /** 목록의 처음·마지막 행. 여러 행이 흰 카드 하나로 보이게 모서리를 정한다. */
  first: boolean;
  last: boolean;
}

export function RecipeListCard({
  item,
  onPress,
  onReact,
  onLongPress,
  selected,
  first,
  last,
}: Props) {
  const liked = item.myReaction === "LIKE";
  const disliked = item.myReaction === "DISLIKE";

  return (
    // 카드 루트에는 accessibilityLabel을 달지 않는다 — 라벨이 없으면 안쪽 텍스트
    // (제목·메타·아래 반응 버튼 라벨)가 그대로 읽히고, e2e의 텍스트 셀렉터도
    // 가려지지 않는다.
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={onLongPress ? 320 : undefined}
      testID="recipe-list.card"
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={({ pressed }) => [
        styles.row,
        first && styles.first,
        last && styles.last,
        pressed && styles.rowPressed,
      ]}
    >
      {!first && <View style={styles.separator} />}
      <Text
        style={[
          styles.cardTitle,
          selected !== undefined && styles.titleSelecting,
        ]}
        numberOfLines={2}
      >
        {item.recipeName}
      </Text>

      <View style={styles.bottomRow}>
        <Text style={styles.metaText}>
          {[
            mapDifficulty(item.difficulty),
            item.cookingTime,
            `${item.calories}kcal`,
            item.cookingMethod,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>

        <View style={styles.reactionRow}>
          <Pressable
            onPress={() => onReact(item.recipeId, "LIKE")}
            hitSlop={8}
            testID="recipe-list.like-button"
            accessibilityRole="button"
            accessibilityLabel={`좋아요 ${item.likeCount}개`}
            accessibilityState={{ selected: liked }}
            style={({ pressed }) => [
              styles.reactionBtn,
              pressed && Press.plain,
            ]}
          >
            <Ionicons
              name={liked ? "heart" : "heart-outline"}
              size={18}
              color={liked ? Colors.primary : Colors.outline}
            />
            <Text
              style={[
                styles.reactionCount,
                liked && styles.reactionCountActive,
              ]}
            >
              {item.likeCount}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onReact(item.recipeId, "DISLIKE")}
            hitSlop={8}
            testID="recipe-list.dislike-button"
            accessibilityRole="button"
            accessibilityLabel={`싫어요 ${item.dislikeCount}개`}
            accessibilityState={{ selected: disliked }}
            style={({ pressed }) => [
              styles.reactionBtn,
              pressed && Press.plain,
            ]}
          >
            <Ionicons
              name={disliked ? "thumbs-down" : "thumbs-down-outline"}
              size={18}
              color={disliked ? Colors.error : Colors.outline}
            />
            <Text
              style={[
                styles.reactionCount,
                disliked && styles.reactionCountDislike,
              ]}
            >
              {item.dislikeCount}
            </Text>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

/**
 * 좋아요/싫어요 토글 로직 — 두 탭의 낙관적 업데이트에서 공통으로 사용.
 *
 *   current === type → clear  (count-1)
 *   current === null → add    (count+1)
 *   current ≠ type   → swap   (other−1, this+1)
 *
 * 제네릭이라 `RecipeListItem` / `MyRecipeListEntryDto` / 기타 `myReaction +
 * likeCount + dislikeCount`를 가진 어떤 shape에도 그대로 적용 가능.
 */
export function applyReaction<
  T extends {
    myReaction: ReactionType | null;
    likeCount: number;
    dislikeCount: number;
  },
>(item: T, type: ReactionType): T {
  const cur = item.myReaction;
  let { likeCount, dislikeCount } = item;
  let next: ReactionType | null;

  if (cur === type) {
    next = null;
    if (type === "LIKE") likeCount -= 1;
    else dislikeCount -= 1;
  } else if (cur === null) {
    next = type;
    if (type === "LIKE") likeCount += 1;
    else dislikeCount += 1;
  } else {
    next = type;
    if (type === "LIKE") {
      likeCount += 1;
      dislikeCount = Math.max(0, dislikeCount - 1);
    } else {
      dislikeCount += 1;
      likeCount = Math.max(0, likeCount - 1);
    }
  }

  return { ...item, myReaction: next, likeCount, dislikeCount };
}

const styles = StyleSheet.create({
  row: {
    backgroundColor: Colors.surfaceContainerLowest,
    borderCurve: "continuous",
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  first: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
  },
  last: {
    borderBottomLeftRadius: Radius.xl,
    borderBottomRightRadius: Radius.xl,
  },
  // 행 배경이 화면 배경 위에 바로 놓이므로 반투명 대신 불투명한 회색을 쓴다.
  rowPressed: {
    backgroundColor: Colors.buttonDisabled,
  },
  separator: {
    ...Separator,
    position: "absolute",
    top: 0,
    left: Spacing.lg,
    right: Spacing.lg,
  },
  // 선택 모드의 체크 원과 겹치지 않게 비운다.
  titleSelecting: {
    marginRight: Control.checkbox + Spacing.sm,
  },
  cardTitle: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  bottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.md,
  },
  metaText: {
    flex: 1,
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
  },
  reactionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.base,
  },
  reactionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    minHeight: Control.iconCircle,
  },
  reactionCount: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    minWidth: 14,
  },
  reactionCountActive: {
    color: Colors.primary,
    fontWeight: FontWeight.semiBold,
  },
  reactionCountDislike: {
    color: Colors.error,
    fontWeight: FontWeight.semiBold,
  },
});
