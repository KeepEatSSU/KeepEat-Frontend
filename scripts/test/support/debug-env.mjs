// 디버그 확장 지점이 켜지는 환경(demo). 앱 모듈보다 먼저 import 한다.

import { __mock } from "expo-constants";

process.env.EXPO_PUBLIC_APP_ENV = "demo";
__mock.appEnvironment = "demo";
