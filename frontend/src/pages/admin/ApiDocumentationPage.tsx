import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Check, ChevronDown, ChevronRight, Copy, Lock, Search, Shield } from 'lucide-react';
import axios from 'axios';
import { AppShell } from '../../components/layout/AppShell';
import { CardSkeleton, ErrorState } from '../../components/common/Feedback';
import { getApiBaseUrl } from '../../services/api';

interface OpenApiSpec {
  info?: { title?: string; version?: string; description?: string };
  paths: Record<string, Record<string, {
    summary?: string;
    description?: string;
    tags?: string[];
    security?: unknown[];
    parameters?: Array<{ name: string; in: string; required?: boolean; description?: string; schema?: { type?: string } }>;
    requestBody?: { required?: boolean; content?: Record<string, { schema?: { $ref?: string } }> };
    responses?: Record<string, { description?: string; content?: Record<string, { schema?: { $ref?: string; type?: string } }> }>;
  }>>;
  components?: {
    schemas?: Record<string, { properties?: Record<string, { type?: string; title?: string }>; required?: string[] }>;
  };
}

const METHOD_BADGE: Record<string, string> = {
  GET: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  POST: 'bg-blue-50 text-blue-700 border-blue-200',
  PUT: 'bg-amber-50 text-amber-700 border-amber-200',
  PATCH: 'bg-purple-50 text-purple-700 border-purple-200',
  DELETE: 'bg-red-50 text-red-700 border-red-200',
};

const TAG_MODULE_MAP: Record<string, string> = {
  Authentication: 'Authentication & Profile',
  'Audit Logs': 'Administrator & Audit Logs',
  Trainers: 'Trainer Management',
  Learners: 'Learner Management',
  'Batches & Courses': 'Courses & Batches',
  Assignments: 'Batch Assignments',
  Attendance: 'Attendance',
  'Leave Management': 'Leave Management',
  Reports: 'Reports',
  Notifications: 'Notifications',
  Settings: 'Settings',
  Dashboards: 'Dashboards',
  Holidays: 'Holidays & Calendar',
  Health: 'System Health',
};

function inferRole(pathStr: string, method: string): string {
  if (
    pathStr.includes('/auth/login') ||
    pathStr.includes('/auth/demo-login') ||
    pathStr.includes('/auth/firebase') ||
    pathStr.includes('/auth/forgot') ||
    pathStr.includes('/auth/reset') ||
    pathStr.includes('/auth/refresh') ||
    pathStr.includes('/oauth/') ||
    pathStr === '/api/v1/health'
  ) {
    return 'Public';
  }
  if (
    pathStr.includes('/auth/me') ||
    pathStr.includes('/auth/change-password') ||
    pathStr.includes('/auth/logout') ||
    pathStr.includes('/notifications') ||
    pathStr.includes('/settings/user-preferences')
  ) {
    return 'Administrator, Trainer, Learner';
  }
  if (
    pathStr.includes('/dashboard/admin') ||
    pathStr.includes('/audit-logs') ||
    pathStr.includes('/settings') ||
    pathStr.includes('/assignments') ||
    pathStr.includes('/courses') ||
    pathStr.includes('/trainers') ||
    (pathStr.includes('/holidays') && method !== 'GET')
  ) {
    return 'Administrator';
  }
  if (pathStr.includes('/dashboard/trainer')) return 'Trainer';
  if (
    pathStr.includes('/dashboard/learner') ||
    (pathStr === '/api/v1/leaves' && method === 'POST') ||
    pathStr.includes('/cancel')
  ) {
    return 'Learner';
  }
  if (
    pathStr.includes('/approve') ||
    pathStr.includes('/reject') ||
    pathStr.includes('/attendance/submit') ||
    pathStr.includes('/attendance/eligible-learners') ||
    pathStr.includes('/correct')
  ) {
    return 'Administrator, Trainer';
  }
  return 'Administrator, Trainer, Learner (Scoped)';
}

function extractSchemaName(ref?: string): string | null {
  if (!ref) return null;
  const parts = ref.split('/');
  return parts[parts.length - 1] || null;
}

