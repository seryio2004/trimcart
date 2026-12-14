import { defineConfig } from 'vitest/config';

// Las pruebas usan proveedores inyectados y credenciales SINTÉTICAS.
export default defineConfig({ envDir: false });
