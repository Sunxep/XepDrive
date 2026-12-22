// Thin typed wrappers over the generated Wails bindings, grouped the way the
// screens think about them. Every call goes straight to the Go backend; errors
// surface as rejected promises and are rendered with errText().

import {
  ActiveChannelID,
  CancelDownload,
  CheckLoginStatus,
  CheckSystemStatus,
  CreateFolderForDrive,
  DeleteFile,
  DeleteFolder,
  DownloadFile,
  DownloadFolder,
  GetFolderContents,
  GetStorageUsed,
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
  CreatePersonalDrive,
  DiscoverPersonalDrives,
  ListChannels,
  PreparePersonalDrive,
  SelectPersonalDrive,
} from "../../bindings/TDrive/internal/app/driveservice";
import { SafeAreaInsets } from "../../bindings/TDrive/internal/app/deviceservice";
import type {
  ChannelInfo,
  DownloadResult,
  OperationResult,
  PersonalDriveCandidate,
  PersonalDriveSetupState,
  SelfUser,
  UploadResult,
} from "../../bindings/TDrive/internal/app/models";
import type { FileSystem } from "../../bindings/TDrive/backend/models";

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

  // Device
  safeAreaInsets: () => SafeAreaInsets(),
};
