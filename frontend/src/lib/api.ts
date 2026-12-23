// Thin typed wrappers over the generated Wails bindings, grouped the way the
// screens think about them. Every call goes straight to the Go backend; errors
// surface as rejected promises and are rendered with errText().

import {
  ActiveChannelID,
  CancelDownload,
  CancelResumableUpload,
  CancelUpload,
  CancelUploadByID,
  CheckLoginStatus,
  CheckSystemStatus,
  CreateFolderForDrive,
  DeleteFile,
  DeleteFolder,
  DeleteFromTrashPermanently,
  DiscardResumableDownload,
  DownloadFile,
  DownloadFolder,
  EmptyTrash,
  GetFileSortPreference,
  GetFolderContents,
  GetFolderPath,
  GetFolderStats,
  GetStorageBreakdown,
  GetStorageUsed,
  ListResumableDownloads,
  ListResumableUploads,
  ListTrash,
  LoginPhoneNumber,
  Logout,
  Me,
  MoveFile,
  MoveFolder,
  MyUserID,
  PauseResumableDownload,
  PauseResumableUpload,
  PauseUploads,
  PreviewFile,
  PreviewThumbnail,
  RenameFile,
  RenameFolder,
  ResolveUsernames,
  RestoreFromTrash,
  ResumeDownload,
  ResumeResumableUpload,
  ResumeUploads,
  RetryUploadToDriveFS,
  SaveSetup,
  Search,
  SelectFiles,
  SendHint,
  SetActiveChannel,
  SetFileDropEnabled,
  SetFileSortPreference,
  ShareFile,
  SubmitCode,
  SubmitPassword,
  SyncChannel,
  UploadToDriveFS,
  WaitForBackendReady,
} from "../../bindings/TDrive/internal/app/app";
import {
  CheckPendingJoin,
  CreatePersonalDrive,
  CreatePersonalDriveNamed,
  CreateSharedDrive,
  DiscoverPersonalDrives,
  GetInviteLink,
  JoinSharedDrive,
  LeaveSharedDrive,
  ListChannels,
  ListPendingJoins,
  PreparePersonalDrive,
  RemovePendingJoin,
  RemoveSharedDrive,
  RenameDrive,
  SelectPersonalDrive,
} from "../../bindings/TDrive/internal/app/driveservice";
import { SafeAreaInsets } from "../../bindings/TDrive/internal/app/deviceservice";
import {
  CloseMedia,
  OpenMedia,
  OpenOriginalImage,
  OpenStream,
  Thumbnail,
} from "../../bindings/TDrive/internal/app/mediaservice";
import { AppVersion } from "../../bindings/TDrive/internal/app/updateservice";
import type {
  AppVersionInfo,
  ChannelInfo,
  DownloadResult,
  FileSortPreference,
  FolderCrumb,
  JoinDriveResult,
  OperationResult,
  PersonalDriveCandidate,
  PersonalDriveSetupState,
  PendingJoinInfo,
  PreviewResult,
  ResumableDownloadsResult,
  SelfUser,
  TrashEntry,
  UploadResult,
} from "../../bindings/TDrive/internal/app/models";
import type { FileSystem, SearchResult } from "../../bindings/TDrive/backend/models";
import type { OpenResult } from "../../bindings/TDrive/backend/media/models";
import type { FolderStats, StorageBreakdown } from "../../bindings/TDrive/backend/projection/models";
import type { ResumableUpload } from "../../bindings/TDrive/backend/services/file/models";

export type LogoutMode = "soft" | "full";

