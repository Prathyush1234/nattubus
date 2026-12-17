export const CURRENT_WEB_VERSION = '2.1.0';
export const ADMIN_EMAIL = 'prathyushkmohan@gmail.com';
export const DEFAULT_GITHUB_REPO =
  (import.meta.env.VITE_GITHUB_REPO as string | undefined)?.trim() ?? '';
export const DEFAULT_WHATSAPP_NUMBER =
  (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined)?.replace(/\D/g, '') ?? '';

