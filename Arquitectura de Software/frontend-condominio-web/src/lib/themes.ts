export const themes = [
  { id: 'teal-light', label: 'Verde claro' },
  { id: 'blue-light', label: 'Azul claro' },
  { id: 'indigo-light', label: 'Índigo claro' },
  { id: 'purple-light', label: 'Violeta claro' },
  { id: 'teal-dark', label: 'Verde oscuro' },
  { id: 'blue-dark', label: 'Azul oscuro' },
  { id: 'indigo-dark', label: 'Índigo oscuro' },
  { id: 'purple-dark', label: 'Violeta oscuro' },
] as const;

export type Theme = (typeof themes)[number]['id'];
export const themeCookie = 'isoj_theme';
export const themeStorageKey = 'isoj_theme';

export function resolveTheme(value: string | null | undefined): Theme {
  return themes.find((theme) => theme.id === value)?.id ?? themes[0].id;
}

export function getSavedTheme(): Theme {
  if (typeof window === 'undefined') return themes[0].id;
  try {
    const stored = window.localStorage.getItem(themeStorageKey);
    if (stored) return resolveTheme(stored);
  } catch {
    // Ignore storage access errors
  }
  const cookieMatch = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${themeCookie}=`))
    ?.split('=')[1];
  return resolveTheme(cookieMatch);
}

export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(themeStorageKey, theme);
  } catch {
    // Ignore storage access errors
  }
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${themeCookie}=${theme}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}
