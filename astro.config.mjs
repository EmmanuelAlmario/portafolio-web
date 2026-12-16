// Sitio estático: Vercel lo despliega sin adaptador.
import { defineConfig } from 'astro/config';

// Dirección pública, para las etiquetas de «compartir». En Vercel llega sola en
// VERCEL_PROJECT_PRODUCTION_URL (sin https://). Con un dominio propio: SITE=https://midominio.com
const site = process.env.SITE ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:4700');

export default defineConfig({ site });
