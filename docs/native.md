# React Native: що вже з'ясовано

Зібрано 19.12.2026 з docs.swmansion.com/typegpu-kit. Перевірити при першому запуску.

Робити після того, як веб-демо опубліковане.

Що потрібно перевірити першим, бо воно вирішує, чи вечір взагалі можливий:
чи піднімається `react-native-webgpu` на тому, що є під рукою (Expo 58, dev
build, реальний пристрій). Документація мовчить про Expo Go і про симулятор,
тож це перевіряється емпірично, а не читанням.

Далі за документацією:

- імпорт `'react-native-webgpu'` першим рядком у `index.ts`
- `babel.config.js` з `unplugin-typegpu/babel` і `react-native-worklets/plugin`
  з `bundleMode: true`
- `metro.config.js` через `getBundleModeMetroConfig(getDefaultConfig(__dirname))`
- два патчі Metro з `node_modules/@typegpu/kit/patches/`
- обгортка-worklet навколо `createScene` в окремому файлі, наприклад `src/hosts.ts`.
  Саме обгортка має `'worklet'`, не `createScene`
- компонент: `const { canvas, scene, error } = useScene(fieldScene)`, далі
  `<Canvas {...canvas} style={{ flex: 1 }} />`

Обмеження платформи, про які варто знати заздалегідь: Hermes не має
`Array.prototype.toSorted`, кожен draw коштує часу JS, тож менше й більших
draw-викликів, і роботу GPU треба ставити на паузу, коли застосунок у фоні.

---
