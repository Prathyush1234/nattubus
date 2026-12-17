import { GithubUpdateInfo } from '../types/bus';
import { compareSemver } from './kodular';

const GITHUB_CACHE_KEY = 'nattubus_github_release_cache_v1';
const CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedGithubPayload {
  repo: string;
  fetchedAt: number;
  data: GithubUpdateInfo | null;
}

export function normalizeGithubRepo(input: string | null | undefined): string {
  if (!input) return '';
  const cleaned = input
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/^github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  const repo = `${parts[0]}/${parts[1]}`;
  return /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(repo) ? repo : '';
}

function extractSemver(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^v/i, '');
  const match = trimmed.match(/(\d+\.\d+\.\d+)/);
  if (match) return match[1];
  const shortMatch = trimmed.match(/^(\d+\.\d+)$/);
  if (shortMatch) return `${shortMatch[1]}.0`;
  return null;
}

function readCachedGithub(repo: string): GithubUpdateInfo | null | undefined {
  try {
    const raw = localStorage.getItem(GITHUB_CACHE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as CachedGithubPayload;
    if (parsed.repo !== repo) return undefined;
    if (Date.now() - parsed.fetchedAt > CACHE_TTL_MS) return undefined;
    return parsed.data;
  } catch {
    return undefined;
  }
}

function writeCachedGithub(repo: string, data: GithubUpdateInfo | null): void {
  try {
    const payload: CachedGithubPayload = {
      repo,
      fetchedAt: Date.now(),
      data,
    };
    localStorage.setItem(GITHUB_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota issues
  }
}

export async function fetchLatestGithubUpdate(
  repoInput: string,
  force = false
): Promise<GithubUpdateInfo | null> {
  const repo = normalizeGithubRepo(repoInput);
  if (!repo) return null;

  if (!force) {
    const cached = readCachedGithub(repo);
    if (cached !== undefined) return cached;
  }

  let releaseCandidate: GithubUpdateInfo | null = null;
  let versionJsonCandidate: GithubUpdateInfo | null = null;

  const [releaseRes, versionRes] = await Promise.allSettled([
    fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    }),
    fetch(`https://raw.githubusercontent.com/${repo}/HEAD/public/version.json?t=${Date.now()}`, {
      cache: 'no-store',
    }),
  ]);

  if (releaseRes.status === 'fulfilled' && releaseRes.value.ok) {
    try {
      const json = (await releaseRes.value.json()) as {
        tag_name?: string;
        name?: string;
        body?: string;
        html_url?: string;
        published_at?: string;
        assets?: { name?: string; browser_download_url?: string }[];
      };
      const semver = extractSemver(json.tag_name ?? json.name);
      if (semver) {
        const apkAsset = json.assets?.find(
          (a) =>
            typeof a.name === 'string' &&
            a.name.toLowerCase().endsWith('.apk') &&
            typeof a.browser_download_url === 'string' &&
            a.browser_download_url.startsWith('https://')
        );
        releaseCandidate = {
          repo,
          latestVersion: semver,
          releaseTitle: (json.name || json.tag_name || `v${semver}`).trim(),
          releaseNotes: (json.body || '').trim().slice(0, 260),
          apkDownloadUrl: apkAsset?.browser_download_url ?? null,
          kodularVersionCode: null,
          releaseHtmlUrl: json.html_url || `https://github.com/${repo}/releases/latest`,
          publishedAt: json.published_at ?? null,
          source: 'release',
        };
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  if (versionRes.status === 'fulfilled' && versionRes.value.ok) {
    try {
      const vJson = (await versionRes.value.json()) as {
        version?: string;
        notesMl?: string;
        notesEn?: string;
        apkDownloadUrl?: string;
        kodularVersionCode?: number;
        buildDate?: string;
      };
      const semver = extractSemver(vJson.version);
      if (semver) {
        const apkUrl =
          typeof vJson.apkDownloadUrl === 'string' && vJson.apkDownloadUrl.startsWith('https://')
            ? vJson.apkDownloadUrl
            : null;
        versionJsonCandidate = {
          repo,
          latestVersion: semver,
          releaseTitle: `GitHub v${semver}`,
          releaseNotes: (vJson.notesMl || vJson.notesEn || '').trim().slice(0, 260),
          apkDownloadUrl: apkUrl,
          kodularVersionCode:
            typeof vJson.kodularVersionCode === 'number' && vJson.kodularVersionCode >= 1
              ? Math.floor(vJson.kodularVersionCode)
              : null,
          releaseHtmlUrl: `https://github.com/${repo}`,
          publishedAt: vJson.buildDate ?? null,
          source: 'version_json',
        };
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  let best: GithubUpdateInfo | null = null;
  if (releaseCandidate && versionJsonCandidate) {
    const cmp = compareSemver(versionJsonCandidate.latestVersion, releaseCandidate.latestVersion);
    if (cmp > 0) {
      best = {
        ...versionJsonCandidate,
        apkDownloadUrl: versionJsonCandidate.apkDownloadUrl ?? releaseCandidate.apkDownloadUrl,
        releaseHtmlUrl: releaseCandidate.releaseHtmlUrl,
      };
    } else {
      best = {
        ...releaseCandidate,
        kodularVersionCode: versionJsonCandidate.kodularVersionCode,
        apkDownloadUrl: releaseCandidate.apkDownloadUrl ?? versionJsonCandidate.apkDownloadUrl,
        releaseNotes: releaseCandidate.releaseNotes || versionJsonCandidate.releaseNotes,
      };
    }
  } else {
    best = releaseCandidate ?? versionJsonCandidate;
  }

  writeCachedGithub(repo, best);
  return best;
}