export const ApiDocumentationPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const { data: spec, isLoading, isError, refetch } = useQuery({
    queryKey: ['openapi-spec'],
    queryFn: async () => {
      const base = getApiBaseUrl();
      const openApiUrl = /^https?:\/\//i.test(base)
        ? new URL('/openapi.json', base).toString()
        : '/openapi.json';
      return (await axios.get<OpenApiSpec>(openApiUrl)).data;
    },
  });

  const handleCopy = (e: React.MouseEvent, key: string, text: string) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  };

  const grouped = useMemo(() => {
    if (!spec?.paths) return [];
    const map = new Map<string, Array<{
      key: string;
      method: string;
      path: string;
      summary: string;
      secured: boolean;
      role: string;
      parameters: Array<{ name: string; in: string; required?: boolean; schema?: { type?: string } }>;
      bodySchemaName: string | null;
      bodyFields: string[];
      responses: Array<{ code: string; description: string; schemaName: string | null }>;
    }>>();

    const q = search.trim().toLowerCase();
    for (const [pathStr, methods] of Object.entries(spec.paths)) {
      for (const [m, op] of Object.entries(methods)) {
        const method = m.toUpperCase();
        const summary = op.summary || '';
        const rawTag = op.tags?.[0] || 'General';
        const moduleName = TAG_MODULE_MAP[rawTag] || rawTag;
        const role = inferRole(pathStr, method);
        if (
          q &&
          !pathStr.toLowerCase().includes(q) &&
          !summary.toLowerCase().includes(q) &&
          !moduleName.toLowerCase().includes(q) &&
          !role.toLowerCase().includes(q)
        ) {
          continue;
        }

        const bodyRef = op.requestBody?.content?.['application/json']?.schema?.$ref;
        const bodySchemaName = extractSchemaName(bodyRef);
        const bodyProps = bodySchemaName ? spec.components?.schemas?.[bodySchemaName]?.properties : undefined;
        const bodyFields = bodyProps ? Object.keys(bodyProps) : [];

        const responses = Object.entries(op.responses || {}).map(([code, res]) => ({
          code,
          description: res.description || 'OK',
          schemaName: extractSchemaName(res.content?.['application/json']?.schema?.$ref),
        }));

        if (!map.has(moduleName)) map.set(moduleName, []);
        map.get(moduleName)!.push({
          key: `${method}:${pathStr}`,
          method,
          path: pathStr,
          summary,
          secured: role !== 'Public',
          role,
          parameters: op.parameters || [],
          bodySchemaName,
          bodyFields,
          responses,
        });
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [spec, search]);

  const totalEndpoints = useMemo(
    () => grouped.reduce((acc, [, items]) => acc + items.length, 0),
    [grouped]
  );

  return (
    <AppShell
      title="API Documentation"
      breadcrumbs={[{ label: 'Administration' }, { label: 'Endpoint Reference' }]}
    >
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-lightBlueBg text-academic flex items-center justify-center">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-navy">Endpoint Reference</h2>
            <p className="text-xs text-muted">
              {spec?.info?.title || 'Calibo AI Academy — Attendance Tracking API'} · v{spec?.info?.version || '1.0.0'} · {totalEndpoints} Endpoints
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 text-muted absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search endpoints, modules, or roles..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-borderSoft text-sm"
          />
        </div>
      </div>

      {isLoading ? (
        <CardSkeleton rows={6} />
      ) : isError ? (
        <ErrorState message="Unable to load OpenAPI specification from /openapi.json." onRetry={() => refetch()} />
      ) : (
        <div className="space-y-4">
          {grouped.map(([moduleName, items]) => (
            <div key={moduleName} className="card-surface overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-borderSoft flex items-center justify-between">
                <h3 className="text-sm font-bold text-navy">{moduleName}</h3>
                <span className="text-xs font-semibold text-muted">{items.length} endpoint(s)</span>
              </div>
              <div className="divide-y divide-borderSoft">
                {items.map((ep) => {
                  const isOpen = expandedKey === ep.key;
                  return (
                    <div key={ep.key}>
                      <button
                        type="button"
                        onClick={() => setExpandedKey(isOpen ? null : ep.key)}
                        className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`inline-block w-16 text-center rounded-md border px-2 py-0.5 text-[11px] font-bold shrink-0 ${
                              METHOD_BADGE[ep.method] || 'bg-slate-100 text-ink border-slate-200'
                            }`}
                          >
                            {ep.method}
                          </span>
                          <code className="text-xs font-semibold text-ink truncate">{ep.path}</code>
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => handleCopy(e, ep.key, ep.path)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') handleCopy(e as unknown as React.MouseEvent, ep.key, ep.path);
                            }}
                            title="Copy endpoint URL"
                            className="rounded p-1 text-muted hover:bg-slate-200/70 hover:text-navy shrink-0"
                          >
                            {copiedKey === ep.key ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-xs text-muted hidden md:inline">{ep.summary}</span>
                          <span className="hidden sm:inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-ink">
                            <Shield className="h-3 w-3 text-academic" />
                            {ep.role}
                          </span>
                          {ep.secured && (
                            <span title="Bearer JWT Authentication Required">
                              <Lock className="h-3.5 w-3.5 text-muted" />
                            </span>
                          )}
                          {isOpen ? (
                            <ChevronDown className="h-4 w-4 text-muted" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-muted" />
                          )}
                        </div>
                      </button>

                      {isOpen && (
                        <div className="px-4 pb-3.5 pt-2 bg-slate-50/50 text-xs space-y-2 border-t border-borderSoft/60">
                          <div className="flex flex-wrap gap-4">
                            <p><span className="font-semibold text-navy">Description:</span> {ep.summary || '—'}</p>
                            <p><span className="font-semibold text-navy">Auth:</span> {ep.secured ? 'Bearer JWT Required' : 'Public'}</p>
                            <p><span className="font-semibold text-navy">Required Role:</span> {ep.role}</p>
                          </div>

                          {ep.parameters.length > 0 && (
                            <div>
                              <span className="font-semibold text-navy">Request Parameters: </span>
                              {ep.parameters.map((p) => (
                                <code key={`${p.in}-${p.name}`} className="mr-2 bg-white border border-borderSoft rounded px-1.5 py-0.5">
                                  {p.name} ({p.in}{p.required ? ', required' : ''}{p.schema?.type ? `: ${p.schema.type}` : ''})
                                </code>
                              ))}
                            </div>
                          )}

                          {ep.bodySchemaName && (
                            <div>
                              <span className="font-semibold text-navy">Request Body ({ep.bodySchemaName}): </span>
                              {ep.bodyFields.length > 0 ? (
                                ep.bodyFields.map((f) => (
                                  <code key={f} className="mr-1.5 bg-white border border-borderSoft rounded px-1.5 py-0.5">
                                    {f}
                                  </code>
                                ))
                              ) : (
                                <span>JSON payload</span>
                              )}
                            </div>
                          )}

                          <div>
                            <span className="font-semibold text-navy">Responses &amp; Status Codes: </span>
                            {ep.responses.map((r) => (
                              <code key={r.code} className="mr-2 bg-white border border-borderSoft rounded px-1.5 py-0.5">
                                {r.code}: {r.description}{r.schemaName ? ` (${r.schemaName})` : ''}
                              </code>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
};
