// expo-crypto stub — node:crypto 로 실제 난수·해시를 만든다. 실제 패키지는
// requireNativeModule 이라 import 시점에 네이티브 모듈을 요구하므로(15.0.9),
// services/appleAuth.ts 는 이 모듈을 동적 import 한다. 로더의 resolve 훅은
// import() 에도 적용돼 여기로 온다.

import { createHash, randomBytes, randomUUID as nodeRandomUUID } from "node:crypto";

export const __mock = {
  randomCalls: [],
  digestCalls: [],
  reset() {
    this.randomCalls = [];
    this.digestCalls = [];
  },
};

// 실제 enum 값(src/Crypto.types.ts).
export const CryptoDigestAlgorithm = {
  SHA1: "SHA-1",
  SHA256: "SHA-256",
  SHA384: "SHA-384",
  SHA512: "SHA-512",
};
export const CryptoEncoding = { HEX: "hex", BASE64: "base64" };

export async function getRandomBytesAsync(byteCount) {
  __mock.randomCalls.push(byteCount);
  return new Uint8Array(randomBytes(byteCount));
}

export async function digestStringAsync(
  algorithm,
  data,
  options = { encoding: CryptoEncoding.HEX },
) {
  __mock.digestCalls.push({ algorithm, data, encoding: options.encoding });
  const nodeAlgorithm = algorithm.replace("-", "").toLowerCase(); // "SHA-256" → "sha256"
  return createHash(nodeAlgorithm)
    .update(data, "utf8")
    .digest(options.encoding === CryptoEncoding.BASE64 ? "base64" : "hex");
}

export function randomUUID() {
  return nodeRandomUUID();
}
