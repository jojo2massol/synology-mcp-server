/**
 * Internal Synology API raw response shapes for Drive operations.
 * These are NOT exported to consumers — they are implementation details
 * of the DriveClient and its operation modules.
 */

/** Raw label entry from SYNO.SynologyDrive.Files list_labels */
export interface SynoDriveLabel {
  id: string;
  name: string;
  color: 'gray' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple';
}

/** Raw response for upload (a Drive file entry) */
export interface SynoDriveUploadResponse {
  file_id: string;
  /** Full path, e.g. "/mydrive/uploads/test.txt" */
  display_path: string;
  name: string;
}

/** Raw response of move/delete: they run as background tasks */
export interface SynoDriveAsyncResponse {
  async_task_id: string;
}

/** Raw SYNO.SynologyDrive.Tasks get response (DSM 7.4) */
export interface SynoDriveTaskResponse {
  status: string;
  progress: number;
  result?: {
    errors?: Array<{ code: number; message: string }>;
    targets?: Array<{ file_id: string }>;
  };
}

/** Raw response for sharing link creation */
export interface SynoDriveSharingResponse {
  link: string;
  permission: string;
  /** Unix timestamp; absent when no expiry is set */
  expire_time?: number;
}

/** Raw label list response */
export interface SynoDriveLabelListResponse {
  labels: SynoDriveLabel[];
}
