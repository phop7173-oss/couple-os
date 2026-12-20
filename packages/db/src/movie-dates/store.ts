import type { MediaSource, MovieDateRecord } from "@couple-os/shared";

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

export class NotMediaCreatorError extends Error {
  constructor() {
    super("Only the creator of the Movie Date can set its media");
    this.name = "NotMediaCreatorError";
  }
}

export class MediaAlreadySetError extends Error {
  constructor() {
    super("The Movie Date media source has already been fixed and cannot change");
    this.name = "MediaAlreadySetError";
  }
}

export interface CreateMovieDateInput {
  id: string;
  name: string;
  coupleId?: string | null;
  partnerAId: string;
  partnerBId: string;
}

/**
 * The two partner ids that identify a couple for a Movie Date list. A Movie
 * Date has no stored `coupleId`; its couple is implied by the pair of partner
 * ids on the record, so listing is done by matching the couple's two partners
 * (in either order).
 */
export interface MovieDateCouplePartners {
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
  /** Lists every Movie Date shared by the given couple's two partners. */
  listForCouple(input: MovieDateCouplePartners): Promise<MovieDateRecord[]>;
  isMember(input: { id: string; userId: string }): Promise<boolean>;
  setReadiness(input: { id: string; userId: string; ready: boolean }): Promise<MovieDateRecord>;
  /**
   * Sets the FIXED media source for a Movie Date. Only the creator may set
   * it, and only once (the media is fixed for the life of the date). Only
   * safe metadata is stored — never bytes, a local path, or a private URI.
   */
  setMediaSource(input: { id: string; userId: string; media: MediaSource }): Promise<MovieDateRecord>;
  start(input: { id: string; userId: string }): Promise<MovieDateRecord>;
}