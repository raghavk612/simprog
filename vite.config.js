import { defineConfig } from 'vite';
import { sportCopies } from './scripts/sportCopies.mjs';

// What football and soccer share is copied into each one's chunk, so a pick downloads one file (scripts/sportCopies.mjs).
export default defineConfig({ base: './', build: { outDir: 'dist' }, plugins: [sportCopies()] });
