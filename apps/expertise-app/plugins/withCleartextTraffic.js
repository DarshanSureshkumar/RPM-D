const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Enables android:usesCleartextTraffic="true" on <application> in AndroidManifest.xml
 * so standalone Android preview APKs can reach the local LAN HTTP backend (e.g. http://192.168.x.x:8080).
 */
module.exports = function withCleartextTraffic(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app && app.$) {
      app.$['android:usesCleartextTraffic'] = 'true';
    }
    return cfg;
  });
};
