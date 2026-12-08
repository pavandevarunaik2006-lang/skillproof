import { useRef, useState, type FormEvent } from "react";
import { AppLayout, Section, errorText } from "../../components/AppLayout";
import { Badge, Button, DataTable, useToast, type Column } from "../../design";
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

/** FR-EV-1..3: connect GitHub read-only, choose repositories, upload certificates and reports. */
export default function EvidencePage() {
  return (
    <AppLayout
      studentOnly
      title="Evidence"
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
    <Section
      title="GitHub"
      description={
        connected ? (
          <>Connected as <span className="font-medium text-text">{status.data?.login}</span>. SkillProof can only read the repositories you granted.</>
        ) : status.data && !status.data.configured ? (
          "GitHub sign-in is not set up on this server yet. Ask the administrator to configure the GitHub App."
        ) : (
          "Install the SkillProof GitHub App on the repositories you want checked. It asks for read-only access."
        )
      }
      actions={actions}
    >
      <FormError message={startGitHub.error || disconnectGitHub.error ? errorText(startGitHub.error ?? disconnectGitHub.error) : null} />
      <SelectedRepos />
      {connected && <AvailableRepos />}
    </Section>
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

  const columns: Column<SelectedRepo>[] = [
    {
      key: "name",
      header: "Repository",
      render: (r) => (
        <a href={r.webUrl} target="_blank" rel="noreferrer" className="font-medium text-accent underline-offset-4 hover:underline">
          {r.fullName}
        </a>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <span className="flex flex-col gap-1">
          <Badge tone={REPO_STATUS[r.status].tone}>{REPO_STATUS[r.status].label}</Badge>
          {r.lastError && <span className="text-xs text-muted">{r.lastError}</span>}
        </span>
      ),
    },
    { key: "files", header: "Files read", align: "right", render: (r) => (r.status === "READY" ? r.filesAnalysed : "–") },
    {
      key: "remove",
      header: "Actions",
      align: "right",
      render: (r) => (
        <Button variant="ghost" size="sm" aria-label={`Remove ${r.fullName}`} onClick={() => removeRepo.mutate(r.id)} disabled={removeRepo.isPending}>
          Remove
        </Button>
      ),
    },
  ];

  if (repos.error) return <FormError message={errorText(repos.error)} />;
  return (
    <DataTable
      caption="Selected repositories"
      columns={columns}
      rows={repos.data ?? []}
      rowKey={(r) => r.id}
      empty={repos.isLoading ? "Loading…" : "No repositories selected yet."}
    />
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
          {r.fullName}
          {r.isPrivate && <Badge>private</Badge>}
        </span>
      ),
    },
    { key: "size", header: "Size", align: "right", render: (r) => `${(r.sizeKb / 1024).toFixed(1)} MB` },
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
    <div className="mt-6 space-y-3">
      <FormError message={available.error || selectRepo.error ? errorText(available.error ?? selectRepo.error) : null} />
      <DataTable
        caption="Repositories you granted"
        columns={columns}
        rows={choices}
        rowKey={(r) => r.fullName}
        empty={available.isLoading ? "Loading…" : "No more repositories. Use “Choose repositories on GitHub” to grant more."}
      />
    </div>
  );
}

function DocumentsSection() {
  const documents = useDocuments();
  const { upload, removeDocument } = useIntakeMutations();
  const fileInput = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<DocumentKind>("CERTIFICATE");
  const toast = useToast();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const file = fileInput.current?.files?.[0];
    if (!file) return;
    upload.mutate(
      { file, kind },
      {
        onSuccess: (doc) => {
          toast(`Uploaded ${doc.filename}.`, "success");
          if (fileInput.current) fileInput.current.value = "";
        },
      },
    );
  };

  const columns: Column<DocumentView>[] = [
    { key: "name", header: "File", render: (d) => <span className="font-medium">{d.filename}</span> },
    { key: "kind", header: "Kind", render: (d) => (d.kind === "CERTIFICATE" ? "Certificate" : "Project report") },
    { key: "pages", header: "Pages", align: "right", render: (d) => d.pages },
    {
      key: "remove",
      header: "Actions",
      align: "right",
      render: (d) => (
        <Button variant="ghost" size="sm" aria-label={`Delete ${d.filename}`} onClick={() => removeDocument.mutate(d.id)} disabled={removeDocument.isPending}>
          Delete
        </Button>
      ),
    },
  ];

  return (
    <Section
      title="Certificates and reports"
      description="PDF only, up to 10 MB. SkillProof keeps only the extracted text. A document can show a skill is mentioned, never more."
    >
      <form onSubmit={onSubmit} className="mb-6 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="upload-file" className="block text-sm font-medium">PDF file</label>
          <input
            id="upload-file"
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            required
            className="mt-1.5 block text-sm text-muted file:mr-3 file:rounded-full file:border file:border-glass-border file:bg-surface-2 file:px-4 file:py-2 file:text-text"
          />
        </div>
        <div>
          <label htmlFor="upload-kind" className="block text-sm font-medium">Kind</label>
          <select
            id="upload-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as DocumentKind)}
            className="mt-1.5 block h-10 rounded-md border border-glass-border bg-bg px-3 text-sm text-text focus:border-cyan focus:outline-none"
          >
            <option value="CERTIFICATE">Certificate</option>
            <option value="REPORT">Project report</option>
          </select>
        </div>
        <Button type="submit" size="sm" disabled={upload.isPending}>
          {upload.isPending ? "Uploading…" : "Upload"}
        </Button>
      </form>
      <FormError message={upload.error ? errorText(upload.error) : null} />
      <DataTable
        caption="Uploaded documents"
        columns={columns}
        rows={documents.data ?? []}
        rowKey={(d) => d.id}
        empty={documents.isLoading ? "Loading…" : "No documents uploaded."}
      />
    </Section>
  );
}
