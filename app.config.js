const appJson = require("./app.json");

function envOrFallback(name, fallback) {
  return process.env[name] || fallback || "";
}

function configure({ config }) {
  const baseConfig = {
    ...appJson.expo,
    ...config,
    scheme: config.scheme ?? appJson.expo.scheme,
  };
  const baseExtra = {
    ...appJson.expo.extra,
    ...config.extra,
  };
  if (process.env.GROCERY_E2E === "1") {
    if (process.env.CI !== "1") throw new Error("GROCERY_E2E is restricted to CI.");
    return {
      ...baseConfig,
      name: "Grocery Reliability Fixture",
      scheme: "grocery-e2e",
      android: { ...baseConfig.android, package: "dev.agents.grocery.e2e" },
      plugins: baseConfig.plugins.map((plugin) =>
        plugin === "expo-build-properties"
          ? [plugin, { android: { usesCleartextTraffic: true } }]
          : plugin,
      ),
      extra: {
        ...baseExtra,
        copilotKitRuntimeUrl: "http://localhost:8855",
        shoppingMcpUrl: "http://localhost:8855/mcp",
      },
    };
  }
  const authClientId = envOrFallback("EXPO_PUBLIC_AUTH_CLIENT_ID", baseExtra.authClientId);

  return {
    ...baseConfig,
    extra: {
      ...baseExtra,
      authClientId,
      copilotKitRuntimeUrl: envOrFallback(
        "EXPO_PUBLIC_COPILOTKIT_RUNTIME_URL",
        baseExtra.copilotKitRuntimeUrl,
      ),
      marketingBaseUrl: envOrFallback(
        "EXPO_PUBLIC_GROCERY_MARKETING_URL",
        baseExtra.marketingBaseUrl,
      ),
    },
  };
}

module.exports = configure;
