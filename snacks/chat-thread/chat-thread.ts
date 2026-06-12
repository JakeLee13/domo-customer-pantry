// AppDB-backed CRUD for a single chat thread keyed by an arbitrary
// `Record<string, string>`. Generic over the consumer's payload type.
//
// The toolkit's typing pulls in `FilterQuery<T>` from `mongodb`, which
// resolves to `any` in strict configs and propagates `any` into every
// return type. Localize that cast in the four `db*` boundary helpers so
// the rest of the module stays strictly typed.

import { AppDBClient, type AppDBDocument } from '@domoinc/toolkit';

import type { ChatThread } from './types';

interface StoredDoc<TPayload> {
  schemaVersion: number;
  updatedAt: string;
  payload: TPayload;
  // Compound-key fields are spread on at write time so AppDB filters
  // work without dotted paths. We don't type them here — TS would only
  // complain about the unindexed spread.
  [keyField: string]: unknown;
}

type Doc<TPayload> = AppDBDocument<StoredDoc<TPayload>>;

interface ServiceOpts {
  collection: string;
  schemaVersion: number;
}

// ─── AppDB boundary (only place where `any` propagates from the SDK) ─

function clientFor<TPayload>(collection: string) {
  return new AppDBClient.DocumentsClient<StoredDoc<TPayload>>(collection);
}

async function dbGet<TPayload>(
  collection: string,
  query: Record<string, string>,
): Promise<Doc<TPayload>[]> {
  const resp = (await clientFor<TPayload>(collection).get(query)) as {
    data: Doc<TPayload>[];
  };
  return resp.data;
}

async function dbCreate<TPayload>(
  collection: string,
  content: StoredDoc<TPayload>,
): Promise<Doc<TPayload>> {
  const resp = (await clientFor<TPayload>(collection).create(content)) as {
    data: Doc<TPayload>;
  };
  return resp.data;
}

async function dbUpdate<TPayload>(
  collection: string,
  id: string,
  content: StoredDoc<TPayload>,
): Promise<void> {
  await clientFor<TPayload>(collection).update({ id, content });
}

async function dbDelete(collection: string, id: string): Promise<void> {
  await clientFor(collection).delete(id);
}

// ─── Public service ─────────────────────────────────────────────────

function toThread<TPayload>(doc: Doc<TPayload>): ChatThread<TPayload> {
  return {
    id: doc.id,
    payload: doc.content.payload,
    updatedAt: doc.content.updatedAt,
  };
}

export async function fetchThread<TPayload>(
  opts: ServiceOpts & { key: Record<string, string> },
): Promise<ChatThread<TPayload> | null> {
  const docs = await dbGet<TPayload>(opts.collection, opts.key);
  // Schema-skew is the long-tail risk on persisted threads. Reject docs
  // that aren't on the version this build understands — the consumer
  // sees an empty thread and can re-author rather than partially render
  // an incompatible payload.
  const compatible = docs.filter(
    (d) => d.content.schemaVersion === opts.schemaVersion,
  );
  if (compatible.length === 0) return null;
  // Most-recently-updated wins. Duplicates shouldn't exist for a given
  // key, but two tabs hitting `save()` simultaneously can create them.
  compatible.sort((a, b) =>
    b.content.updatedAt.localeCompare(a.content.updatedAt),
  );
  return toThread(compatible[0]!);
}

export async function createThread<TPayload>(
  opts: ServiceOpts & { key: Record<string, string>; payload: TPayload },
): Promise<ChatThread<TPayload>> {
  const content: StoredDoc<TPayload> = {
    schemaVersion: opts.schemaVersion,
    updatedAt: new Date().toISOString(),
    payload: opts.payload,
    ...opts.key,
  };
  return toThread(await dbCreate<TPayload>(opts.collection, content));
}

export async function updateThread<TPayload>(
  opts: ServiceOpts & {
    id: string;
    key: Record<string, string>;
    payload: TPayload;
  },
): Promise<ChatThread<TPayload>> {
  const updatedAt = new Date().toISOString();
  const content: StoredDoc<TPayload> = {
    schemaVersion: opts.schemaVersion,
    updatedAt,
    payload: opts.payload,
    ...opts.key,
  };
  await dbUpdate<TPayload>(opts.collection, opts.id, content);
  // The update endpoint's response shape isn't stable across toolkit
  // versions; reconstruct locally rather than parse the response.
  return { id: opts.id, payload: opts.payload, updatedAt };
}

export async function deleteThread(opts: ServiceOpts & { id: string }): Promise<void> {
  await dbDelete(opts.collection, opts.id);
}
