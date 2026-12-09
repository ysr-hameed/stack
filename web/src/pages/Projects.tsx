import { ArrowRight, Plus, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardDesc,
  CardHeader,
  CardTitle,
  Dialog,
  Empty,
  Input,
  Label,
  Skeleton,
} from '../components/ui';
import {
  type Project,
  createProject,
  deleteProject,
  listProjects,
} from '../lib/api';

export default function Projects() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [desc, setDesc] = useState('');
  const [mutError, setMutError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const r = await listProjects();
    if (!r.ok) {
      setProjects([]);
      setError(r.error);
      return;
    }
    setProjects(r.data.projects);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const list = projects || [];
    const needle = q.trim().toLowerCase();
    if (!needle) return list;
    return list.filter(
      (p) => p.name.toLowerCase().includes(needle) || p.slug.includes(needle)
    );
  }, [projects, q]);

  const create = async () => {
    setMutError(null);
    setBusy(true);
    const r = await createProject({
      name: name.trim(),
      slug: slug.trim(),
      description: desc.trim() || undefined,
    });
    setBusy(false);
    if (!r.ok) {
      setMutError(r.error);
      return;
    }
    setName('');
    setSlug('');
    setDesc('');
    setShowNew(false);
    void load();
  };

  const remove = async (p: Project) => {
    if (
      !confirm(
        `Delete project "${p.name}"? Users, keys and domains go with it. This cannot be undone.`
      )
    )
      return;
    const r = await deleteProject(p.id);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    void load();
  };

  return (
    <div className="min-w-0">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[.18em] text-[#637080]">
            Product portfolio
          </p>
          <h1 className="text-3xl sm:text-4xl font-medium tracking-[-1.5px]">
            Projects
            <span className="ml-3 text-lg text-[#8796a8]">
              {projects?.length ?? '…'}
            </span>
          </h1>
          <p className="mt-3 text-sm text-[#637080]">
            Manage customers, authentication and revenue across your products.
          </p>
        </div>
        <Button
          className="bg-[#314b67]! hover:bg-[#203b57]! rounded-xl! h-11! px-5!"
          onClick={() => {
            setShowNew(true);
            setMutError(null);
          }}
        >
          <Plus className="size-4" />
          Create project
        </Button>
      </div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-y border-[#dfe5eb] py-4">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#637080]" />
          <input
            aria-label="Search projects"
            placeholder="Find a project…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#dfe5eb] bg-white pl-10 pr-4 text-base sm:text-sm outline-none focus:ring-2 focus:ring-[#314b67]/30"
          />
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="flex items-center gap-2 rounded-lg px-3 py-3 text-xs font-medium text-[#4d6075] hover:bg-[#e9eef5]"
        >
          <RefreshCw className="size-3.5" />
          Refresh projects
        </button>
      </div>

      {error && (
        <div className="mb-4">
          <Alert>Could not load projects: {error}</Alert>
        </div>
      )}

      {projects === null ? (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[168px]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Empty
          title={projects.length === 0 ? 'No projects yet' : 'No matches'}
          desc={
            projects.length === 0
              ? 'Create your first project — users, keys, domains and billing live under it.'
              : `Nothing matches "${q}".`
          }
          action={
            projects.length === 0 ? (
              <Button size="sm" onClick={() => setShowNew(true)}>
                <Plus className="size-3.5" /> New project
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((p) => (
            <Card
              key={p.id}
              className="flex flex-col overflow-hidden rounded-2xl! border-[#dfe5eb]! shadow-none! transition-shadow hover:shadow-md!"
            >
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div className="size-9 rounded-xl bg-[#e9eef5] text-[#314b67] flex items-center justify-center text-[13px] font-extrabold ring-1 ring-black/10">
                    {p.name[0]?.toUpperCase()}
                  </div>
                  <Badge tone="mono">{p.userCount ?? '—'} users</Badge>
                </div>
                <CardTitle>{p.name}</CardTitle>
                <CardDesc>
                  <span className="font-mono text-[11px]">{p.slug}</span>
                  {p.description ? ` — ${p.description}` : ''}
                </CardDesc>
              </CardHeader>
              <CardBody className="mt-auto flex gap-2">
                <Link to={`/admin/projects/${p.id}`} className="flex-1">
                  <Button size="sm" className="w-full">
                    Open <ArrowRight className="size-3.5" />
                  </Button>
                </Link>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-[#dc2626]! hover:bg-red-50!"
                  onClick={() => void remove(p)}
                >
                  Delete
                </Button>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={showNew}
        onClose={() => setShowNew(false)}
        title="New project"
        desc="Slug: lowercase letters, numbers and hyphens only."
      >
        <div className="space-y-3.5">
          <div>
            <Label htmlFor="np-name">Name</Label>
            <Input
              id="np-name"
              placeholder="Acme Inc"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="np-slug">Slug</Label>
            <Input
              id="np-slug"
              placeholder="acme"
              value={slug}
              onChange={(e) =>
                setSlug(
                  e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-')
                )
              }
            />
          </div>
          <div>
            <Label htmlFor="np-desc">Description (optional)</Label>
            <Input
              id="np-desc"
              placeholder="Production workspace"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
          </div>
          {mutError && <Alert>{mutError}</Alert>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" size="sm" onClick={() => setShowNew(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={busy || !name.trim() || !slug.trim()}
              onClick={() => void create()}
            >
              {busy ? 'Creating…' : 'Create project'}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
