import { useRef, useState, type FormEvent } from "react";
import { FileText, GitBranch, Upload } from "lucide-react";
import { AppLayout, errorText } from "../../components/AppLayout";
import { Badge, Button, ConfirmDialog, cx, DataTable, EmptyState, Label, Loading, Panel, Select, useToast, type Column } from "../../design";
import {
  useAvailableRepos,
  useDocuments,
  useGitHubStatus,
  useIntakeMutations,
  useSelectedRepos,
  type AvailableRepo,
  type DocumentKind,
  type DocumentView,
  type RepoStatus,
  type SelectedRepo,
} from "../../lib/intake";
import { FormError } from "../auth/AuthLayout";
import { RepoAnalyzer } from "../../components/RepoAnalyzer";

/** FR-EV-1..3: connect GitHub read-only, choose repositories, upload certificates and reports. */
export default function EvidencePage() {
  return (
    <AppLayout
      studentOnly
      title="Evidence sources"
      intro="Choose the repositories and documents SkillProof may read. Access is read-only, and you can remove anything at any time."
    >
      <GitHubSection />
      <DocumentsSection />
    </AppLayout>
  );
}

function GitHubSection() {
  const status = useGitHubStatus();
  const { startGitHub, disconnectGitHub } = useIntakeMutations();
  const connected = status.data?.connected ?? false;

  const go = (which: "installUrl" | "authorizeUrl") =>
    startGitHub.mutate(undefined, { onSuccess: (links) => window.location.assign(links[which]) });

  const actions = connected ? (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" onClick={() => go("installUrl")} disabled={startGitHub.isPending}>
        Choose repositories on GitHub
      </Button>
      <Button variant="ghost" size="sm" onClick={() => disconnectGitHub.mutate()} disabled={disconnectGitHub.isPending}>
        Disconnect
      </Button>
    </div>
  ) : (
    status.data?.configured && (
      <Button size="sm" onClick={() => go("installUrl")} disabled={startGitHub.isPending}>
        Connect GitHub
      </Button>
    )
  );

  return (
    <Panel
      flush
      title={<span className="inline-flex items-center gap-2"><GitBranch aria-hidden="true" className="size-4 text-muted" />GitHub repositories</span>}
      description={
        connected ? (
          <>Connected as <span className="font-medium text-ink">{status.data?.login}</span>. SkillProof can only read the repositories you granted.</>
        ) : status.data && !status.data.configured ? (
          "The GitHub App is not set up on this server, so add public repositories by name below."
        ) : (
          "Install the SkillProof GitHub App on the repositories you want checked (read-only), or add a public repository below."
        )
      }
      actions={actions}
    >
      {(startGitHub.error || disconnectGitHub.error) && (
        <div className="p-4 pb-0"><FormError message={errorText(startGitHub.error ?? disconnectGitHub.error)} /></div>
      )}
      <SelectedRepos />
      {connected && <AvailableRepos />}
      <RepoAnalyzer />
    </Panel>
  );
}

const REPO_STATUS: Record<RepoStatus, { label: string; tone: "neutral" | "accent" | "supported" | "danger" }> = {
  SELECTED: { label: "Queued", tone: "neutral" },
  INGESTING: { label: "Reading…", tone: "accent" },
  READY: { label: "Ready", tone: "supported" },
  FAILED: { label: "Could not read", tone: "danger" },
};

