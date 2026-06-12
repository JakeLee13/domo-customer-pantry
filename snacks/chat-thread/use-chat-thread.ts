// useChatThread — load + save a single AppDB-backed thread, generic
// over the consumer's payload shape.
//
// TanStack Query owns the cache; the consumer doesn't manage loading
// state, error retries, or refetch-on-key-change. `save()` reads the
// freshest cache (not the closure-captured `thread`) to decide
// create-vs-update — closure capture races on rapid back-to-back saves.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import {
  createThread,
  deleteThread,
  fetchThread,
  updateThread,
} from './chat-thread';
import type { ChatThread, ChatThreadOptions, UseChatThreadResult } from './types';

const DEFAULT_SCHEMA_VERSION = 1;

export function useChatThread<TPayload>(
  options: ChatThreadOptions,
): UseChatThreadResult<TPayload> {
  const queryClient = useQueryClient();
  const schemaVersion = options.schemaVersion ?? DEFAULT_SCHEMA_VERSION;
  const { collection, key } = options;
  // Sort the key entries so the queryKey is stable regardless of caller
  // property order — `{userId, dealId}` and `{dealId, userId}` hash the
  // same.
  const sortedKey = key
    ? Object.entries(key).sort(([a], [b]) => a.localeCompare(b))
    : null;
  const queryKey = ['chatThread', collection, sortedKey] as const;

  const query = useQuery({
    queryKey,
    queryFn: () => fetchThread<TPayload>({ collection, schemaVersion, key: key! }),
    enabled: key !== null,
    // Consumer owns writes; no other writer → no need to refetch.
    staleTime: Infinity,
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: TPayload): Promise<ChatThread<TPayload>> => {
      if (!key) {
        throw new Error('useChatThread.save called while key is null');
      }
      // Read freshest cache inside the mutation, not from the
      // closure-captured `query.data` above. Two rapid back-to-back
      // saves would otherwise both think no doc exists and both call
      // create.
      const current = queryClient.getQueryData<ChatThread<TPayload> | null>(queryKey);
      if (current) {
        return updateThread<TPayload>({
          collection,
          schemaVersion,
          id: current.id,
          key,
          payload,
        });
      }
      return createThread<TPayload>({ collection, schemaVersion, key, payload });
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKey, saved);
    },
  });

  const resetMutation = useMutation({
    mutationFn: async () => {
      const current = queryClient.getQueryData<ChatThread<TPayload> | null>(queryKey);
      if (current) await deleteThread({ collection, schemaVersion, id: current.id });
    },
    onSuccess: () => {
      queryClient.setQueryData(queryKey, null);
    },
  });

  // Stable callbacks — consumers can put `save` / `reset` in effect
  // dependency arrays without re-firing on every render.
  const save = useCallback(
    (payload: TPayload) => saveMutation.mutateAsync(payload),
    [saveMutation],
  );
  const reset = useCallback(() => resetMutation.mutateAsync(), [resetMutation]);

  return {
    thread: query.data ?? null,
    isLoading: query.isLoading,
    isFetched: query.isFetched,
    error: query.error,
    save,
    isSaving: saveMutation.isPending,
    saveError: saveMutation.error,
    reset,
    isResetting: resetMutation.isPending,
  };
}
