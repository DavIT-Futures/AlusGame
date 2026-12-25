import { defineConfig } from 'vite';

export default defineConfig({
  // Ścieżki względne: ta sama paczka działa na GitHub Pages i później w aplikacji na Androida.
  base: './',
  // Sam Phaser waży ponad domyślny próg ostrzeżenia.
  build: { chunkSizeWarningLimit: 2000 },
});
