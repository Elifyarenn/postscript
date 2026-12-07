// Expo's flat config; generated build output is not linted
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([expoConfig, { ignores: ["dist/*", ".expo/*", ".expo-export-check/*"] }]);
