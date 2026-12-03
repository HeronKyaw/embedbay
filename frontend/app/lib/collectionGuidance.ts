export type DistanceMetricId = "cosine" | "dot" | "euclidean";

export interface DimensionPreset {
  dimensions: number;
  models: string;
}

export interface DistanceMetricGuidance {
  id: DistanceMetricId;
  label: string;
  shortLabel: string;
  recommended?: boolean;
  summary: string;
  bestFor: string;
}

export const DIMENSION_PRESETS: readonly DimensionPreset[] = [
  {
    dimensions: 384,
    models: "all-MiniLM, BAAI/bge-small-en-v1.5, e5-small",
  },
  {
    dimensions: 768,
    models: "nomic-embed-text, text-embedding-004",
  },
  {
    dimensions: 1024,
    models: "bge-m3, mxbai-embed-large, voyage-3, Cohere v3",
  },
  {
    dimensions: 1536,
    models: "text-embedding-3-small, Cohere embed-v4.0",
  },
  {
    dimensions: 3072,
    models: "text-embedding-3-large, gemini-embedding-001",
  },
];

export const DISTANCE_METRICS: readonly DistanceMetricGuidance[] = [
  {
    id: "cosine",
    label: "Cosine",
    shortLabel: "Cosine",
    recommended: true,
    summary:
      "Measures the angle between vectors regardless of length. Best default for almost all text, RAG, and semantic search embeddings.",
    bestFor: "Text, RAG & semantic search",
  },
  {
    id: "dot",
    label: "Dot Product",
    shortLabel: "Dot Product",
    summary:
      "Fastest equivalent to Cosine when vectors are unit-normalized, or when vector magnitude carries relevance weight (MIPS).",
    bestFor: "Normalized vectors & recommendations",
  },
  {
    id: "euclidean",
    label: "Euclidean (L2)",
    shortLabel: "Euclidean (L2)",
    summary:
      "Straight-line geometric distance where absolute magnitude matters. Common for image, audio, spatial, or raw feature vectors.",
    bestFor: "Images, spatial & raw numeric features",
  },
];

export const DISTANCE_METRIC_MAP: Record<
  DistanceMetricId,
  DistanceMetricGuidance
> = {
  cosine: DISTANCE_METRICS[0],
  dot: DISTANCE_METRICS[1],
  euclidean: DISTANCE_METRICS[2],
};

const DYNAMIC_DIMENSION_ENGINES = new Set(["chroma", "weaviate"]);

/**
 * Engines like Chroma and Weaviate infer vector dimensions from the first
 * inserted record rather than enforcing a fixed dimension at creation time.
 */
export function isDynamicDimensionEngine(engineType?: string | null): boolean {
  if (!engineType) return false;
  return DYNAMIC_DIMENSION_ENGINES.has(engineType.trim().toLowerCase());
}
