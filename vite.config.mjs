import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './', // חשוב: כדי שהקבצים ייטענו נכון מתוך האפליקציה המותקנת
  server: { port: 5173, strictPort: true },
});
