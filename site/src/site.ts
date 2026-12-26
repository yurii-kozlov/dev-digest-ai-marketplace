export const REPO = 'yurii-kozlov/dev-digest-ai-marketplace';
export const REPO_URL = `https://github.com/${REPO}`;

/** Address under the base path. `path` has no leading slash. */
export const url = (path = '') => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${path}`;

/** Page of a plugin or artifact. Ids are already URL-safe. */
export const pageUrl = (id: string) => url(`plugins/${id}/`);

export const sourceUrl = (path: string, kind: 'blob' | 'tree' = 'blob') =>
  `${REPO_URL}/${kind}/main/${path.split('/').map(encodeURIComponent).join('/')}`;
