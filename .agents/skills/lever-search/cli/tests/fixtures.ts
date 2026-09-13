import type { LeverPosting } from "../src/helpers.js";

export const board = { token: "example", company: "Example Co" };

export function posting(id: string, overrides: Partial<LeverPosting> = {}): LeverPosting {
  return {
    id,
    text: "Platform Engineer",
    categories: { location: "Austin, TX", allLocations: ["Austin, TX", "Remote, US"] },
    description: "<p>Build durable developer tools.</p><ul><li>TypeScript</li></ul>",
    hostedUrl: `https://jobs.lever.co/example/${id}`,
    createdAt: Date.UTC(2026, 8, 1),
    ...overrides,
  };
}

export const firstId = "11111111-1111-4111-8111-111111111111";
export const secondId = "22222222-2222-4222-8222-222222222222";
