import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, ChevronDown, ChevronRight, ExternalLink, Lock, Search } from 'lucide-react';
import axios from 'axios';
import { AppShell } from '../../components/layout/AppShell';
import { CardSkeleton, ErrorState } from '../../components/common/Feedback';

interface OpenApiSpec {
  info?: { title?: string; version?: string; description?: string };
  paths: Record<string, Record<string, {
    summary?: string;
    tags?: string[];
    security?: unknown[];
    parameters?: Array<{ name: string; in: string; required?: boolean; schema?: { type?: string } }>;
    requestBody?: { required?: boolean; content?: Record<string, unknown> };
    responses?: Record<string, { description?: string }>;
  }>>;
}

const METHOD_BADGE: Record<string, string> = {
  GET: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  POST: 'bg-blue-50 text-blue-700 border-blue-200',
  PUT: 'bg-amber-50 text-amber-700 border-amber-200',
  PATCH: 'bg-purple-50 text-purple-700 border-purple-200',
  DELETE: 'bg-red-50 text-red-700 border-red-200',
};

export const ApiDocumentationPage: React.FC = () => {
  const [viewMode, setViewMode] = useState<'reference' | 'swagger'>('reference');
  const [search, setSearch] = useState('');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const { data: spec, isLoading, isError, refetch } = useQuery({
    queryKey: ['openapi-spec'],
    queryFn: async () => (await axios.get<OpenApiSpec>('/openapi.json')).data,
  });

  const grouped = useMemo(() => {
    if (!spec?.paths) return [];
    const map = new Map<string, Array<{
      key: string;
      method: string;
      path: string;
      summary: string;
      secured: boolean;
      parameters: Array<{ name: string; in: string; required?: boolean; schema?: { type?: string } }>;
      hasBody: boolean;
      responses: Record<string, { description?: string }>;
    }>>();

    const q = search.trim().toLowerCase();
    for (const [pathStr, methods] of Object.entries(spec.paths)) {
      for (const [m, op] of Object.entries(methods)) {
        const method = m.toUpperCase();
        const summary = op.summary || '';
        const tag = op.tags?.[0] || 'General';
        if (q && !pathStr.toLowerCase().includes(q) && !summary.toLowerCase().includes(q) && !tag.toLowerCase().includes(q)) {
          continue;
        }
        if (!map.has(tag)) map.set(tag, []);
        map.get(tag)!.push({
          key: `${method}:${pathStr}`,
          method,
          path: pathStr,
          summary,
          secured: Boolean(op.security?.length) || !pathStr.includes('/auth/login') && !pathStr.includes('/health'),
          parameters: op.parameters || [],
          hasBody: Boolean(op.requestBody),
          responses: op.responses || {},
        });
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [spec, search]);

  return (
    <AppShell
      title="API Documentation"
      breadcrumbs={[{ label: 'Administration' }, { label: 'API Documentation' }]}
    >
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-lightBlueBg text-academic flex items-center justify-center">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-navy">
              {spec?.info?.title || 'Calibo AI Academy — Attendance Tracking API'}
            </h2>
            <p className="text-xs text-muted">
              OpenAPI v{spec?.info?.version || '1.0.0'} · Live FastAPI REST Endpoint Reference
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-borderSoft bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setViewMode('reference')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                viewMode === 'reference' ? 'bg-white text-navy shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              Endpoint Reference
            </button>
            <button
              type="button"
              onClick={() => setViewMode('swagger')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                viewMode === 'swagger' ? 'bg-white text-navy shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              Swagger UI
            </button>
          </div>
          <a
            href="/docs"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-navy hover:bg-slate-50"
          >
            Swagger <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href="/redoc"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-navy hover:bg-slate-50"
          >
            ReDoc <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {viewMode === 'swagger' ? (
        <div className="card-surface overflow-hidden">
          <iframe
            title="FastAPI Swagger UI"
            src="/docs"
            className="w-full h-[76vh] border-0 bg-white"
          />
        </div>
      ) : (
        <>
          <div className="card-surface p-3">
            <div className="relative max-w-md">
              <Search className="h-4 w-4 text-muted absolute left-3 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter endpoints by path, module, or summary..."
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
              {grouped.map(([tag, items]) => (
                <div key={tag} className="card-surface overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-borderSoft flex items-center justify-between">
                    <h3 className="text-sm font-bold text-navy">{tag}</h3>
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
                              <span className={`inline-block w-16 text-center rounded-md border px-2 py-0.5 text-[11px] font-bold shrink-0 ${METHOD_BADGE[ep.method] || 'bg-slate-100 text-ink border-slate-200'}`}>
                                {ep.method}
                              </span>
                              <code className="text-xs font-semibold text-ink truncate">{ep.path}</code>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs text-muted hidden sm:inline">{ep.summary}</span>
                              {ep.secured && (
                                <span title="Authentication / RBAC">
                                  <Lock className="h-3.5 w-3.5 text-muted" />
                                </span>
                              )}
                              {isOpen ? <ChevronDown className="h-4 w-4 text-muted" /> : <ChevronRight className="h-4 w-4 text-muted" />}
                            </div>
                          </button>
                          {isOpen && (
                            <div className="px-4 pb-3 pt-1 bg-slate-50/50 text-xs space-y-2 border-t border-borderSoft/60">
                              {ep.summary && <p className="text-ink font-medium">{ep.summary}</p>}
                              {ep.parameters.length > 0 && (
                                <div>
                                  <span className="font-semibold text-navy">Parameters: </span>
                                  {ep.parameters.map((p) => (
                                    <code key={`${p.in}-${p.name}`} className="mr-2 bg-white border border-borderSoft rounded px-1.5 py-0.5">
                                      {p.name} ({p.in}{p.required ? ', req' : ''})
                                    </code>
                                  ))}
                                </div>
                              )}
                              {ep.hasBody && (
                                <p><span className="font-semibold text-navy">Request Body:</span> JSON / Multipart payload validated via Pydantic v2</p>
                              )}
                              <div>
                                <span className="font-semibold text-navy">Responses: </span>
                                {Object.entries(ep.responses).map(([code, res]) => (
                                  <code key={code} className="mr-2 bg-white border border-borderSoft rounded px-1.5 py-0.5">
                                    {code}: {res.description || 'OK'}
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
        </>
      )}
    </AppShell>
  );
};
