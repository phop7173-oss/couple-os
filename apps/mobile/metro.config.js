/* eslint-disable @typescript-eslint/no-require-imports */
// Metro configuration for the Expo app inside the pnpm monorepo.
// The workspace root is added to watchFolders and nodeModulesPaths so
// Metro can resolve monorepo packages and the @couple-os/* workspace deps.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];

config.resolver.disableHierarchicalLookup = true;

module.exports = config;