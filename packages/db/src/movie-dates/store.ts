import type { MovieDateRecord } from "@couple-os/shared";

export class MovieDateNotFoundError extends Error {
  constructor() {
    super("Movie Date not found");
    this.name = "MovieDateNotFoundError";
  }
}

export class NotAMemberError extends Error {
  constructor() {
    super("User is not a member of this Movie Date");
    this.name = "NotAMemberError";
  }
}

export class CannotStartMovieDateError extends Error {
  constructor() {
    super("Movie Date cannot start until both partners are ready");
    this.name = "CannotStartMovieDateError";
  }
}

export interface CreateMovieDateInput {
  id: string;
  name: string;
  partnerAId: string;
  partnerBId: string;
}

/**
 * Persistence boundary for Movie Date state. The server is the single
 * source of truth: every readiness change and start transition is written
 * here before it is broadcast.
 *
 * Implementations:
 * - `PostgresMovieDateStore` — durable storage (production posture).
 * - `InMemoryMovieDateStore` — explicit non-persistent dev/test store used
 *   when no PostgreSQL connection is configured. It never claims to be a
 *   database.
 */
export interface MovieDateStore {
  create(input: CreateMovieDateInput): Promise<MovieDateRecord>;
  getById(id: string): Promise<MovieDateRecord | null>;
  isMember(input: { id: string; userId: string }): Promise<boolean>;
  setReadiness(input: { id: string; userId: string; ready: boolean }): Promise<MovieDateRecord>;
  start(input: { id: string; userId: string }): Promise<MovieDateRecord>;
}