import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Navigate } from "react-router";
import { AppLayout, errorText } from "../../components/AppLayout";
import { Button, DataTable, Input, Label, Loading, Panel, Select, Tag, useToast, type Column } from "../../design";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { FormError } from "../auth/AuthLayout";

interface StaffUser {
  id: number;
  email: string;
  name: string;
  role: "FACULTY" | "ADMIN";
}

interface StaffList {
  staff: StaffUser[];
  students: number;
}

interface AuditEntry {
  id: number;
  at: string;
  /** Absent for entries the system made itself (the JSON omits null fields). */
  actorId?: string | null;
  entity: string;
  entityId?: string | null;
  action: string;
  oldValue?: string | null;
  newValue?: string | null;
}

interface AuditPage {
  total: number;
  latest: AuditEntry[];
}

/** FR-AC-1 (staff accounts, D4) and FR-FR-4 (append-only audit log). Admin only. */
export default function AdminPage() {
  const { me } = useAuth();
  if (me && me.user.role !== "ADMIN") return <Navigate to="/app" replace />;
  return (
    <AppLayout
      staffOnly
      width="wide"
      title="Accounts and audit"
      intro="Create faculty and admin accounts, and read the audit log. Actors appear only as pseudonymous IDs; the log cannot be edited."
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <Staff />
          <Audit />
        </div>
        <NewStaff />
      </div>
    </AppLayout>
  );
}

function Staff() {
  const list = useQuery({ queryKey: ["admin", "users"], queryFn: () => api<StaffList>("/admin/users") });
  const columns: Column<StaffUser>[] = [
    { key: "name", header: "Name", render: (u) => <span className="font-medium">{u.name}</span> },
    { key: "email", header: "Email", render: (u) => <span className="font-mono text-sm">{u.email}</span> },
    { key: "role", header: "Role", render: (u) => <Tag tone={u.role === "ADMIN" ? "accent" : "neutral"}>{u.role === "ADMIN" ? "Admin" : "Faculty"}</Tag> },
  ];
  return (
    <Panel
      flush
      title="Staff accounts"
      description={list.data ? `${list.data.staff.length} staff, ${list.data.students} student accounts (students are not listed here).` : undefined}
    >
      {list.isLoading ? <Loading className="p-4" /> : list.error ? <div className="p-4"><FormError message={errorText(list.error)} /></div> : (
        <DataTable caption="Staff accounts" framed={false} columns={columns} rows={list.data?.staff ?? []} rowKey={(u) => u.id} empty="No staff accounts yet." />
      )}
    </Panel>
  );
}

function NewStaff() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "FACULTY" });
  const create = useMutation({
    mutationFn: () => api<StaffUser>("/admin/users", { method: "POST", body: JSON.stringify(form) }),
    onSuccess: (user) => {
      toast(`Account created for ${user.email}.`, "success");
      setForm({ name: "", email: "", password: "", role: "FACULTY" });
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
  });
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  return (
    <Panel title="New staff account" description="Students register themselves; staff accounts are made here.">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <div>
          <Label htmlFor="staff-name">Full name</Label>
          <Input id="staff-name" className="mt-1" value={form.name} onChange={set("name")} autoComplete="off" />
        </div>
        <div>
          <Label htmlFor="staff-email">Email</Label>
          <Input id="staff-email" type="email" className="mt-1" value={form.email} onChange={set("email")} autoComplete="off" />
        </div>
        <div>
          <Label htmlFor="staff-password" hint="10 to 72 characters. Share it with them privately." hintId="staff-password-hint">Initial password</Label>
          <Input id="staff-password" type="password" className="mt-1" value={form.password} onChange={set("password")}
            autoComplete="new-password" aria-describedby="staff-password-hint" />
        </div>
        <div>
          <Label htmlFor="staff-role">Role</Label>
          <Select id="staff-role" className="mt-1" value={form.role} onChange={set("role")}>
            <option value="FACULTY">Faculty</option>
            <option value="ADMIN">Admin</option>
          </Select>
        </div>
        <FormError message={create.error ? errorText(create.error) : null} />
        <Button type="submit" className="w-full" disabled={create.isPending || !form.name || !form.email || form.password.length < 10}>
          {create.isPending ? "Creating…" : "Create account"}
        </Button>
      </form>
    </Panel>
  );
}

function Audit() {
  const audit = useQuery({ queryKey: ["admin", "audit"], queryFn: () => api<AuditPage>("/admin/audit") });
  const columns: Column<AuditEntry>[] = [
    { key: "at", header: "When", render: (e) => <span className="font-mono text-sm whitespace-nowrap">{new Date(e.at).toLocaleString()}</span> },
    { key: "actor", header: "Actor", render: (e) => (e.actorId ? <span className="font-mono text-sm">{e.actorId.slice(0, 8)}</span> : <span className="text-muted">System</span>) },
    { key: "action", header: "Action", render: (e) => <Tag>{e.action}</Tag> },
    { key: "entity", header: "Record", render: (e) => <span className="font-mono text-sm whitespace-nowrap">{e.entity} {e.entityId ?? ""}</span> },
    { key: "change", header: "Change", render: (e) => <Change entry={e} /> },
  ];
  return (
    <Panel
      flush
      title="Audit log"
      description={audit.data ? `${audit.data.total} entries in total; the newest 200 are shown. Entries are only ever added.` : undefined}
    >
      {audit.isLoading ? <Loading className="p-4" /> : audit.error ? <div className="p-4"><FormError message={errorText(audit.error)} /></div> : (
        <DataTable caption="Audit log" framed={false} columns={columns} rows={audit.data?.latest ?? []} rowKey={(e) => e.id} empty="Nothing recorded yet." />
      )}
    </Panel>
  );
}

function Change({ entry }: { entry: AuditEntry }) {
  const show = (v: string | null | undefined) => (v ? v.replace(/[{}"]/g, "").replace(/,/g, ", ") : "–");
  if (!entry.oldValue && !entry.newValue) return <span className="text-muted">–</span>;
  return (
    <span className="block max-w-xs truncate font-mono text-xs text-muted" title={`${entry.oldValue ?? ""} → ${entry.newValue ?? ""}`}>
      {entry.oldValue ? `${show(entry.oldValue)} → ` : ""}{show(entry.newValue)}
    </span>
  );
}
