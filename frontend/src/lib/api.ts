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
  DiscardResumableDownload,
  DownloadFile,
  DownloadFolder,
  GetFolderContents,
  GetStorageUsed,
  ListResumableDownloads,
  ListResumableUploads,
  LoginPhoneNumber,
  Logout,
  Me,
  MyUserID,
  RenameFile,
  RenameFolder,
  SaveSetup,
  SelectFiles,
  SendHint,
  SetActiveChannel,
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
  CreateSharedDrive,
  DiscoverPersonalDrives,
  JoinSharedDrive,
  LeaveSharedDrive,
  ListChannels,
  ListPendingJoins,
  PreparePersonalDrive,
  RemovePendingJoin,
  SelectPersonalDrive,
} from "../../bindings/TDrive/internal/app/driveservice";
import { SafeAreaInsets } from "../../bindings/TDrive/internal/app/deviceservice";
import type {
  ChannelInfo,
  DownloadResult,
  JoinDriveResult,
  OperationResult,
  PersonalDriveCandidate,
  PersonalDriveSetupState,
  PendingJoinInfo,
  ResumableDownloadsResult,
  SelfUser,
  UploadResult,
} from "../../bindings/TDrive/internal/app/models";
import type { FileSystem } from "../../bindings/TDrive/backend/models";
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
  createSharedDrive: (title: string, requireApproval: boolean): Promise<ChannelInfo> =>
    CreateSharedDrive(title, requireApproval),
  joinSharedDrive: (inviteLink: string): Promise<JoinDriveResult> => JoinSharedDrive(inviteLink),
  leaveSharedDrive: (channelID: number) => LeaveSharedDrive(channelID),
  listPendingJoins: async (): Promise<PendingJoinInfo[]> => (await ListPendingJoins()) ?? [],
  checkPendingJoin: (inviteHash: string): Promise<JoinDriveResult> => CheckPendingJoin(inviteHash),
  removePendingJoin: (inviteHash: string) => RemovePendingJoin(inviteHash),
  getStorageUsed: (): Promise<number> => GetStorageUsed(),

  // Files
  getFolderContents: (parentID: string): Promise<FileSystem> => GetFolderContents(parentID),
  createFolderForDrive: (name: string, parentID: string, channelID: number): Promise<unknown> =>
    CreateFolderForDrive(name, parentID, channelID),
  renameFile: (msgID: number, name: string): Promise<OperationResult> => RenameFile(msgID, name),
  renameFolder: (folderID: string, name: string): Promise<OperationResult> =>
    RenameFolder(folderID, name),
  deleteFile: (msgID: number): Promise<OperationResult> => DeleteFile(msgID),
  deleteFolder: (folderID: string): Promise<OperationResult> => DeleteFolder(folderID),

  // Transfers
  selectFiles: (): Promise<string[] | null> => SelectFiles(),
  uploadToDriveFS: (
    filePaths: string[],
    parentIDs: string[],
    encrypt: boolean,
  ): Promise<UploadResult> => UploadToDriveFS(filePaths, parentIDs, encrypt),
  cancelUpload: () => CancelUpload(),
  cancelUploadByID: (uploadID: number) => CancelUploadByID(uploadID),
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
  discardResumableDownload: (channelID: number, jobID: string): Promise<OperationResult> =>
    DiscardResumableDownload(channelID, jobID),

  // Device
  safeAreaInsets: () => SafeAreaInsets(),
};
