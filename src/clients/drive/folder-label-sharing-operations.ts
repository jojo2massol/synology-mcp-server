/**
 * Drive folder, label, and sharing operations:
 * createFolder, move, delete, listLabels, addLabel, getSharingLink.
 */

import { sanitizePath } from '../../utils/path-guard.js';
import { getEntry, waitTask, type RequestFn } from './drive-tasks.js';
import type { SynoDriveFile } from '../../types/synology-types.js';
import type {
  SynoDriveAsyncResponse,
  SynoDriveLabelListResponse,
  SynoDriveSharingResponse,
} from './raw-response-types.js';
import type {
  DriveFolderResult,
  DriveMoveResult,
  DriveLabel,
  DriveSharingLinkResult,
} from './drive-types.js';

/** Options for createFolder */
export interface CreateFolderOpts {
  folder_path: string;
  name: string;
  force_parent: boolean;
}

/** Options for move */
export interface MoveOpts {
  path: string;
  dest_folder_path: string;
  new_name?: string | undefined;
  conflict_action: 'version' | 'autorename' | 'skip';
}

/** Options for getSharingLink */
export interface SharingLinkOpts {
  path: string;
  permission: 'view' | 'edit' | 'download';
  password?: string | undefined;
  expire_days?: number | undefined;
}

/** Create a new folder in Drive (DSM 7.4: method=create, type=folder). */
export async function createFolder(
  request: RequestFn,
  opts: CreateFolderOpts,
): Promise<DriveFolderResult> {
  const parent = sanitizePath(opts.folder_path);
  // Drive always creates missing parents: check the parent when the caller did not allow it
  if (!opts.force_parent) await getEntry(request, parent);
  const raw = await request<SynoDriveFile>({
    endpoint: '/webapi/entry.cgi',
    method: 'POST',
    params: {
      api: 'SYNO.SynologyDrive.Files',
      version: 2,
      method: 'create',
      path: sanitizePath(`${parent}/${opts.name}`),
      type: 'folder',
    },
  });
  return { success: true, folder_id: raw.file_id, folder_path: raw.display_path };
}

/**
 * Move and/or rename a file/folder. Paths or "id:<file_id>" are accepted.
 * DSM 7.4 moves with files=[...] + to_parent_folder as a background task, and renames with update.
 */
export async function move(request: RequestFn, opts: MoveOpts): Promise<DriveMoveResult> {
  const src = await getEntry(request, sanitizePath(opts.path));
  const dest = await getEntry(request, sanitizePath(opts.dest_folder_path));
  let fileId = src.file_id;

  // Drive fails a move into the current parent, so a plain rename skips it
  if (src.parent_id !== dest.file_id) {
    const { async_task_id } = await request<SynoDriveAsyncResponse>({
      endpoint: '/webapi/entry.cgi',
      method: 'POST',
      params: {
        api: 'SYNO.SynologyDrive.Files',
        version: 2,
        method: 'move',
        files: JSON.stringify([`id:${src.file_id}`]),
        to_parent_folder: `id:${dest.file_id}`,
        conflict_action: opts.conflict_action,
      },
    });
    const result = await waitTask(request, async_task_id);
    // The moved entry can get a new file_id
    fileId = result.targets?.[0]?.file_id ?? fileId;
  }

  const moved =
    opts.new_name === undefined
      ? await getEntry(request, `id:${fileId}`)
      : await request<SynoDriveFile>({
          endpoint: '/webapi/entry.cgi',
          method: 'POST',
          params: {
            api: 'SYNO.SynologyDrive.Files',
            version: 2,
            method: 'update',
            path: `id:${fileId}`,
            name: opts.new_name,
          },
        });
  return { dry_run: false, success: true, new_path: moved.display_path };
}

/** Delete a file or folder (trash or permanent). Paths or "id:<file_id>" are accepted. */
export async function deleteFile(
  request: RequestFn,
  opts: { path: string; permanent: boolean },
): Promise<{ success: boolean }> {
  const { async_task_id } = await request<SynoDriveAsyncResponse>({
    endpoint: '/webapi/entry.cgi',
    method: 'POST',
    params: {
      api: 'SYNO.SynologyDrive.Files',
      version: 2,
      method: 'delete',
      files: JSON.stringify([sanitizePath(opts.path)]),
      permanent: opts.permanent,
    },
  });
  await waitTask(request, async_task_id);
  return { success: true };
}

/** List all label definitions in Drive. */
export async function listLabels(request: RequestFn): Promise<DriveLabel[]> {
  const raw = await request<SynoDriveLabelListResponse>({
    endpoint: '/webapi/entry.cgi',
    params: { api: 'SYNO.SynologyDrive.Files', version: 2, method: 'list_labels' },
  });
  return raw.labels;
}

/** Apply a label to a file or folder by name. */
export async function addLabel(
  request: RequestFn,
  opts: { path: string; label_name: string },
): Promise<{ success: boolean }> {
  await request<Record<string, never>>({
    endpoint: '/webapi/entry.cgi',
    method: 'POST',
    params: {
      api: 'SYNO.SynologyDrive.Files',
      version: 2,
      method: 'add_label',
      path: sanitizePath(opts.path),
      label_name: opts.label_name,
    },
  });
  return { success: true };
}

/** Generate or retrieve a sharing link for a file. */
export async function getSharingLink(
  request: RequestFn,
  opts: SharingLinkOpts,
): Promise<DriveSharingLinkResult> {
  const params: Record<string, string | number | boolean> = {
    api: 'SYNO.SynologyDrive.Sharing',
    version: 2,
    method: 'create',
    path: sanitizePath(opts.path),
    permission: opts.permission,
  };
  if (opts.password !== undefined) params['password'] = opts.password;
  if (opts.expire_days !== undefined) params['expire_days'] = opts.expire_days;

  const raw = await request<SynoDriveSharingResponse>({
    endpoint: '/webapi/entry.cgi',
    method: 'POST',
    params,
  });

  return {
    link: raw.link,
    permission: raw.permission,
    expires_at: raw.expire_time ? new Date(raw.expire_time * 1000).toISOString() : null,
  };
}
