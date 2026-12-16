/**
 * 레시피 재료 amount의 인분 스케일링 유틸.
 *
 * 백엔드는 amount를 자유 문자열("150g", "1/2개", "1~2개", "적당량", "약간")로
 * 내려주고 정형 수치/단위 분리가 없다. 그래서 클라이언트가 문자열 안의 수량
 * 토큰(정수·소수·분수·대분수)만 찾아 인분을 곱하고 나머지 글자(단위, 범위
 * 구분자, "약" 같은 수식어)는 그대로 둔다.
 *
 * - 수량 토큰이 없는 표기("적당량", "약간", "한 줌")는 원문을 그대로 노출 —
 *   의미 없는 "2적당량" 같은 결과를 만들지 않기 위함.
 * - 범위("1~2개", "2-3쪽", "100g~150g")는 양끝이 각각 토큰이라 모두 곱해진다.
 * - 분수("1/2컵", "1 1/2컵")는 값으로 환산해 곱한 뒤 기약분수로 되돌린다.
 * - 괄호 안("1큰술(15ml)", "1개(200g짜리)")은 환산값인지 설명인지 구분할 수
 *   없어 원문 유지. 괄호 밖은 앞뒤 어디든 스케일한다("(선택) 2큰술").
 * - 크기 표기("5x5cm 1장")는 어느 숫자가 수량인지 알 수 없어 원문 유지.
 *
 * recipe-detail / cooking-ready 양쪽이 같은 헬퍼를 통해 동일한 스케일링
 * 동작을 갖도록 한다.
 */

// 대분수("1 1/2") | 분수("1/2") | 천단위 콤마 수("1,000") | 정수·소수("150", "0.5")
// | 0을 생략한 소수(".5") — 마지막 항이 없으면 ".5컵"×2가 ".10컵"이 된다.
const QUANTITY_REGEX =
  /\d+\s+\d+\/\d+|\d+\/\d+|\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+/g;
const FRACTION_REGEX = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/;
// 괄호 구간(전각 포함, 닫는 괄호가 없으면 끝까지). split의 캡처 그룹으로 쓴다.
const PAREN_SEGMENT_REGEX = /([(（][^)）]*[)）]?)/;
// "5x5cm", "3 × 4cm" 같은 크기 표기.
const DIMENSION_REGEX = /\d\s*[xX×*]\s*\d/;

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

// 부동소수 오차("0.1"×3 = 0.30000000000000004)와 "1.0" 같은 꼬리 0을 정리.
// 기본 소수 2자리, 원문이 더 정밀하면("0.125") 그 자릿수까지 유지.
function formatDecimal(value: number, sourceDecimals: number): string {
  const decimals = Math.min(6, Math.max(2, sourceDecimals));
  return String(parseFloat(value.toFixed(decimals)));
}

function scaleQuantity(token: string, portions: number): string {
  const fraction = token.match(FRACTION_REGEX);
  if (fraction) {
    const whole = fraction[1] ? parseInt(fraction[1], 10) : 0;
    const numerator = parseInt(fraction[2], 10);
    const denominator = parseInt(fraction[3], 10);
    if (denominator === 0) return token;

    if (!Number.isInteger(portions)) {
      return formatDecimal((whole + numerator / denominator) * portions, 0);
    }
    const scaledNumerator = (whole * denominator + numerator) * portions;
    const divisor = gcd(scaledNumerator, denominator);
    const n = scaledNumerator / divisor;
    const d = denominator / divisor;
    const scaledWhole = Math.floor(n / d);
    const rest = n % d;
    if (rest === 0) return String(scaledWhole);
    return scaledWhole === 0 ? `${rest}/${d}` : `${scaledWhole} ${rest}/${d}`;
  }

  const hasComma = token.includes(",");
  const value = parseFloat(token.replace(/,/g, ""));
  if (Number.isNaN(value)) return token;
  const sourceDecimals = (token.split(".")[1] ?? "").length;
  const scaled = formatDecimal(value * portions, sourceDecimals);
  if (!hasComma) return scaled;
  const [intPart, decimalPart] = scaled.split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decimalPart ? `${grouped}.${decimalPart}` : grouped;
}

export function formatAmount(
  amountStr: string | null | undefined,
  portions: number,
): string {
  // DTO 타입은 string이지만 렌더 직전 헬퍼라 null/비문자열에도 죽지 않게 방어.
  if (typeof amountStr !== "string") {
    return amountStr == null ? "" : String(amountStr);
  }
  if (portions === 1 || !Number.isFinite(portions) || portions <= 0) {
    return amountStr;
  }

  // 캡처 그룹으로 split하면 홀수 인덱스가 괄호 구간 — 그대로 두고 괄호 밖만
  // 스케일한다. 수량 토큰이 하나도 없으면 replace가 원문을 돌려준다("적당량").
  return amountStr
    .split(PAREN_SEGMENT_REGEX)
    .map((segment, index) =>
      index % 2 === 1 || DIMENSION_REGEX.test(segment)
        ? segment
        : segment.replace(QUANTITY_REGEX, (token) =>
            scaleQuantity(token, portions),
          ),
    )
    .join("");
}
