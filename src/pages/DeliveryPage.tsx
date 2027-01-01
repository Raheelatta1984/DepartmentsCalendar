import React, { useMemo, useState } from 'react';
import { ArrowRight, CalendarPlus, Check, ChevronDown, ChevronRight, Download, FileText, FileUp, GitBranch, Layers, Link2, Network, Pencil, Plus, Search, ShieldCheck, Sparkles, Trash2, Upload, Users } from 'lucide-react';
import { newId, useScopedState, useStore } from '../store';
import type { DeliveryStream, FundingClass, ViewKey, WorkItem, WorkItemImportDefaults, WorkItemImportPreview, WorkItemKind } from '../types';
import { acceptanceCriteriaList, FUNDING_LABELS, IMPORT_TEMPLATE, parseCSV, KIND_LABELS, deliveryDepartments, effortReport, parseImport, previewImport, streamPath, workItemDescendants, workItemPath } from '../lib/delivery';
import { employeeTitle } from '../lib/permissions';
import { DEVOPS_SAMPLE_EPIC_ID } from '../data/delivery-seed';
import { downloadCSV } from '../lib/export';
import { hoursLabel } from '../lib/capitalisation';
import { toISO } from '../lib/dates';
import { Avatar, Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, SectionHeader, Select, StatCard, Tabs, Textarea } from '../components/ui';
import { useToast } from '../components/toast';
import { PmoPanel, isItDepartment } from '../components/PmoPanel';

const PHASES = ['discovery', 'design', 'build', 'test', 'deploy', 'hypercare', 'support', 'training'];
const STATUSES = ['not_started', 'in_progress', 'blocked', 'completed', 'cancelled'];
const label = (s: string) => s.replace(/_/g, ' ');
const kindTone = (kind: WorkItemKind) => kind === 'epic' ? 'purple' : kind === 'feature' ? 'info' : 'neutral';
const fundingTone = (funding: FundingClass) => funding === 'capex' ? 'good' : funding === 'opex' ? 'neutral' : 'warn';

