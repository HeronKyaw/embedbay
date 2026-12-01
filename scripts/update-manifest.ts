#!/usr/bin/env node
/**
 * Fetch latest official release metadata & compute SHA-256 checksums
 * for EmbedBay's multi-OS native engine catalog (manifests/engines.json).
 *
 * Supported desktop targets:
 *   - x86_64-pc-windows-msvc
 *   - aarch64-apple-darwin
 *   - x86_64-apple-darwin
 *   - x86_64-unknown-linux-gnu
 *
 * Usage:
 *   npx tsx scripts/update-manifest.ts          # dry-run report
 *   npx tsx scripts/update-manifest.ts --write  # update manifests/engines.json
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

type DesktopTarget =
  | "x86_64-pc-windows-msvc"
  | "aarch64-apple-darwin"
  | "x86_64-apple-darwin"
  | "x86_64-unknown-linux-gnu";

interface TargetArtifact {
  url: string;
  sha256: string;
  size_bytes: number;
  archive_type: "zip" | "tar_gz" | "binary";
  binary_rel_path: string;
  dest_subdir?: string;
  extra_archives?: TargetArtifact[];
}

interface ManifestVersion {
  version: string;
  recommended: boolean;
  targets: Record<string, TargetArtifact>;
}

interface ManifestEngine {
  engine_type: string;
  display_name: string;
  description: string;
  tier: number;
  embedded: boolean;
  runtime_kind?: "native" | "embedded" | "sql_portable" | "jvm";
  ram_hint?: string | null;
  category?: string | null;
  install_notice?: string | null;
  default_port: number;
  default_grpc_port: number | null;
  versions: ManifestVersion[];
}

interface EngineManifest {
  schema_version: number;
  updated_at?: string;
  engines: ManifestEngine[];
}

interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface GitHubRelease {
  tag_name: string;
  assets: GitHubReleaseAsset[];
}

interface TargetSpec {
  target: DesktopTarget;
  assetMatch: (name: string) => boolean;
  archiveType: "zip" | "tar_gz" | "binary";
  binaryRelPath: string;
}

async function fetchLatestRelease(
  repo: string,
  tagPrefix?: string,
): Promise<GitHubRelease> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "EmbedBay-Manifest-Updater",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  if (tagPrefix) {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/releases?per_page=30`,
      { headers },
    );
    if (!res.ok) {
      throw new Error(`GitHub API ${repo} returned ${res.status} ${res.statusText}`);
    }
    const list = (await res.json()) as GitHubRelease[];
    const matched = list.find((r) => r.tag_name.startsWith(tagPrefix));
    if (!matched) {
      throw new Error(`No release matching prefix '${tagPrefix}' in ${repo}`);
    }
    return matched;
  }
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers,
  });
  if (!res.ok) {
    throw new Error(`GitHub API ${repo} returned ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as GitHubRelease;
}

function hasHydratedTarget(
  manifest: EngineManifest,
  engineType: string,
  version: string,
  target: string,
): boolean {
  const engine = manifest.engines.find((e) => e.engine_type === engineType);
  const ver = engine?.versions.find((v) => v.version === version);
  const entry = ver?.targets[target];
  return Boolean(entry && entry.sha256.length === 64 && entry.size_bytes > 0);
}

function upsertTargetArtifact(
  manifest: EngineManifest,
  engineType: string,
  version: string,
  target: DesktopTarget,
  artifact: TargetArtifact,
  markRecommended = true,
) {
  const engine = manifest.engines.find((e) => e.engine_type === engineType);
  if (!engine) return;
  if (markRecommended) {
    for (const v of engine.versions) {
      v.recommended = false;
    }
  }
  const existing = engine.versions.find((v) => v.version === version);
  if (existing) {
    if (markRecommended) existing.recommended = true;
    existing.targets[target] = artifact;
  } else {
    engine.versions.unshift({
      version,
      recommended: markRecommended,
      targets: { [target]: artifact },
    });
  }
}

async function computeSha256(
  url: string,
): Promise<{ sha256: string; sizeBytes: number }> {
  const res = await fetch(url, {
    headers: { "User-Agent": "EmbedBay-Manifest-Updater" },
  });
  if (!res.ok || !res.body) {
    throw new Error(`Failed downloading ${url}: ${res.status}`);
  }
  const hash = crypto.createHash("sha256");
  let sizeBytes = 0;
  for await (const chunk of res.body) {
    const buf = Buffer.from(chunk);
    sizeBytes += buf.byteLength;
    hash.update(buf);
  }
  return { sha256: hash.digest("hex"), sizeBytes };
}

async function hydrateGitHubEngine(
  manifest: EngineManifest,
  opts: {
    engineType: string;
    repo: string;
    tagPrefix?: string;
    stripVersionPrefix?: RegExp;
    targets: TargetSpec[];
  },
) {
  let rel: GitHubRelease;
  try {
    rel = await fetchLatestRelease(opts.repo, opts.tagPrefix);
  } catch (err) {
    console.warn(`Skipping ${opts.engineType}: ${String(err)}`);
    return;
  }
  const version = rel.tag_name.replace(opts.stripVersionPrefix ?? /^v/, "");

  for (const spec of opts.targets) {
    if (hasHydratedTarget(manifest, opts.engineType, version, spec.target)) {
      console.log(`Skipping ${opts.engineType} ${version} [${spec.target}] (already verified)`);
      continue;
    }
    const asset = rel.assets.find((a) => spec.assetMatch(a.name));
    if (!asset) {
      console.warn(`No ${spec.target} asset found for ${opts.engineType} (${rel.tag_name})`);
      continue;
    }
    console.log(`Checking ${opts.engineType} ${version} [${spec.target}]: ${asset.browser_download_url}`);
    try {
      const digest = await computeSha256(asset.browser_download_url);
      console.log(`  -> sha256=${digest.sha256} (${digest.sizeBytes} bytes)`);
      upsertTargetArtifact(manifest, opts.engineType, version, spec.target, {
        url: asset.browser_download_url,
        sha256: digest.sha256,
        size_bytes: digest.sizeBytes,
        archive_type: spec.archiveType,
        binary_rel_path: spec.binaryRelPath,
        extra_archives: [],
      });
    } catch (err) {
      console.warn(`  -> failed ${opts.engineType} [${spec.target}]: ${String(err)}`);
    }
  }
}

async function hydrateUrlTargets(
  manifest: EngineManifest,
  engineType: string,
  version: string,
  entries: Array<{
    target: DesktopTarget;
    url: string;
    archiveType: "zip" | "tar_gz" | "binary";
    binaryRelPath: string;
  }>,
) {
  for (const entry of entries) {
    if (hasHydratedTarget(manifest, engineType, version, entry.target)) {
      console.log(`Skipping ${engineType} ${version} [${entry.target}] (already verified)`);
      continue;
    }
    console.log(`Checking ${engineType} ${version} [${entry.target}]: ${entry.url}`);
    try {
      const digest = await computeSha256(entry.url);
      console.log(`  -> sha256=${digest.sha256} (${digest.sizeBytes} bytes)`);
      upsertTargetArtifact(manifest, engineType, version, entry.target, {
        url: entry.url,
        sha256: digest.sha256,
        size_bytes: digest.sizeBytes,
        archive_type: entry.archiveType,
        binary_rel_path: entry.binaryRelPath,
        extra_archives: [],
      });
    } catch (err) {
      console.warn(`  -> failed ${engineType} [${entry.target}]: ${String(err)}`);
    }
  }
}

async function fetchLatestMariaDb118(): Promise<{
  version: string;
  winUrl?: string;
  linuxUrl?: string;
}> {
  const res = await fetch("https://downloads.mariadb.org/rest-api/mariadb/11.8/", {
    headers: { "User-Agent": "EmbedBay-Manifest-Updater" },
  });
  if (res.ok) {
    const data = (await res.json()) as {
      releases?: Record<
        string,
        {
          release_id?: string;
          files?: Array<{ file_name?: string; file_download_url?: string }>;
        }
      >;
    };
    const entries = Object.values(data.releases ?? {});
    for (const rel of entries) {
      if (!rel.release_id) continue;
      const files = rel.files ?? [];
      const winZip = files.find(
        (f) =>
          f.file_name?.endsWith("-winx64.zip") &&
          !f.file_name.includes("debugsymbols"),
      );
      const linuxTar = files.find(
        (f) =>
          f.file_name?.includes("linux-systemd-x86_64.tar.gz") ||
          f.file_name?.includes("linux-x86_64.tar.gz"),
      );
      if (winZip?.file_download_url || linuxTar?.file_download_url) {
        return {
          version: rel.release_id,
          winUrl: winZip?.file_download_url?.replace(/^http:\/\//i, "https://"),
          linuxUrl: linuxTar?.file_download_url?.replace(/^http:\/\//i, "https://"),
        };
      }
    }
  }
  return {
    version: "11.8.10",
    winUrl: "https://downloads.mariadb.org/rest-api/mariadb/11.8.10/mariadb-11.8.10-winx64.zip",
  };
}

async function main() {
  const shouldWrite = process.argv.includes("--write");
  const manifestPath = path.resolve(process.cwd(), "manifests", "engines.json");
  const manifest = JSON.parse(
    fs.readFileSync(manifestPath, "utf-8"),
  ) as EngineManifest;

  console.log(`Loaded ${manifestPath} (${manifest.engines.length} engines)`);

  await hydrateGitHubEngine(manifest, {
    engineType: "qdrant",
    repo: "qdrant/qdrant",
    targets: [
      {
        target: "x86_64-pc-windows-msvc",
        assetMatch: (n) => n === "qdrant-x86_64-pc-windows-msvc.zip",
        archiveType: "zip",
        binaryRelPath: "qdrant.exe",
      },
      {
        target: "aarch64-apple-darwin",
        assetMatch: (n) => n === "qdrant-aarch64-apple-darwin.tar.gz",
        archiveType: "tar_gz",
        binaryRelPath: "qdrant",
      },
      {
        target: "x86_64-apple-darwin",
        assetMatch: (n) => n === "qdrant-x86_64-apple-darwin.tar.gz",
        archiveType: "tar_gz",
        binaryRelPath: "qdrant",
      },
      {
        target: "x86_64-unknown-linux-gnu",
        assetMatch: (n) => n === "qdrant-x86_64-unknown-linux-gnu.tar.gz",
        archiveType: "tar_gz",
        binaryRelPath: "qdrant",
      },
    ],
  });

  await hydrateGitHubEngine(manifest, {
    engineType: "chroma",
    repo: "chroma-core/chroma",
    tagPrefix: "cli-",
    stripVersionPrefix: /^cli-/,
    targets: [
      {
        target: "x86_64-pc-windows-msvc",
        assetMatch: (n) => n === "chroma-windows.exe",
        archiveType: "binary",
        binaryRelPath: "chroma.exe",
      },
      {
        target: "aarch64-apple-darwin",
        assetMatch: (n) => n === "chroma-macos-arm64",
        archiveType: "binary",
        binaryRelPath: "chroma",
      },
      {
        target: "x86_64-apple-darwin",
        assetMatch: (n) => n === "chroma-macos-intel",
        archiveType: "binary",
        binaryRelPath: "chroma",
      },
      {
        target: "x86_64-unknown-linux-gnu",
        assetMatch: (n) => n === "chroma-linux",
        archiveType: "binary",
        binaryRelPath: "chroma",
      },
    ],
  });

  await hydrateGitHubEngine(manifest, {
    engineType: "meilisearch",
    repo: "meilisearch/meilisearch",
    targets: [
      {
        target: "x86_64-pc-windows-msvc",
        assetMatch: (n) => n === "meilisearch-windows-amd64.exe",
        archiveType: "binary",
        binaryRelPath: "meilisearch.exe",
      },
      {
        target: "aarch64-apple-darwin",
        assetMatch: (n) => n === "meilisearch-macos-apple-silicon",
        archiveType: "binary",
        binaryRelPath: "meilisearch",
      },
      {
        target: "x86_64-apple-darwin",
        assetMatch: (n) => n === "meilisearch-macos-amd64",
        archiveType: "binary",
        binaryRelPath: "meilisearch",
      },
      {
        target: "x86_64-unknown-linux-gnu",
        assetMatch: (n) => n === "meilisearch-linux-amd64",
        archiveType: "binary",
        binaryRelPath: "meilisearch",
      },
    ],
  });

  await hydrateGitHubEngine(manifest, {
    engineType: "surrealdb",
    repo: "surrealdb/surrealdb",
    targets: [
      {
        target: "x86_64-pc-windows-msvc",
        assetMatch: (n) => n.endsWith("windows-amd64.exe"),
        archiveType: "binary",
        binaryRelPath: "surreal.exe",
      },
      {
        target: "aarch64-apple-darwin",
        assetMatch: (n) => n.endsWith("darwin-arm64.tgz"),
        archiveType: "tar_gz",
        binaryRelPath: "surreal",
      },
      {
        target: "x86_64-apple-darwin",
        assetMatch: (n) => n.endsWith("darwin-amd64.tgz"),
        archiveType: "tar_gz",
        binaryRelPath: "surreal",
      },
      {
        target: "x86_64-unknown-linux-gnu",
        assetMatch: (n) => n.endsWith("linux-amd64.tgz"),
        archiveType: "tar_gz",
        binaryRelPath: "surreal",
      },
    ],
  });

  await hydrateGitHubEngine(manifest, {
    engineType: "duckdb",
    repo: "duckdb/duckdb",
    targets: [
      {
        target: "x86_64-pc-windows-msvc",
        assetMatch: (n) =>
          n === "duckdb-cli-windows-amd64.zip" || n === "duckdb_cli-windows-amd64.zip",
        archiveType: "zip",
        binaryRelPath: "duckdb.exe",
      },
      {
        target: "aarch64-apple-darwin",
        assetMatch: (n) =>
          n === "duckdb-cli-osx-arm64.tar.gz" || n === "duckdb-cli-osx-universal.tar.gz",
        archiveType: "tar_gz",
        binaryRelPath: "duckdb",
      },
      {
        target: "x86_64-apple-darwin",
        assetMatch: (n) =>
          n === "duckdb-cli-osx-amd64.tar.gz" || n === "duckdb-cli-osx-universal.tar.gz",
        archiveType: "tar_gz",
        binaryRelPath: "duckdb",
      },
      {
        target: "x86_64-unknown-linux-gnu",
        assetMatch: (n) =>
          n === "duckdb-cli-linux-amd64.tar.gz" || n === "duckdb_cli-linux-amd64.zip",
        archiveType: "tar_gz",
        binaryRelPath: "duckdb",
      },
    ],
  });

  // Elasticsearch (official archives with bundled OpenJDK)
  try {
    const esRel = await fetchLatestRelease("elastic/elasticsearch");
    const esVer = esRel.tag_name.replace(/^v/, "");
    await hydrateUrlTargets(manifest, "elasticsearch", esVer, [
      {
        target: "x86_64-pc-windows-msvc",
        url: `https://artifacts.elastic.co/downloads/elasticsearch/elasticsearch-${esVer}-windows-x86_64.zip`,
        archiveType: "zip",
        binaryRelPath: "bin/elasticsearch.bat",
      },
      {
        target: "aarch64-apple-darwin",
        url: `https://artifacts.elastic.co/downloads/elasticsearch/elasticsearch-${esVer}-darwin-aarch64.tar.gz`,
        archiveType: "tar_gz",
        binaryRelPath: "bin/elasticsearch",
      },
      {
        target: "x86_64-apple-darwin",
        url: `https://artifacts.elastic.co/downloads/elasticsearch/elasticsearch-${esVer}-darwin-x86_64.tar.gz`,
        archiveType: "tar_gz",
        binaryRelPath: "bin/elasticsearch",
      },
      {
        target: "x86_64-unknown-linux-gnu",
        url: `https://artifacts.elastic.co/downloads/elasticsearch/elasticsearch-${esVer}-linux-x86_64.tar.gz`,
        archiveType: "tar_gz",
        binaryRelPath: "bin/elasticsearch",
      },
    ]);
  } catch (err) {
    console.warn(`Skipping elasticsearch auto-refresh: ${String(err)}`);
  }

  // OpenSearch (official bundles with bundled OpenJDK)
  try {
    const osRel = await fetchLatestRelease("opensearch-project/OpenSearch");
    const osVer = osRel.tag_name.replace(/^v/, "");
    await hydrateUrlTargets(manifest, "opensearch", osVer, [
      {
        target: "x86_64-pc-windows-msvc",
        url: `https://artifacts.opensearch.org/releases/bundle/opensearch/${osVer}/opensearch-${osVer}-windows-x64.zip`,
        archiveType: "zip",
        binaryRelPath: "bin/opensearch.bat",
      },
      {
        target: "x86_64-unknown-linux-gnu",
        url: `https://artifacts.opensearch.org/releases/bundle/opensearch/${osVer}/opensearch-${osVer}-linux-x64.tar.gz`,
        archiveType: "tar_gz",
        binaryRelPath: "bin/opensearch",
      },
    ]);
  } catch (err) {
    console.warn(`Skipping opensearch auto-refresh: ${String(err)}`);
  }

  // MariaDB 11.8 LTS (Windows portable zip + Linux bintar; no official portable macOS tarball)
  try {
    const { version: mdbVer, winUrl, linuxUrl } = await fetchLatestMariaDb118();
    const mdbEntries: Array<{
      target: DesktopTarget;
      url: string;
      archiveType: "zip" | "tar_gz" | "binary";
      binaryRelPath: string;
    }> = [];
    if (winUrl) {
      mdbEntries.push({
        target: "x86_64-pc-windows-msvc",
        url: winUrl,
        archiveType: "zip",
        binaryRelPath: "bin/mariadbd.exe",
      });
    }
    if (linuxUrl) {
      mdbEntries.push({
        target: "x86_64-unknown-linux-gnu",
        url: linuxUrl,
        archiveType: "tar_gz",
        binaryRelPath: "bin/mariadbd",
      });
    }
    await hydrateUrlTargets(manifest, "mariadb", mdbVer, mdbEntries);
  } catch (err) {
    console.warn(`Skipping mariadb auto-refresh: ${String(err)}`);
  }

  // Weaviate (macOS universal zip + Linux amd64 tar.gz; no native Windows binary)
  await hydrateGitHubEngine(manifest, {
    engineType: "weaviate",
    repo: "weaviate/weaviate",
    targets: [
      {
        target: "aarch64-apple-darwin",
        assetMatch: (n) => n.endsWith("-darwin-all.zip"),
        archiveType: "zip",
        binaryRelPath: "weaviate",
      },
      {
        target: "x86_64-apple-darwin",
        assetMatch: (n) => n.endsWith("-darwin-all.zip"),
        archiveType: "zip",
        binaryRelPath: "weaviate",
      },
      {
        target: "x86_64-unknown-linux-gnu",
        assetMatch: (n) => n.endsWith("-linux-amd64.tar.gz"),
        archiveType: "tar_gz",
        binaryRelPath: "weaviate",
      },
    ],
  });

  // Redis Stack Server (macOS arm64/x64 zip + Linux x64 tar.gz; no native Windows binary)
  await hydrateUrlTargets(manifest, "redis_stack", "7.4.0-v8", [
    {
      target: "aarch64-apple-darwin",
      url: "https://packages.redis.io/redis-stack/redis-stack-server-7.4.0-v8.sonoma.arm64.zip",
      archiveType: "zip",
      binaryRelPath: "bin/redis-server",
    },
    {
      target: "x86_64-apple-darwin",
      url: "https://packages.redis.io/redis-stack/redis-stack-server-7.4.0-v8.ventura.x86_64.zip",
      archiveType: "zip",
      binaryRelPath: "bin/redis-server",
    },
    {
      target: "x86_64-unknown-linux-gnu",
      url: "https://packages.redis.io/redis-stack/redis-stack-server-7.4.0-v8.jammy.x86_64.tar.gz",
      archiveType: "tar_gz",
      binaryRelPath: "bin/redis-server",
    },
  ]);

  if (shouldWrite) {
    manifest.updated_at = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf-8");
    console.log(`Updated ${manifestPath}`);
  } else {
    console.log("Dry-run complete. Re-run with --write to update manifests/engines.json.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
