/**
 * The JavaScript half of the plugin is not here but in the app, in `src/platform/store.ts`, which
 * registers `SuriStore` itself: that file is the only place in Suri that knows about the purchase,
 * and keeping it there means there is one place to read. This file exists because an npm package
 * needs a `main`; `npx cap sync ios` only reads `package.json` and the podspec.
 */
module.exports = {
  jsName: 'SuriStore',
  productId: 'com.studiogoud.suri.full',
};
