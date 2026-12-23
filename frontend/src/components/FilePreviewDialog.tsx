import { useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Download01Icon,
  Image01Icon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";
import { GlassButton } from "@/components/liquid-glass";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { api } from "@/lib/api";
import { useBackHandler } from "@/lib/back";
import { categoryOf, fileMeta, fileTypeLabel } from "@/lib/fileTypes";
import { errText, formatBytes, opErrText } from "@/lib/format";
import type { FileMetaData } from "../../bindings/TDrive/backend/models";

type PreviewState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "image"; url: string }
  | { status: "media"; url: string; mime: string; kind: "video" | "audio" }
  | { status: "text"; text: string }
  | { status: "pdf"; url: string }
  | { status: "unsupported"; reason: string }
  | { status: "error"; message: string };

type Props = {
  file: FileMetaData | null;
  onOpenChange: (open: boolean) => void;
  onDownload: (file: FileMetaData) => void;
};

function decodeBase64Text(data: string): string {
  try {
    const binary = atob(data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } catch {
    return "";
  }
}

/**
 * In-app preview for images, video, audio, PDFs and text. Large files use the
 * backend's tokenized loopback stream; small/PDF/text previews use PreviewFile.
 * Every loopback capability is released with CloseMedia when the dialog closes.
 */
export default function FilePreviewDialog({ file, onOpenChange, onDownload }: Props) {
  const open = file !== null;
  const [state, setState] = useState<PreviewState>({ status: "idle" });
  const tokenRef = useRef<string>("");
  const [restartKey, setRestartKey] = useState(0);

  useBackHandler(open, () => {
    onOpenChange(false);
    return true;
  });

  // Release the loopback token whenever the dialog closes or the file changes.
  useEffect(() => {
    return () => {
      const token = tokenRef.current;
      tokenRef.current = "";
      if (token) void api.closeMedia(token).catch(() => {});
    };
  }, [file?.msg_id, restartKey]);

  useEffect(() => {
    if (!file) {
      setState({ status: "idle" });
      return;
    }
    let cancelled = false;
    const category = categoryOf(file.name);
    setState({ status: "loading" });

    const run = async () => {
      try {
        if (category === "image") {
          const result =
            file.revision && file.revision > 0
              ? await api.openOriginalImage(file.msg_id, file.revision)
              : await api.openStream(file.msg_id);
          if (cancelled) {
            if (result?.token) void api.closeMedia(result.token).catch(() => {});
            return;
          }
          tokenRef.current = result.token;
          if (!result.url) throw new Error("The preview URL was empty.");
          setState({ status: "image", url: result.url });
          return;
        }
        if (category === "video" || category === "audio") {
          const result = await api.openMedia(file.msg_id);
          if (cancelled) {
            if (result?.token) void api.closeMedia(result.token).catch(() => {});
            return;
          }
          tokenRef.current = result.token;
          if (!result.url) throw new Error("The preview URL was empty.");
          setState({
            status: "media",
            url: result.url,
            mime: result.mime_type || "",
            kind: category,
          });
          return;
        }
        if (category === "pdf" || category === "text") {
          const response = await api.previewFile(file.msg_id);
          if (!response.result?.ok) {
            throw new Error(opErrText(response.result) || "Preview is not available.");
          }
          const payload = response.payload;
          if (!payload?.data_base64) throw new Error("Preview returned no data.");
          if (cancelled) return;
          if (category === "pdf") {
            const mime = payload.mime_type || "application/pdf";
            setState({
              status: "pdf",
              url: `data:${mime};base64,${payload.data_base64}`,
            });
          } else {
            setState({ status: "text", text: decodeBase64Text(payload.data_base64) });
          }
          return;
        }
        setState({
          status: "unsupported",
          reason: `${fileTypeLabel(file.name)} files can't be previewed in the app yet.`,
        });
      } catch (err) {
        if (!cancelled) setState({ status: "error", message: errText(err) });
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [file, restartKey]);

  return (
    <GlassDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onOpenChange(false);
      }}
    >
      <GlassDialogContent className="w-[min(46rem,calc(100%-1.5rem))]!">
        <div className="flex min-h-0 flex-col gap-3">
          <div className="min-w-0">
            <GlassDialogTitle className="truncate">{file?.name ?? "Preview"}</GlassDialogTitle>
            <GlassDialogDescription className="mt-0.5 truncate">
              {file ? `${fileTypeLabel(file.name)} · ${formatBytes(file.size)}` : ""}
            </GlassDialogDescription>
          </div>

          <div className="x-scroll flex max-h-[64vh] min-h-44 items-center justify-center overflow-auto rounded-2xl border border-[var(--x-border)] bg-black/25 p-2 dark:bg-black/35">
            {state.status === "loading" && (
              <div className="flex flex-col items-center gap-2 py-8 text-sm text-[var(--x-muted)]">
                <HugeiconsIcon icon={Loading03Icon} className="size-6 animate-spin motion-reduce:animate-none" />
                <span>Loading preview…</span>
              </div>
            )}
            {state.status === "image" && (
              <img
                src={state.url}
                alt={file?.name ?? "Image preview"}
                className="max-h-[60vh] max-w-full rounded-xl object-contain"
              />
            )}
            {state.status === "media" && state.kind === "video" && (
              <video
                key={state.url}
                src={state.url}
                controls
                playsInline
                preload="metadata"
                className="max-h-[60vh] w-full rounded-xl bg-black"
              >
                Your browser cannot play this video. Download it instead.
              </video>
            )}
            {state.status === "media" && state.kind === "audio" && (
              <div className="flex w-full flex-col items-center gap-3 py-6">
                <span className="x-icon-tile size-16">
                  <HugeiconsIcon icon={Image01Icon} className="hidden" />
                  <span className="text-xs font-semibold tracking-wider uppercase">AUDIO</span>
                </span>
                <audio key={state.url} src={state.url} controls preload="metadata" className="w-full max-w-sm" />
              </div>
            )}
            {state.status === "text" && (
              <pre className="x-scroll max-h-[60vh] w-full self-stretch overflow-auto p-3 text-left font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap text-[var(--x-text)]">
                {state.text || "This text file is empty."}
              </pre>
            )}
            {state.status === "pdf" && (
              <iframe
                title={file?.name ?? "PDF preview"}
                src={state.url}
                className="h-[60vh] w-full rounded-xl border-0 bg-white"
              />
            )}
            {(state.status === "unsupported" || state.status === "error") && (
              <div className="flex max-w-sm flex-col items-center gap-2 px-4 py-8 text-center">
                <p className="text-sm font-medium text-[var(--x-text)]">
                  {state.status === "error" ? "Preview unavailable" : "No in-app preview"}
                </p>
                <p className="text-xs leading-relaxed text-[var(--x-muted)]">
                  {state.status === "error" ? state.message : state.reason}
                </p>
                <p className="text-xs text-[var(--x-faint)]">
                  You can still download the file to open it in another app.
                </p>
              </div>
            )}
          </div>

          <p className="truncate text-xs text-[var(--x-faint)]">
            {file ? fileMeta(file) : ""}
          </p>
        </div>

        <GlassDialogFooter>
          {file && (
            <GlassButton
              size="md"
              icon={<HugeiconsIcon icon={Download01Icon} />}
              iconPosition="start"
              onClick={() => {
                const target = file;
                onDownload(target);
                onOpenChange(false);
              }}
            >
              Download
            </GlassButton>
          )}
          {state.status === "error" && (
            <GlassButton size="md" onClick={() => setRestartKey((n) => n + 1)}>
              Retry
            </GlassButton>
          )}
          <GlassDialogClose>Close</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
