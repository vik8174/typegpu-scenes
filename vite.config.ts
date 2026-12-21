import typegpu from 'unplugin-typegpu/vite';
import { defineConfig } from 'vite';

/**
 * GitHub Pages serves this project under `/typegpu-scenes/`, not at the root of
 * the domain, so a build has to ask for its assets there. The dev server keeps
 * the root: a path prefix in development only makes the address longer.
 */
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/typegpu-scenes/' : '/',
  plugins: [typegpu()],
}));
