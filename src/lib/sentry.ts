import * as Sentry from "@sentry/react-native";
import { getRuntimeUrl } from "@/lib/config";

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
const tracePropagationTargets: (string | RegExp)[] = ["localhost"];
try {
  const gateway = getRuntimeUrl().replace(/[.*+?^$()|[\]{}\\]/g, "\\$&");
  tracePropagationTargets.push(new RegExp("^" + gateway + "(?:[/?#]|$)"));
} catch {
  // The root layout displays configuration errors. Keep tracing local until then.
}

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  environment: process.env.NODE_ENV,
  sendDefaultPii: false,
  tracesSampleRate: 1,
  tracePropagationTargets,
});

export { Sentry };
