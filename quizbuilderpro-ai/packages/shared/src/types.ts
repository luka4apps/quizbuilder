// Placeholder for shared types across web and api.
// API types will be generated into api-types.ts via `npm run openapi:gen`.

export type Id = string;

export type WeightedScore = {
  totalWeight: number;
  earnedWeight: number;
  percent: number; // 0..100
};
