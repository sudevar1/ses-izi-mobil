// metro.config.js: hisset.bin (Hisset ekranının ses analizi) bir "asset" olarak paketlensin
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('bin');

module.exports = config;
