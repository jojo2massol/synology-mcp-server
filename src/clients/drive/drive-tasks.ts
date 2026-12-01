/**
 * Drive helpers shared by the folder operations: entry lookup and background-task polling.
 */

import { setTimeout as sleep } from 'node:timers/promises';
import { NetworkError } from '../../errors.js';
import { mapSynologyError } from '../../utils/synology-error-map.js';
import type { RequestOptions } from '../base-client.js';
import type { SynoDriveFile } from '../../types/synology-types.js';
import type { SynoDriveTaskResponse } from './raw-response-types.js';

/** Bound BaseClient.request passed in by DriveClient. */
export type RequestFn = <T>(options: RequestOptions) => Promise<T>;

/** Get one Drive entry by path or "id:<file_id>". */
export function getEntry(request: RequestFn, p: string): Promise<SynoDriveFile> {
  return request<SynoDriveFile>({
    endpoint: '/webapi/entry.cgi',
    params: { api: 'SYNO.SynologyDrive.Files', version: 2, method: 'get', path: p },
  });
}

/**
 * Wait for a Drive background task (move, delete) and throw its first error.
 * The start call succeeds even when the task fails, so this is the only error check.
 * Only "finished" is a known end status: any other one times out after 60 s.
 */
export async function waitTask(
  request: RequestFn,
  taskId: string,
): Promise<NonNullable<SynoDriveTaskResponse['result']>> {
  for (const deadline = Date.now() + 60_000; Date.now() < deadline; await sleep(300)) {
    const task = await request<SynoDriveTaskResponse>({
      endpoint: '/webapi/entry.cgi',
      params: { api: 'SYNO.SynologyDrive.Tasks', version: 1, method: 'get', task_id: taskId },
    });
    if (task.status !== 'finished') continue;
    const err = task.result?.errors?.[0];
    if (err) throw mapSynologyError(err.code, `SYNO.SynologyDrive.Files (${err.message})`);
    return task.result ?? {};
  }
  throw new NetworkError(`Drive task ${taskId} did not finish within 60 s`);
}
