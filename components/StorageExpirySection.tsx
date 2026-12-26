/**
 * 재료 카드 안에서 이어지는 보관 방법과 소비기한. 고른 보관 방법에 따라 바로
 * 아래 기준(최소·평균·최대)이 바뀌고, 그 결과가 맨 아래 날짜다.
 */

import { ExpandableDatePicker } from "@/components/ExpandableDatePicker";
import { Field } from "@/components/Field";
import {
  QuickExpiryPicker,
  useStorageWindow,
} from "@/components/QuickExpiryPicker";
import { ChoiceChips } from "@/components/ChoiceChips";
import type { StorageType } from "@/constants/domain";
import type { ComponentProps } from "react";

export function StorageExpirySection({
  storage,
  storageOptions,
  onStorageChange,
  storageRequired = false,
  storageError = "",
  ingredientId,
  purchaseDate,
  expirationDate,
  onExpirationChange,
  expirationError = "",
  expirationPlaceholder,
  expirationNote,
}: {
  storage: StorageType | null;
  storageOptions: ComponentProps<typeof ChoiceChips<StorageType>>["options"];
  onStorageChange: (storage: StorageType) => void;
  storageRequired?: boolean;
  storageError?: string;
  /** 기준 정보를 찾을 마스터 id. 없으면 최소·평균·최대를 그리지 않는다. */
  ingredientId: number | undefined;
  purchaseDate: Date;
  expirationDate: Date | null;
  /** 달력이나 최소·평균·최대로 사용자가 직접 고른 날짜. */
  onExpirationChange: (date: Date) => void;
  expirationError?: string;
  /** 주면 날짜 대신 이 안내를 보인다(아직 계산 전). */
  expirationPlaceholder?: string;
  expirationNote?: string;
}) {
  const window = useStorageWindow(ingredientId, storage);
  return (
    <>
      <Field
        label="보관 방법"
        note={storageRequired ? "필수" : undefined}
        errorText={storageError}
      >
        <ChoiceChips
          options={storageOptions}
          value={storage}
          onChange={onStorageChange}
          error={storageError !== ""}
        />
      </Field>
      <ExpandableDatePicker
        label="소비기한"
        note={window && `${window.storageType} 보관 기준`}
        value={expirationDate}
        onChange={onExpirationChange}
        suffix="까지"
        placeholder={expirationPlaceholder}
        errorText={expirationError}
        helper={expirationNote}
        above={
          // 기준 정보가 없으면 스스로 아무것도 그리지 않는다.
          <QuickExpiryPicker
            ingredientId={ingredientId}
            storage={storage}
            purchaseDate={purchaseDate}
            expirationDate={expirationDate}
            onPick={onExpirationChange}
          />
        }
      />
    </>
  );
}