function SelectedRepos() {
  const repos = useSelectedRepos();
  const { removeRepo } = useIntakeMutations();
  const [removing, setRemoving] = useState<SelectedRepo | null>(null);

  const columns: Column<SelectedRepo>[] = [
    {
      key: "name",
      header: "Repository",
      render: (r) => (
        <a href={r.webUrl} target="_blank" rel="noreferrer" className="font-mono text-sm font-medium text-ink hover:text-accent hover:underline">
          {r.fullName}
        </a>
      ),
    },
    {
      key: "access",
      header: "Access",
      render: (r) => <span className="text-sm text-muted">{r.access === "PUBLIC" ? "Public" : "GitHub App"}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <span className="flex flex-col items-start gap-1">
          <Badge tone={REPO_STATUS[r.status].tone}>{REPO_STATUS[r.status].label}</Badge>
          {r.lastError && <span className="text-xs text-muted">{r.lastError}</span>}
        </span>
      ),
    },
    { key: "files", header: "Files read", align: "right", render: (r) => <span className="font-mono">{r.status === "READY" ? r.filesAnalysed : "–"}</span> },
    {
      key: "remove",
      header: "Actions",
      align: "right",
      render: (r) => (
        <Button variant="ghost" size="sm" aria-label={`Remove ${r.fullName}`} onClick={() => setRemoving(r)} disabled={removeRepo.isPending}>
          Remove
        </Button>
      ),
    },
  ];

  if (repos.error) return <div className="p-4"><FormError message={errorText(repos.error)} /></div>;
  if (repos.isLoading) return <Loading className="p-4" />;
  return (
    <>
      <DataTable
        caption="Selected repositories"
        framed={false}
        columns={columns}
        rows={repos.data ?? []}
        rowKey={(r) => r.id}
        empty={
          <EmptyState title="No repositories selected yet" className="items-center text-center">
            Only repositories you add here are read, and only while they stay here.
          </EmptyState>
        }
      />
      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing?.fullName ?? "repository"}?`}
        confirmLabel="Remove repository"
        busy={removeRepo.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && removeRepo.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
      >
        SkillProof deletes its copy and the authorship it recorded. Claims that cited this repository need ClaimCheck again. Your repository on GitHub is not touched.
      </ConfirmDialog>
    </>
  );
}

function AvailableRepos() {
  const available = useAvailableRepos(true);
  const { selectRepo } = useIntakeMutations();
  const toast = useToast();
  const choices = (available.data ?? []).filter((r) => !r.selected);

  const select = (repo: AvailableRepo) =>
    selectRepo.mutate(repo.fullName, {
      onSuccess: () => toast(`Reading ${repo.fullName}. This can take a minute.`, "success"),
    });

  const columns: Column<AvailableRepo>[] = [
    {
      key: "name",
      header: "Repository",
      render: (r) => (
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm">{r.fullName}</span>
          {r.isPrivate && <Badge>private</Badge>}
        </span>
      ),
    },
    { key: "size", header: "Size", align: "right", render: (r) => <span className="font-mono">{(r.sizeKb / 1024).toFixed(1)} MB</span> },
    {
      key: "add",
      header: "Actions",
      align: "right",
      render: (r) =>
        r.tooLarge ? (
          <span className="text-xs text-muted">Over the 50 MB limit</span>
        ) : (
          <Button variant="secondary" size="sm" aria-label={`Add ${r.fullName}`} onClick={() => select(r)} disabled={selectRepo.isPending}>
            Add
          </Button>
        ),
    },
  ];

  return (
    <div className="border-t border-line">
      <h3 className="px-4 pt-4 pb-1 text-base font-semibold">Repositories you granted</h3>
      <p className="px-4 pb-2 text-sm text-muted">Add the ones SkillProof should read.</p>
      {(available.error || selectRepo.error) && (
        <div className="px-4 pb-2"><FormError message={errorText(available.error ?? selectRepo.error)} /></div>
      )}
      <DataTable
        caption="Repositories you granted"
        framed={false}
        columns={columns}
        rows={choices}
        rowKey={(r) => r.fullName}
        empty={available.isLoading ? "Loading…" : "No more repositories. Use “Choose repositories on GitHub” to grant more."}
      />
    </div>
  );
}

const MAX_BYTES = 10 * 1024 * 1024;

/** Checks a file before it is sent; the server checks again. */
export function documentProblem(file: File): string | null {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) return `${file.name} is not a PDF. Choose a PDF file.`;
  if (file.size > MAX_BYTES) return `${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is 10 MB.`;
  if (file.size === 0) return `${file.name} is empty.`;
  return null;
}

function DocumentsSection() {
  const documents = useDocuments();
  const { upload, removeDocument } = useIntakeMutations();
  const fileInput = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<DocumentKind>("CERTIFICATE");
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [deleting, setDeleting] = useState<DocumentView | null>(null);
  const [sent, setSent] = useState(0);
  const toast = useToast();

  const choose = (picked: File | undefined) => {
    upload.reset();
    if (!picked) return;
    const issue = documentProblem(picked);
    setProblem(issue);
    setFile(issue ? null : picked);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!file) {
      setProblem("Choose a PDF first.");
      return;
    }
    setSent(0);
    upload.mutate(
      { file, kind, onProgress: setSent },
      {
        onSuccess: (doc) => {
          toast(`Uploaded ${doc.filename}: ${doc.pages} ${doc.pages === 1 ? "page" : "pages"} read.`, "success");
          setFile(null);
          if (fileInput.current) fileInput.current.value = "";
        },
      },
    );
  };

  const columns: Column<DocumentView>[] = [
    {
      key: "name",
      header: "File",
      render: (d) => (
        <span className="inline-flex items-center gap-2 font-mono text-sm font-medium">
          <FileText aria-hidden="true" className="size-4 shrink-0 text-muted" />
          {d.filename}
        </span>
      ),
    },
    { key: "kind", header: "Kind", render: (d) => (d.kind === "CERTIFICATE" ? "Certificate" : "Project report") },
    { key: "pages", header: "Pages", align: "right", render: (d) => <span className="font-mono">{d.pages}</span> },
    {
      key: "remove",
      header: "Actions",
      align: "right",
      render: (d) => (
        <Button variant="ghost" size="sm" aria-label={`Delete ${d.filename}`} onClick={() => setDeleting(d)} disabled={removeDocument.isPending}>
          Delete
        </Button>
      ),
    },
  ];

  return (
    <Panel
      flush
      title="Certificates and reports"
      description="PDF only, up to 10 MB. SkillProof keeps only the extracted text. A document can show a skill is mentioned, never more."
    >
      <form onSubmit={onSubmit} className="grid gap-3 border-b border-line p-4 md:grid-cols-[1fr_auto_auto] md:items-end">
        <div>
          <Label htmlFor="upload-file">PDF file</Label>
          <label
            htmlFor="upload-file"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              choose(e.dataTransfer.files[0]);
            }}
            className={cx(
              "mt-1 flex min-h-11 cursor-pointer items-center gap-3 rounded-sm border border-dashed px-3 py-2 text-sm transition-colors duration-(--sp-dur-fast)",
              "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent",
              dragging ? "border-accent bg-accent-soft" : problem ? "border-danger" : "border-line-strong hover:bg-surface-2",
            )}
          >
            <Upload aria-hidden="true" className="size-4 shrink-0 text-muted" />
            {file ? (
              <span className="min-w-0 truncate">
                <span className="font-mono text-ink">{file.name}</span>
                <span className="ml-2 text-muted">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
              </span>
            ) : (
              <span className="text-muted">Drop a PDF here, or <span className="font-medium text-accent">choose a file</span></span>
            )}
            <input
              id="upload-file"
              ref={fileInput}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              aria-describedby={problem ? "upload-problem" : undefined}
              onChange={(e) => choose(e.target.files?.[0])}
            />
          </label>
        </div>
        <div>
          <Label htmlFor="upload-kind">Kind</Label>
          <Select id="upload-kind" className="mt-1" value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)}>
            <option value="CERTIFICATE">Certificate</option>
            <option value="REPORT">Project report</option>
          </Select>
        </div>
        <Button type="submit" icon={<Upload aria-hidden="true" />} disabled={upload.isPending || !file}>
          {!upload.isPending ? "Upload" : sent < 1 ? `Uploading ${Math.round(sent * 100)}%` : "Reading the PDF…"}
        </Button>
        {upload.isPending && (
          <div className="md:col-span-3">
            <div
              role="progressbar"
              aria-label={sent < 1 ? "Upload progress" : "Reading the PDF"}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(sent * 100)}
              className="h-1.5 overflow-hidden rounded-full bg-surface-2"
            >
              <div className="h-full rounded-full bg-accent transition-[width] duration-(--sp-dur-fast)" style={{ width: `${Math.round(sent * 100)}%` }} />
            </div>
            <p className="mt-1 text-sm text-muted">
              {sent < 1 ? `Sending ${file?.name ?? "the file"}.` : "Sent. The server is extracting the text; this takes a few seconds."}
            </p>
          </div>
        )}
        {problem && (
          <p id="upload-problem" role="alert" className="text-sm text-danger md:col-span-3">{problem}</p>
        )}
      </form>
      {upload.error && <div className="px-4 pt-4"><FormError message={errorText(upload.error)} /></div>}
      <DataTable
        caption="Uploaded documents"
        framed={false}
        columns={columns}
        rows={documents.data ?? []}
        rowKey={(d) => d.id}
        empty={documents.isLoading ? "Loading…" : "No documents yet. A certificate can show a skill is mentioned; your code shows how you use it."}
      />
      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting?.filename ?? "document"}?`}
        confirmLabel="Delete document"
        busy={removeDocument.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          removeDocument.mutate(deleting.id, {
            onSuccess: () => {
              toast(`Deleted ${deleting.filename}.`, "success");
              setDeleting(null);
            },
          })
        }
      >
        Its extracted text is removed, and claims will no longer cite it. Run ClaimCheck again to update their EvidenceCards.
      </ConfirmDialog>
    </Panel>
  );
}
