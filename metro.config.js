const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
const previous = config.resolver.resolveRequest;

// @noble/hashes 1.x (dipakai viem) mengarahkan ./crypto ke ./crypto.js lewat field "browser",
// yang tidak terdaftar di "exports". Resolusi berbasis file hanya untuk subpath ini.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const next = previous ?? context.resolveRequest;
  const nobleCrypto = /^@noble\/hashes\/crypto(\.js)?$/.test(moduleName);
  return next(nobleCrypto ? { ...context, unstable_enablePackageExports: false } : context, moduleName, platform);
};

module.exports = config;
