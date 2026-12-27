function envOrFallback(name, fallback) {
  return process.env[name] || fallback || "";
}

// Expo reads app.json and passes it in as `config`.
function configure({ config }) {
  if (process.env.GROCERY_E2E === "1") {
    if (process.env.CI !== "1") throw new Error("GROCERY_E2E is restricted to CI.");
    return {
      ...config,
      name: "Grocery Reliability Fixture",
      scheme: "grocery-e2e",
      android: { ...config.android, package: "dev.agents.grocery.e2e" },
      plugins: config.plugins.map((plugin) =>
        plugin === "expo-build-properties"
          ? [plugin, { android: { usesCleartextTraffic: true } }]
          : plugin,
      ),
      extra: {
        ...config.extra,
        copilotKitRuntimeUrl: "http://localhost:8855",
        shoppingMcpUrl: "http://localhost:8855/mcp",
      },
    };
  }
  const authClientId = envOrFallback("EXPO_PUBLIC_AUTH_CLIENT_ID", config.extra.authClientId);

  return {
    ...config,
    extra: {
      ...config.extra,
      authClientId,
      copilotKitRuntimeUrl: envOrFallback(
        "EXPO_PUBLIC_COPILOTKIT_RUNTIME_URL",
        config.extra.copilotKitRuntimeUrl,
      ),
      marketingBaseUrl: envOrFallback(
        "EXPO_PUBLIC_GROCERY_MARKETING_URL",
        config.extra.marketingBaseUrl,
      ),
    },
  };
}

module.exports = configure;