export function DeliveryPage({ onNewActivity, onNavigate }: { onNewActivity: (defaults: Record<string, unknown>) => void; onNavigate: (view: ViewKey) => void }) {
  const state = useScopedState();
  const { scope, upsertStream, deleteStream, upsertWorkItem, linkWorkItems, loadDevopsSample } = useStore();
  const toast = useToast();
  const departments = deliveryDepartments(state);
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? '');
  const activeDepartment = departments.find((d) => d.id === departmentId) ?? departments[0];
  const [tab, setTab] = useState<'backlog' | 'streams' | 'import'>('backlog');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');
  const [funding, setFunding] = useState('all');
  const [expanded, setExpanded] = useState<string[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [linkTarget, setLinkTarget] = useState<string | null>(null);
  const [itemDraft, setItemDraft] = useState<WorkItem | null>(null);
  const [streamDraft, setStreamDraft] = useState<DeliveryStream | null>(null);
  const [error, setError] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const canManage = scope.canManageMaster || state.deliveryStreams.some((s) => s.leadId === scope.user.id && s.departmentId === activeDepartment?.id);
  const streams = state.deliveryStreams.filter((s) => s.departmentId === activeDepartment?.id);
  const items = state.workItems.filter((i) => i.departmentId === activeDepartment?.id);
  const hasSample = state.workItems.some((i) => i.id === DEVOPS_SAMPLE_EPIC_ID);
  const report = useMemo(() => effortReport(state, { start: '2000-01-01', end: '2100-12-31', departmentId: 'all', employeeId: 'all', streamId: 'all', epicId: 'all', featureId: 'all', ticketId: 'all', funding: 'all', approvedOnly: false }), [state]);
  const itemStats = useMemo(() => new Map(state.workItems.map((item) => {
    const ids = workItemDescendants(state.workItems, item.id);
    const lines = report.lines.filter((l) => ids.has(l.workItemId));
    return [item.id, { planned: lines.reduce((n, l) => n + l.plannedHours, 0), logged: lines.reduce((n, l) => n + l.hours, 0), resources: new Set(lines.filter((l) => l.hours > 0).map((l) => l.employeeId)).size }];
  })), [state.workItems, report.lines]);
  const filtered = items.filter((i) => (kind === 'all' || i.kind === kind) && (funding === 'all' || i.funding === funding) && (!query || `${i.title} ${i.externalId} ${i.description}`.toLowerCase().includes(query.toLowerCase())));
  const visible = query || kind !== 'all' || funding !== 'all' ? filtered : filtered.filter((i) => !i.parentId || expanded.includes(i.parentId));
  const newItem = (kind: WorkItemKind = 'epic', parentId: string | null = null) => {
    if (!activeDepartment) return;
    const parent = items.find((i) => i.id === parentId);
    const now = new Date().toISOString();
    setError(''); setItemDraft({ id: newId('wi'), kind, title: '', description: '', acceptanceCriteria: '', parentId, departmentId: activeDepartment.id, streamId: parent?.streamId ?? null, projectId: parent?.projectId ?? null, assigneeId: null, funding: parent?.funding ?? 'unclassified', phase: parent?.phase ?? 'discovery', status: 'not_started', priority: 'medium', estimateHours: 0, source: 'manual', externalId: '', externalUrl: '', organization: '', devopsProject: '', createdAt: now, updatedAt: now });
  };
  const exportBacklog = () => downloadCSV([
    ['ID', 'Type', 'Title', 'Parent', 'Description', 'Acceptance criteria', 'Department', 'Stream', 'Project', 'Assignee', 'Funding', 'Phase', 'Status', 'Estimate hours', 'Planned hours', 'Logged hours', 'Azure DevOps ID', 'URL'],
    ...filtered.map((i) => [i.id, i.kind, i.title, items.find((p) => p.id === i.parentId)?.title ?? '', i.description, i.acceptanceCriteria, activeDepartment?.code ?? '', streams.find((s) => s.id === i.streamId)?.name ?? '', state.projects.find((p) => p.id === i.projectId)?.code ?? '', state.employees.find((e) => e.id === i.assigneeId)?.name ?? '', i.funding, i.phase, i.status, i.estimateHours, itemStats.get(i.id)?.planned ?? 0, itemStats.get(i.id)?.logged ?? 0, i.externalId, i.externalUrl]),
  ], 'delivery-backlog.csv');

  return <div>
    <PageHeader eyebrow="Delivery workspace · epic → feature → ticket" title="Connect the backlog to the workday" description="A shared delivery hierarchy for enabled departments. Plan work on the calendar, log actual hours once, and see effort roll up to features, epics, projects and funding." actions={<><Button size="sm" onClick={() => onNavigate('effort-reports')}><Layers className="h-3.5 w-3.5" /> Effort reports</Button>{canManage && !hasSample && activeDepartment ? <Button size="sm" onClick={() => { const sampleError = loadDevopsSample(activeDepartment.id); if (sampleError) toast.push({ tone: 'error', title: 'Sample not loaded', description: sampleError }); else toast.push({ tone: 'success', title: 'Sample DevOps epic loaded', description: 'Epic, features and work items with acceptance criteria. No calendar bookings or actual hours were created.' }); }}><Sparkles className="h-3.5 w-3.5" /> Sample epic</Button> : null}<Button size="sm" variant="primary" disabled={!canManage || !activeDepartment} onClick={() => newItem()}><Plus className="h-3.5 w-3.5" /> New epic</Button></>} />
    {!departments.length ? <Card><EmptyState title="DevOps delivery is not enabled in this calendar scope" description="An administrator can enable it on IT (or another department) in Master setup → Departments. Existing calendar and project data is unchanged." action={<Button onClick={() => onNavigate('admin')} size="sm">Open master setup</Button>} /></Card> : <>
      {/* The PMO tool sits on top of the DevOps delivery tab under the IT department. */}
      {isItDepartment(activeDepartment) ? <PmoPanel departmentId={activeDepartment.id} /> : null}
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Epics" value={items.filter((i) => i.kind === 'epic').length} hint={`${activeDepartment?.name} · owning department`} icon={<GitBranch className="h-4 w-4" />} tone="purple" />
        <StatCard label="Features / tickets" value={`${items.filter((i) => i.kind === 'feature').length} / ${items.filter((i) => i.kind === 'ticket').length}`} hint="Dependent delivery hierarchy" icon={<Layers className="h-4 w-4" />} />
        <StatCard label="Planned effort" value={hoursLabel(report.totals.plannedHours)} hint="Calendar plans · all delivery-linked work" icon={<CalendarPlus className="h-4 w-4" />} tone="good" />
        <StatCard label="Logged effort" value={hoursLabel(report.totals.hours)} hint="Actual timesheet hours · all time" icon={<Users className="h-4 w-4" />} tone="warn" />
      </div>
      <Card className="mb-4"><div className="flex flex-wrap items-end justify-between gap-4">
        <Field label="Department workspace"><Select value={activeDepartment?.id ?? ''} onChange={(e) => { setDepartmentId(e.target.value); setExpanded([]); }}>{departments.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.code}</option>)}</Select></Field>
        <div className="flex flex-wrap items-center gap-2 text-caption text-slate-500"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Tenant-scoped · {streams.length} streams · {state.employees.filter((e) => e.departmentId === activeDepartment?.id).length} resources{activeDepartment?.code === 'RIT' ? ' · includes illustrative demo backlog' : ''}</div>
      </div></Card>
      <div className="mb-4"><Tabs tabs={[{ id: 'backlog', label: 'Backlog hierarchy' }, { id: 'streams', label: 'Streams & leads' }, { id: 'import', label: 'Import & integration' }]} value={tab} onChange={setTab} /></div>
      {tab === 'backlog' ? <Card padded={false}>
        <div className="space-y-4 p-4">
          <SectionHeader title="Epic → feature → ticket" subtitle="Expand a parent to see its children. Estimates are backlog estimates; planned and logged hours come from calendar activities." action={<div className="flex flex-wrap gap-2"><Button size="sm" disabled={!canManage} onClick={() => setLinkTarget('')}><Link2 className="h-3.5 w-3.5" /> Link work items</Button><Button size="sm" onClick={exportBacklog}><Download className="h-3.5 w-3.5" /> Export</Button></div>} />
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Search"><div className="relative"><Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" /><Input className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Title, ID, keyword…" /></div></Field>
            <Field label="Level"><Select value={kind} onChange={(e) => setKind(e.target.value)}><option value="all">All levels</option>{Object.entries(KIND_LABELS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Select></Field>
            <Field label="Funding"><Select value={funding} onChange={(e) => setFunding(e.target.value)}><option value="all">All funding</option>{Object.entries(FUNDING_LABELS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Select></Field>
            <div className="flex items-end"><Button size="sm" onClick={() => setExpanded(expanded.length ? [] : items.map((i) => i.id))}>{expanded.length ? 'Collapse all' : 'Expand all'}</Button></div>
          </div>
        </div>
        {!visible.length ? <div className="p-4"><EmptyState title="No backlog items yet" description="Create an epic, then add features and tickets, or import your Azure DevOps index." action={canManage ? <Button size="sm" onClick={() => setImportOpen(true)}><Upload className="h-3.5 w-3.5" /> Import backlog</Button> : undefined} /></div> : <div className="overflow-x-auto"><table className="w-full min-w-[1080px] text-left text-caption"><thead><tr className="border-y border-slate-100 bg-slate-50 text-caption uppercase tracking-wide text-slate-500">{['Work item', 'Stream / assignee', 'Funding / project', 'Status', 'Estimate', 'Planned', 'Logged', 'Actions'].map((h) => <th key={h} className="px-4 py-4 font-semibold first:pl-4">{h}</th>)}</tr></thead><tbody>
          {visible.map((item) => { const children = items.filter((i) => i.parentId === item.id); const stats = itemStats.get(item.id); const depth = workItemPath(items, item.id).length - 1; const criteria = acceptanceCriteriaList(item.acceptanceCriteria); const links = items.filter((i) => i.parentId === item.id); const ancestors = workItemPath(items, item.parentId).filter((i) => i.id !== item.id); return <React.Fragment key={item.id}><tr className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="max-w-[360px] py-4 pl-4 pr-4"><div className="flex items-start gap-2" style={{ paddingLeft: Math.min(depth, 2) * 18 }}>
              {children.length ? <button className="mt-0.5 text-slate-400" aria-label={`${expanded.includes(item.id) ? 'Collapse' : 'Expand'} ${item.title}`} onClick={() => setExpanded((prev) => prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id])}>{expanded.includes(item.id) ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</button> : <span className="w-4" />}
              <div><div className="mb-1 flex flex-wrap items-center gap-2"><Badge tone={kindTone(item.kind)}>{item.kind}</Badge>{item.externalId ? <span className="font-mono text-caption text-slate-400">#{item.externalId}</span> : null}{children.length ? <span className="text-caption text-slate-400">{children.length} children</span> : null}{criteria.length ? <span className="text-caption text-emerald-700">{criteria.length} AC</span> : null}<button aria-label={`View details for ${item.title}`} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700" onClick={() => setDetailId(detailId === item.id ? null : item.id)}><FileText className="h-3 w-3" /></button></div><button className="text-left font-semibold text-slate-800 hover:text-brand-700" onClick={() => { setError(''); setItemDraft(item); }}>{item.title}</button>{ancestors.length ? <div className="mt-1 text-caption text-slate-400">Linked to {ancestors.map((a) => `${a.kind} · ${a.title}`).join(' › ')}</div> : null}</div>
            </div></td>
            <td className="px-4 py-4"><div className="text-caption text-slate-600">{streams.find((s) => s.id === item.streamId)?.name ?? 'Unassigned stream'}</div><div className="mt-1 text-caption text-slate-400">{state.employees.find((e) => e.id === item.assigneeId)?.name ?? 'Unassigned'} · {stats?.resources ?? 0} contributing</div></td>
            <td className="px-4 py-4"><Badge tone={fundingTone(item.funding)}>{FUNDING_LABELS[item.funding]}</Badge><div className="mt-1 text-caption text-slate-400">{state.projects.find((p) => p.id === item.projectId)?.code ?? 'No project'}</div></td>
            <td className="px-4 py-4"><Badge tone={item.status === 'blocked' ? 'danger' : item.status === 'completed' ? 'good' : 'info'}>{label(item.status)}</Badge></td>
            <td className="px-4 py-4 tabular-nums text-slate-500">{hoursLabel(item.estimateHours)}</td><td className="px-4 py-4 tabular-nums text-slate-700">{hoursLabel(stats?.planned ?? 0)}</td><td className="px-4 py-4 font-semibold tabular-nums text-slate-800">{hoursLabel(stats?.logged ?? 0)}</td>
            <td className="px-4 py-4"><div className="flex gap-1"><Button size="sm" onClick={() => onNewActivity({ workItemId: item.id, title: item.title, description: item.description, ...(item.assigneeId ? { assigneeId: item.assigneeId, departmentId: state.employees.find((e) => e.id === item.assigneeId)?.departmentId, entityId: state.employees.find((e) => e.id === item.assigneeId)?.entityId } : {}) })}><CalendarPlus className="h-3 w-3" /> Plan</Button>{canManage && item.kind !== 'ticket' ? <button aria-label={`Link work items to ${item.title}`} className="rounded p-2 text-slate-400 hover:bg-slate-100" onClick={() => { setError(''); setLinkTarget(item.id); }}><Link2 className="h-3.5 w-3.5" /></button> : null}{canManage ? <button aria-label={`Edit ${item.title}`} className="rounded p-2 text-slate-400 hover:bg-slate-100" onClick={() => { setError(''); setItemDraft(item); }}><Pencil className="h-3.5 w-3.5" /></button> : null}</div></td>
          </tr>
            {detailId === item.id ? <tr className="border-b border-slate-100 bg-slate-50/60"><td colSpan={8} className="px-4 py-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div><h4 className="text-caption font-semibold uppercase tracking-wide text-slate-500">Description</h4><p className="mt-1 whitespace-pre-line text-caption leading-relaxed text-slate-600">{item.description || 'No description yet. Open the item to add one.'}</p></div>
                <div><h4 className="text-caption font-semibold uppercase tracking-wide text-slate-500">Acceptance criteria</h4>{criteria.length ? <ul className="mt-1 space-y-1">{criteria.map((criterion) => <li key={criterion} className="flex gap-2 text-caption text-slate-600"><Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />{criterion}</li>)}</ul> : <p className="mt-1 text-caption text-slate-400">No acceptance criteria yet. Open the item to add one per line.</p>}</div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-caption text-slate-500">
                <span className="font-semibold uppercase tracking-wide text-slate-400">Hierarchy</span>
                {ancestors.length ? ancestors.map((a) => <span key={a.id} className="flex items-center gap-1"><Badge tone={kindTone(a.kind)}>{a.kind}</Badge>{a.title}<ArrowRight className="h-3 w-3 text-slate-300" /></span>) : <span>Top level</span>}
                <Badge tone={kindTone(item.kind)}>{item.kind}</Badge><span className="font-medium text-slate-700">{item.title}</span>
              </div>
              {links.length ? <div className="mt-2 flex flex-wrap items-center gap-2 text-caption text-slate-500"><span className="font-semibold uppercase tracking-wide text-slate-400">Linked items</span>{links.map((child) => <span key={child.id} className="rounded-full bg-white px-2 py-0.5 text-slate-600 ring-1 ring-slate-200">{child.kind} · {child.title}</span>)}</div> : null}
            </td></tr> : null}
          </React.Fragment>; })}
        </tbody></table></div>}
        {canManage && activeDepartment ? <div className="flex flex-wrap gap-2 border-t border-slate-100 p-4"><Button size="sm" onClick={() => newItem('epic')}><Plus className="h-3 w-3" /> Epic</Button><Button size="sm" disabled={!items.some((i) => i.kind === 'epic')} onClick={() => newItem('feature', items.find((i) => i.kind === 'epic')?.id ?? null)}>Add feature</Button><Button size="sm" disabled={!items.some((i) => i.kind === 'feature')} onClick={() => newItem('ticket', items.find((i) => i.kind === 'feature')?.id ?? null)}>Add ticket</Button><Button size="sm" variant="subtle" onClick={() => setImportOpen(true)}><Upload className="h-3 w-3" /> Import / link</Button></div> : null}
      </Card> : null}
      {tab === 'streams' ? <Card>
        <SectionHeader title="Department streams" subtitle="Nested teams with an accountable lead. A resource keeps their home department; contributing effort is attributed to that department in reports." action={scope.canManageMaster ? <Button size="sm" variant="primary" onClick={() => { setError(''); setStreamDraft({ id: newId('stream'), departmentId: activeDepartment!.id, parentId: null, name: '', code: '', leadId: null, color: '#6366f1' }); }}><Plus className="h-3.5 w-3.5" /> Add stream</Button> : undefined} />
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{streams.map((stream) => { const lead = state.employees.find((e) => e.id === stream.leadId); const members = state.employees.filter((e) => e.streamId === stream.id || e.supportingStreamIds?.includes(stream.id)); return <div key={stream.id} className="rounded-xl border border-slate-200 p-4" style={{ borderLeft: `3px solid ${stream.color}` }}>
          <div className="flex items-start justify-between gap-2"><div><div className="text-caption text-slate-400">{streamPath(streams, stream.id).map((s) => s.name).join(' / ')}</div><h3 className="mt-1 text-body font-semibold text-slate-800">{stream.name}</h3><span className="font-mono text-caption text-slate-400">{stream.code}</span></div>{scope.canManageMaster ? <div className="flex"><button aria-label={`Edit ${stream.name}`} onClick={() => { setError(''); setStreamDraft(stream); }} className="p-1 text-slate-400"><Pencil className="h-3.5 w-3.5" /></button><button aria-label={`Delete ${stream.name}`} onClick={() => { const error = deleteStream(stream.id); if (error) toast.push({ tone: 'error', title: 'Stream is still in use', description: error }); }} className="p-1 text-slate-400 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button></div> : null}</div>
          <div className="mt-4 flex items-center gap-2">{lead ? <Avatar name={lead.name} color={lead.avatarColor} size={28} /> : <Users className="h-5 w-5 text-slate-300" />}<div><div className="text-caption font-medium text-slate-700">{lead?.name ?? 'No lead assigned'}</div><div className="text-caption text-slate-400">{lead ? employeeTitle(lead) : 'Stream lead'} · {members.length} resources</div></div></div>
          <div className="mt-4 text-caption text-slate-500">{items.filter((i) => i.streamId === stream.id).length} owned backlog items · {streams.filter((s) => s.parentId === stream.id).length} sub-streams</div>
        </div>; })}</div>
        {!streams.length ? <EmptyState title="No streams configured" description="Add Architecture, Solution Architecture, D365, Data, or any future team. Nested streams are supported." /> : null}
        <p className="mt-4 rounded-lg bg-slate-50 p-4 text-caption text-slate-500">Assign a resource’s home stream in Master setup → Employees. Department heads configure streams; stream leads can maintain their department’s backlog. These are pilot persona controls, not server-enforced authorization.</p>
      </Card> : null}
      {tab === 'import' ? <div className="grid gap-4 lg:grid-cols-2">
        <Card><SectionHeader title="One-time import, repeatable updates" subtitle="CSV or JSON · up to 500 rows / 512 KB per batch" /><div className="mt-4 space-y-4 text-caption leading-relaxed text-slate-600"><p>Export an Azure DevOps flat query with ID, Work Item Type, Title and Parent, then add your project, stream, assignee and funding mappings. Or use the canonical template below.</p><p>Parents can appear in any order. Every row is validated before anything is saved. Re-importing the same organization/project/ID updates the existing item instead of duplicating it.</p><div className="flex flex-wrap gap-2"><Button size="sm" variant="primary" disabled={!scope.canManageMaster} onClick={() => setImportOpen(true)}><FileUp className="h-3.5 w-3.5" /> Upload & preview</Button><Button size="sm" onClick={() => downloadCSV(parseCSV(IMPORT_TEMPLATE), 'devops-import-template.csv')}><Download className="h-3.5 w-3.5" /> Template</Button></div></div></Card>
        <Card><SectionHeader title="Azure DevOps link lookup" subtitle="Read-only metadata fetch through the server" /><div className="mt-4 space-y-4 text-caption leading-relaxed text-slate-600"><p>Paste a work-item URL to retrieve its title, type, state, estimate and parent chain. Review the rows before importing. No work item is written back to Azure DevOps.</p><p>Requires shared workspace sign-in and the server-only <code>AZURE_DEVOPS_PAT</code> setting. Tokens never enter the workspace snapshot or browser storage. In demo mode, use upload or manual entry.</p><Button size="sm" disabled={!scope.canManageMaster} onClick={() => setImportOpen(true)}><Link2 className="h-3.5 w-3.5" /> Open link lookup</Button></div></Card>
        <Card className="lg:col-span-2"><SectionHeader title="Import history" subtitle="Successful batches only · no credentials or uploaded file contents retained" />{state.devopsImports.length ? <div className="mt-4 space-y-2">{state.devopsImports.slice(0, 10).map((batch) => <div key={batch.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-4 py-2 text-caption"><span className="font-medium text-slate-700">{batch.filename}</span><span className="text-slate-500">{batch.created} created · {batch.updated} updated · {batch.unchanged} unchanged · {new Date(batch.at).toLocaleString()}</span></div>)}</div> : <p className="mt-4 text-caption text-slate-400">No imports yet.</p>}</Card>
      </div> : null}
    </>}
    <Modal open={!!itemDraft} onClose={() => setItemDraft(null)} title={itemDraft && items.some((i) => i.id === itemDraft.id) ? 'Edit delivery work item' : 'Create delivery work item'} subtitle="The hierarchy owns the context. Calendar activities own planned hours; timesheets own actual hours." width="max-w-2xl" footer={<><Button size="sm" onClick={() => setItemDraft(null)}>Cancel</Button><Button size="sm" variant="primary" onClick={() => { if (!itemDraft) return; const error = upsertWorkItem(itemDraft); if (error) setError(error); else { setItemDraft(null); toast.push({ tone: 'success', title: 'Work item saved' }); } }}><Check className="h-3.5 w-3.5" /> Save work item</Button></>}>
      {itemDraft ? <div className="space-y-4">{error ? <div className="rounded-lg bg-rose-50 p-4 text-caption text-rose-700">{error}</div> : null}<div className="grid gap-4 sm:grid-cols-2"><Field label="Title"><Input value={itemDraft.title} onChange={(e) => setItemDraft({ ...itemDraft, title: e.target.value })} /></Field><Field label="Level"><Select value={itemDraft.kind} onChange={(e) => setItemDraft({ ...itemDraft, kind: e.target.value as WorkItemKind, parentId: null })}>{Object.entries(KIND_LABELS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Select></Field></div>
        {itemDraft.kind !== 'epic' ? <Field label={`Parent ${itemDraft.kind === 'feature' ? 'epic' : 'feature'}`}><Select value={itemDraft.parentId ?? ''} onChange={(e) => { const parent = items.find((i) => i.id === e.target.value); setItemDraft({ ...itemDraft, parentId: e.target.value || null, projectId: parent?.projectId ?? null, funding: parent?.funding ?? 'unclassified', streamId: parent?.streamId ?? null }); }}><option value="">Select parent…</option>{items.filter((i) => i.kind === (itemDraft.kind === 'feature' ? 'epic' : 'feature')).map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}</Select></Field> : null}
        <Field label="Description"><Textarea rows={3} value={itemDraft.description} onChange={(e) => setItemDraft({ ...itemDraft, description: e.target.value })} /></Field>
        <Field label="Acceptance criteria" hint="One criterion per line. Shown as a checklist in the work-item details."><Textarea rows={4} value={itemDraft.acceptanceCriteria} onChange={(e) => setItemDraft({ ...itemDraft, acceptanceCriteria: e.target.value })} placeholder={`The outcome the work must demonstrate\nAnother measurable, testable outcome`} /></Field>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Owning stream"><Select value={itemDraft.streamId ?? ''} onChange={(e) => setItemDraft({ ...itemDraft, streamId: e.target.value || null })}><option value="">Unassigned</option>{streams.map((s) => <option key={s.id} value={s.id}>{streamPath(streams, s.id).map((x) => x.name).join(' / ')}</option>)}</Select></Field><Field label="Assignee"><Select value={itemDraft.assigneeId ?? ''} onChange={(e) => setItemDraft({ ...itemDraft, assigneeId: e.target.value || null })}><option value="">Unassigned</option>{state.employees.filter((e) => e.status !== 'inactive').map((e) => <option key={e.id} value={e.id}>{e.name} · {state.departments.find((d) => d.id === e.departmentId)?.code}</option>)}</Select></Field></div>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Project / WBS"><Select value={itemDraft.projectId ?? ''} onChange={(e) => setItemDraft({ ...itemDraft, projectId: e.target.value || null })}><option value="">No project</option>{state.projects.filter((p) => p.departmentId === itemDraft.departmentId).map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name} ({p.portfolio})</option>)}</Select></Field><Field label="Funding classification"><Select value={itemDraft.funding} onChange={(e) => setItemDraft({ ...itemDraft, funding: e.target.value as FundingClass })}>{Object.entries(FUNDING_LABELS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Select></Field></div>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Delivery phase"><Select value={itemDraft.phase} onChange={(e) => setItemDraft({ ...itemDraft, phase: e.target.value as WorkItem['phase'] })}>{PHASES.map((p) => <option key={p} value={p}>{label(p)}</option>)}</Select></Field><Field label="Status"><Select value={itemDraft.status} onChange={(e) => setItemDraft({ ...itemDraft, status: e.target.value as WorkItem['status'] })}>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select></Field></div>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Backlog estimate (hours)"><Input type="number" min={0} step={0.5} value={itemDraft.estimateHours} onChange={(e) => setItemDraft({ ...itemDraft, estimateHours: Number(e.target.value) })} /></Field><Field label="Azure DevOps ID"><Input value={itemDraft.externalId} onChange={(e) => setItemDraft({ ...itemDraft, externalId: e.target.value })} placeholder="Optional for manual items" /></Field></div>
        <Field label="Azure DevOps URL"><Input value={itemDraft.externalUrl} onChange={(e) => setItemDraft({ ...itemDraft, externalUrl: e.target.value })} placeholder="https://dev.azure.com/org/project/_workitems/edit/123" /></Field>
        <p className="rounded-lg bg-amber-50 p-4 text-caption text-amber-800">A capex tag requires a capital project. Eligible hours still depend on phase, project capitalisation window and rate. Parent and child project/funding must agree.</p>
      </div> : null}
    </Modal>
    <Modal open={!!streamDraft} onClose={() => setStreamDraft(null)} title="Configure delivery stream" width="max-w-lg" footer={<><Button size="sm" onClick={() => setStreamDraft(null)}>Cancel</Button><Button size="sm" variant="primary" onClick={() => { if (!streamDraft) return; const error = upsertStream(streamDraft); if (error) setError(error); else { setStreamDraft(null); toast.push({ tone: 'success', title: 'Stream saved' }); } }}><Check className="h-3.5 w-3.5" /> Save stream</Button></>}>
      {streamDraft ? <div className="space-y-4">{error ? <div className="rounded-lg bg-rose-50 p-4 text-caption text-rose-700">{error}</div> : null}<Field label="Name"><Input value={streamDraft.name} onChange={(e) => setStreamDraft({ ...streamDraft, name: e.target.value })} /></Field><Field label="Unique code"><Input value={streamDraft.code} onChange={(e) => setStreamDraft({ ...streamDraft, code: e.target.value.toUpperCase() })} /></Field><Field label="Parent stream"><Select value={streamDraft.parentId ?? ''} onChange={(e) => setStreamDraft({ ...streamDraft, parentId: e.target.value || null })}><option value="">Top-level stream</option>{streams.filter((s) => s.id !== streamDraft.id).map((s) => <option key={s.id} value={s.id}>{streamPath(streams, s.id).map((x) => x.name).join(' / ')}</option>)}</Select></Field><Field label="Accountable lead"><Select value={streamDraft.leadId ?? ''} onChange={(e) => setStreamDraft({ ...streamDraft, leadId: e.target.value || null })}><option value="">Unassigned</option>{state.employees.filter((e) => e.departmentId === streamDraft.departmentId).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select></Field></div> : null}
    </Modal>
    {activeDepartment ? <ImportModal open={importOpen} onClose={() => setImportOpen(false)} departmentId={activeDepartment.id} /> : null}
    {activeDepartment && linkTarget !== null ? <LinkWorkItemsModal key={`link-${linkTarget}`} initialParentId={linkTarget} departmentId={activeDepartment.id} onClose={() => setLinkTarget(null)} /> : null}
  </div>;
}

function LinkWorkItemsModal({ initialParentId, departmentId, onClose }: { initialParentId: string; departmentId: string; onClose: () => void }) {
  const state = useScopedState();
  const { linkWorkItems } = useStore();
  const toast = useToast();
  const items = state.workItems.filter((i) => i.departmentId === departmentId);
  const parents = items.filter((i) => i.kind !== 'ticket');
  const [parentId, setParentId] = useState(initialParentId);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState('');
  const parent = items.find((i) => i.id === parentId);
  const expected: WorkItemKind | null = parent ? (parent.kind === 'epic' ? 'feature' : 'ticket') : null;
  const candidates = parent && expected
    ? items.filter((i) => i.kind === expected && i.id !== parent.id && i.parentId !== parent.id && !workItemDescendants(items, i.id).has(parent.id))
    : [];
  const toggle = (id: string) => setSelected((prev) => prev.includes(id) ? prev.filter((row) => row !== id) : [...prev, id]);
  const submit = () => {
    const result = linkWorkItems(parentId, selected);
    if (result) { setError(result); return; }
    toast.push({ tone: 'success', title: 'Work items linked', description: `${selected.length} ${expected ?? 'work item'}${selected.length === 1 ? '' : 's'} linked to ${parent?.title}.` });
    onClose();
  };
  return <Modal open onClose={onClose} title="Link work items" subtitle="Choose the epic or feature that owns the work, then link existing items. Project and funding follow the parent so the hierarchy stays valid." width="max-w-2xl" footer={<><Button size="sm" onClick={onClose}>Cancel</Button><Button size="sm" variant="primary" disabled={!parent || !selected.length} onClick={submit}><Link2 className="h-3.5 w-3.5" /> Link {selected.length || ''} work item{selected.length === 1 ? '' : 's'}</Button></>}>
    <div className="space-y-4">
      {error ? <div className="rounded-lg bg-rose-50 p-4 text-caption text-rose-700">{error}</div> : null}
      <Field label="Parent epic or feature"><Select value={parentId} onChange={(e) => { setParentId(e.target.value); setSelected([]); setError(''); }}><option value="">Select parent…</option>{parents.map((i) => <option key={i.id} value={i.id}>{i.kind === 'epic' ? 'Epic' : 'Feature'} · {i.title}</option>)}</Select></Field>
      {parent ? <div className="rounded-lg bg-slate-50 p-4 text-caption text-slate-600"><div className="flex flex-wrap items-center gap-2"><Badge tone={kindTone(parent.kind)}>{parent.kind}</Badge><span className="font-semibold text-slate-800">{parent.title}</span><Badge tone={fundingTone(parent.funding)}>{FUNDING_LABELS[parent.funding]}</Badge><span>{state.projects.find((p) => p.id === parent.projectId)?.code ?? 'No project'}</span></div><p className="mt-1 text-slate-500">Linking sets the child’s parent, project and funding to this item. Existing children of a linked feature move with it.</p></div> : null}
      {parent ? (candidates.length ? <div className="max-h-72 overflow-auto rounded-lg border border-slate-200"><table className="w-full text-left text-caption"><thead className="sticky top-0 bg-slate-50"><tr>{['', 'Work item', 'Current parent', 'Criteria'].map((h) => <th key={h} className="px-4 py-2 font-semibold text-slate-500">{h}</th>)}</tr></thead><tbody>{candidates.map((i) => <tr key={i.id} className="border-t border-slate-100"><td className="px-4 py-2"><input type="checkbox" aria-label={`Link ${i.title}`} checked={selected.includes(i.id)} onChange={() => toggle(i.id)} /></td><td className="px-4 py-2"><div className="flex items-center gap-2"><Badge tone={kindTone(i.kind)}>{i.kind}</Badge><span className="font-medium text-slate-700">{i.title}</span></div></td><td className="px-4 py-2 text-slate-500">{items.find((p) => p.id === i.parentId)?.title ?? 'Not linked'}</td><td className="px-4 py-2 text-slate-500">{acceptanceCriteriaList(i.acceptanceCriteria).length || '—'}</td></tr>)}</tbody></table></div> : <EmptyState title={`No unlinked ${expected ?? 'work items'} available`} description={`Create a ${expected ?? 'work item'} first, or unlink one from its current parent by editing it.`} />) : null}
      <p className="rounded-lg bg-amber-50 p-4 text-caption text-amber-800">Linking changes backlog structure only. Calendar plans and logged timesheet hours are untouched.</p>
    </div>
  </Modal>;
}

function ImportModal({ open, onClose, departmentId }: { open: boolean; onClose: () => void; departmentId: string }) {
  const state = useScopedState();
  const { importWorkItems, workspace } = useStore();
  const toast = useToast();
  const [source, setSource] = useState<'file' | 'link'>('file');
  const [text, setText] = useState('');
  const [filename, setFilename] = useState('');
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<WorkItemImportPreview | null>(null);
  const [error, setError] = useState('');
  const [defaults, setDefaults] = useState<WorkItemImportDefaults>({ departmentId, projectId: '', streamId: '', organization: '', devopsProject: '', funding: 'unclassified' });
  const parse = (content = text, fileFormat = format, name = filename) => {
    setError('');
    try { const rows = parseImport(content, fileFormat); setPreview(previewImport(state, rows, { ...defaults, departmentId })); setFilename(name || 'pasted-import.csv'); }
    catch (e) { setPreview(null); setError(e instanceof Error ? e.message : 'Could not read the file.'); }
  };
  const lookup = async () => {
    setBusy(true); setError(''); setPreview(null);
    try {
      const response = await fetch('/api/devops', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }), signal: AbortSignal.timeout(25000) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Azure DevOps lookup failed.');
      const content = JSON.stringify(data.items); setText(content); setFormat('json'); parse(content, 'json', `azure-devops-${data.items.at(-1)?.externalId ?? 'link'}.json`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Lookup failed. Use CSV/JSON upload instead.'); }
    finally { setBusy(false); }
  };
  return <Modal open={open} onClose={onClose} title="Import delivery backlog" subtitle="Preview is all-or-nothing. Nothing is saved until you confirm." width="max-w-4xl" footer={<><Button size="sm" onClick={onClose}>Cancel</Button><Button size="sm" variant="primary" disabled={!preview || preview.errors.length > 0 || !preview.items.length || busy} onClick={() => { if (!preview) return; const error = importWorkItems(preview, filename); if (error) setError(error); else { toast.push({ tone: 'success', title: 'Backlog imported', description: `${preview.created} created, ${preview.updated} updated, ${preview.unchanged} unchanged.` }); setPreview(null); setText(''); onClose(); } }}><Check className="h-3.5 w-3.5" /> Confirm import{preview ? ` · ${preview.items.length} items` : ''}</Button></>}>
    <div className="space-y-4"><Tabs tabs={[{ id: 'file', label: 'CSV / JSON upload' }, { id: 'link', label: 'Azure DevOps link' }]} value={source} onChange={(v) => { setSource(v); setPreview(null); setError(''); }} />
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Default project / WBS"><Select value={defaults.projectId} onChange={(e) => { setDefaults({ ...defaults, projectId: e.target.value }); setPreview(null); }}><option value="">Use row mapping / no project</option>{state.projects.filter((p) => p.departmentId === departmentId).map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</Select></Field><Field label="Default stream"><Select value={defaults.streamId} onChange={(e) => { setDefaults({ ...defaults, streamId: e.target.value }); setPreview(null); }}><option value="">Use row mapping / unassigned</option>{state.deliveryStreams.filter((s) => s.departmentId === departmentId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field></div>
      <Field label="Default funding for new items" hint="Blank row values keep existing local classifications on re-import"><Select value={defaults.funding ?? 'unclassified'} onChange={(e) => { setDefaults({ ...defaults, funding: e.target.value as FundingClass }); setPreview(null); }}><option value="unclassified">Unclassified — review later</option><option value="capex">Capex — requires a capital project</option><option value="opex">Opex</option></Select></Field>
      {source === 'file' ? <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-6"><label className="flex cursor-pointer flex-col items-center gap-2 text-center"><FileUp className="h-7 w-7 text-brand-500" /><span className="text-body font-semibold text-slate-700">Choose a CSV or JSON index</span><span className="text-caption text-slate-400">500 rows maximum · 512 KB maximum · UTF-8</span><input type="file" accept=".csv,.json,text/csv,application/json" className="mt-2 max-w-full text-caption" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 512 * 1024) { setError('File exceeds 512 KB.'); return; } const content = await file.text(); const nextFormat = file.name.toLowerCase().endsWith('.json') ? 'json' : 'csv'; setText(content); setFormat(nextFormat); setFilename(file.name); parse(content, nextFormat, file.name); }} /></label></div> : <div className="space-y-4"><Field label="Work item URL"><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://dev.azure.com/org/project/_workitems/edit/123" /></Field><div className="flex items-center gap-4"><Button size="sm" variant="primary" disabled={!url || busy || workspace.mode !== 'shared'} onClick={lookup}><Link2 className="h-3.5 w-3.5" /> {busy ? 'Fetching…' : 'Fetch metadata'}</Button><span className="text-caption text-slate-500">{workspace.mode === 'shared' ? 'Read-only · server credentials · review before import' : 'Demo mode: use CSV/JSON upload or manual entry. Link lookup requires shared sign-in.'}</span></div></div>}
      {error ? <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-caption text-rose-700">{error}</div> : null}
      {preview ? <div className="space-y-4"><div className="flex flex-wrap gap-2"><Badge tone="good">{preview.created} new</Badge><Badge tone="info">{preview.updated} updates</Badge><Badge tone="neutral">{preview.unchanged} unchanged</Badge><Badge tone={preview.errors.length ? 'danger' : 'good'}>{preview.errors.length} errors</Badge></div>{preview.errors.length ? <ul className="max-h-48 space-y-1 overflow-auto rounded-lg bg-rose-50 p-4 text-caption text-rose-700">{preview.errors.map((e, i) => <li key={i}>{e}</li>)}</ul> : <div className="max-h-64 overflow-auto rounded-lg border border-slate-200"><table className="w-full text-left text-caption"><thead className="bg-slate-50"><tr>{['ID', 'Type', 'Title', 'Parent ID', 'Acceptance criteria', 'Funding', 'Estimate'].map((h) => <th key={h} className="px-4 py-2">{h}</th>)}</tr></thead><tbody>{preview.items.map((i) => <tr key={i.id} className="border-t border-slate-100"><td className="px-4 py-2">{i.externalId}</td><td className="px-4 py-2">{i.kind}</td><td className="px-4 py-2">{i.title}</td><td className="px-4 py-2">{preview.items.find((p) => p.id === i.parentId)?.externalId ?? '—'}</td><td className="px-4 py-2">{acceptanceCriteriaList(i.acceptanceCriteria).length || '—'}</td><td className="px-4 py-2">{i.funding}</td><td className="px-4 py-2">{i.estimateHours}h</td></tr>)}</tbody></table></div>}{preview.warnings.map((w) => <p key={w} className="text-caption text-amber-700">{w}</p>)}</div> : null}
      <details className="text-caption text-slate-500"><summary className="cursor-pointer font-medium">Paste / inspect data</summary><Textarea className="mt-2 min-h-[120px] font-mono text-caption" value={text} onChange={(e) => { setText(e.target.value); setPreview(null); }} placeholder="Paste CSV or JSON here" /><div className="mt-2 flex gap-2"><Select value={format} onChange={(e) => setFormat(e.target.value as 'csv' | 'json')}><option value="csv">CSV</option><option value="json">JSON</option></Select><Button size="sm" disabled={!text} onClick={() => parse()}>Validate preview</Button></div></details>
    </div>
  </Modal>;
}