export const api = {
  // Session
  waitForBackendReady: () => WaitForBackendReady(),
  checkSystemStatus: () => CheckSystemStatus(),
  saveSetup: (apiId: number, apiHash: string) => SaveSetup(apiId, apiHash),
  checkLoginStatus: () => CheckLoginStatus(),
  loginPhoneNumber: (phone: string) => LoginPhoneNumber(phone),
  submitCode: (code: string) => SubmitCode(code),
  submitPassword: (password: string) => SubmitPassword(password),
  sendHint: (hint: string) => SendHint(hint),
  logout: (mode: LogoutMode) => Logout(mode),
  me: (): Promise<SelfUser> => Me(),
  myUserID: (): Promise<number> => MyUserID(),
  appVersion: (): Promise<AppVersionInfo> => AppVersion(),
  resolveUsernames: (userIDs: number[]): Promise<Record<string, string | undefined>> =>
    ResolveUsernames(userIDs).then((value) => value ?? {}),

  // Drives
  listChannels: async (): Promise<ChannelInfo[]> => (await ListChannels()) ?? [],
  activeChannelID: (): Promise<number> => ActiveChannelID(),
  setActiveChannel: (channelID: number) => SetActiveChannel(channelID),
  syncChannel: (channelID: number) => SyncChannel(channelID),
  preparePersonalDrive: (): Promise<PersonalDriveSetupState> => PreparePersonalDrive(),
  discoverPersonalDrives: async (): Promise<PersonalDriveCandidate[]> =>
    (await DiscoverPersonalDrives()) ?? [],
  selectPersonalDrive: (channelID: string) => SelectPersonalDrive(channelID),
  createPersonalDrive: () => CreatePersonalDrive(),
  createPersonalDriveNamed: (title: string) => CreatePersonalDriveNamed(title),
  createSharedDrive: (title: string, requireApproval: boolean): Promise<ChannelInfo> =>
    CreateSharedDrive(title, requireApproval),
  joinSharedDrive: (inviteLink: string): Promise<JoinDriveResult> => JoinSharedDrive(inviteLink),
  leaveSharedDrive: (channelID: number) => LeaveSharedDrive(channelID),
  removeSharedDrive: (channelID: number) => RemoveSharedDrive(channelID),
  renameDrive: (channelID: number, title: string): Promise<ChannelInfo> =>
    RenameDrive(channelID, title),
  getInviteLink: (channelID: number): Promise<string> => GetInviteLink(channelID),
  listPendingJoins: async (): Promise<PendingJoinInfo[]> => (await ListPendingJoins()) ?? [],
  checkPendingJoin: (inviteHash: string): Promise<JoinDriveResult> => CheckPendingJoin(inviteHash),
  removePendingJoin: (inviteHash: string) => RemovePendingJoin(inviteHash),
  getStorageUsed: (): Promise<number> => GetStorageUsed(),
  getStorageBreakdown: (): Promise<StorageBreakdown> => GetStorageBreakdown(),
  getFileSortPreference: async (): Promise<FileSortPreference | null> =>
    (await GetFileSortPreference()) ?? null,
  setFileSortPreference: (preference: FileSortPreference) => SetFileSortPreference(preference),

  // Files
  getFolderContents: (parentID: string): Promise<FileSystem> => GetFolderContents(parentID),
  getFolderPath: async (folderID: string): Promise<FolderCrumb[]> =>
    (await GetFolderPath(folderID)) ?? [],
  getFolderStats: async (parentID: string): Promise<FolderStats[]> =>
    (await GetFolderStats(parentID)) ?? [],
  search: async (query: string, limit = 100): Promise<SearchResult[]> =>
    (await Search(query, limit)) ?? [],
  createFolderForDrive: (name: string, parentID: string, channelID: number): Promise<unknown> =>
    CreateFolderForDrive(name, parentID, channelID),
  renameFile: (msgID: number, name: string): Promise<OperationResult> => RenameFile(msgID, name),
  renameFolder: (folderID: string, name: string): Promise<OperationResult> =>
    RenameFolder(folderID, name),
  deleteFile: (msgID: number): Promise<OperationResult> => DeleteFile(msgID),
  deleteFolder: (folderID: string): Promise<OperationResult> => DeleteFolder(folderID),
  moveFile: (msgID: number, parentID: string): Promise<OperationResult> =>
    MoveFile(msgID, parentID),
  moveFolder: (folderID: string, parentID: string): Promise<OperationResult> =>
    MoveFolder(folderID, parentID),
  listTrash: async (): Promise<TrashEntry[]> => (await ListTrash()) ?? [],
  restoreFromTrash: (channelID: number, objectID: string): Promise<OperationResult> =>
    RestoreFromTrash(channelID, objectID),
  deleteFromTrashPermanently: (objectID: string): Promise<OperationResult> =>
    DeleteFromTrashPermanently(objectID),
  emptyTrash: (): Promise<OperationResult> => EmptyTrash(),
  previewFile: (msgID: number): Promise<PreviewResult> => PreviewFile(msgID),
  previewThumbnail: (msgID: number): Promise<PreviewResult> => PreviewThumbnail(msgID),
  resolvePreviewError: (err: unknown) => Promise.reject(err),

  // Media previews
  openStream: (msgID: number): Promise<OpenResult> => OpenStream(msgID),
  openMedia: (msgID: number): Promise<OpenResult> => OpenMedia(msgID),
  openOriginalImage: (msgID: number, revision: number): Promise<OpenResult> =>
    OpenOriginalImage(msgID, revision),
  thumbnail: (msgID: number) => Thumbnail(msgID),
  closeMedia: (token: string) => CloseMedia(token),

  // Transfers
  selectFiles: (): Promise<string[] | null> => SelectFiles(),
  uploadToDriveFS: (
    filePaths: string[],
    parentIDs: string[],
    encrypt: boolean,
  ): Promise<UploadResult> => UploadToDriveFS(filePaths, parentIDs, encrypt),
  retryUploadToDriveFS: (
    filePaths: string[],
    parentIDs: string[],
    encrypt: boolean,
    expectedChannelID: number,
  ): Promise<UploadResult> =>
    RetryUploadToDriveFS(filePaths, parentIDs, encrypt, expectedChannelID),
  cancelUpload: () => CancelUpload(),
  cancelUploadByID: (uploadID: number) => CancelUploadByID(uploadID),
  pauseUploads: () => PauseUploads(),
  resumeUploads: () => ResumeUploads(),
  downloadFile: (
    channelID: number,
    msgID: number,
    accessHash: number,
    requestID: string,
  ): Promise<DownloadResult> => DownloadFile(channelID, msgID, accessHash, requestID),
  downloadFolder: (
    channelID: number,
    folderID: string,
    requestID: string,
  ): Promise<DownloadResult> => DownloadFolder(channelID, folderID, requestID),
  cancelDownload: () => CancelDownload(),
  shareFile: (path: string): Promise<OperationResult> => ShareFile(path),
  listResumableUploads: async (): Promise<ResumableUpload[]> =>
    (await ListResumableUploads()) ?? [],
  listResumableDownloads: (channelID: number): Promise<ResumableDownloadsResult> =>
    ListResumableDownloads(channelID),
  cancelResumableUpload: (jobID: string): Promise<OperationResult> =>
    CancelResumableUpload(jobID),
  pauseResumableUpload: (jobID: string): Promise<OperationResult> =>
    PauseResumableUpload(jobID),
  resumeResumableUpload: (jobID: string, sourcePath: string): Promise<UploadResult> =>
    ResumeResumableUpload(jobID, sourcePath),
  pauseResumableDownload: (channelID: number, jobID: string): Promise<OperationResult> =>
    PauseResumableDownload(channelID, jobID),
  resumeDownload: (channelID: number, jobID: string, requestID: string): Promise<DownloadResult> =>
    ResumeDownload(channelID, jobID, requestID),
  discardResumableDownload: (channelID: number, jobID: string): Promise<OperationResult> =>
    DiscardResumableDownload(channelID, jobID),

  // Device / window
  safeAreaInsets: () => SafeAreaInsets(),
  setFileDropEnabled: (enabled: boolean) => SetFileDropEnabled(enabled),
};
