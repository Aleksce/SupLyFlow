'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import {
  LayoutDashboard, Briefcase, Building2, FileSpreadsheet, CheckSquare,
  Plus, Search, ArrowLeft, Upload, Download, Printer, LogOut, Send, ExternalLink
} from 'lucide-react';

type Tab = 'dashboard' | 'cases' | 'suppliers' | 'offers' | 'tasks';
type CaseSubTab = 'overview' | 'requirements' | 'suppliers' | 'offers' | 'files' | 'activity' | 'notes' | 'reports';

export default function WorkspaceApp() {
  const supabase = createClient();
  const router = useRouter();

  const [profile, setProfile] = useState<any>(null);
  const [team, setTeam] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Core data
  const [cases, setCases] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);

  // Selection & filters
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [caseSubTab, setCaseSubTab] = useState<CaseSubTab>('overview');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Case detail sub-collections
  const [caseReqs, setCaseReqs] = useState<any[]>([]);
  const [caseSuppliers, setCaseSuppliers] = useState<any[]>([]);
  const [caseFiles, setCaseFiles] = useState<any[]>([]);
  const [caseNotes, setCaseNotes] = useState<any[]>([]);
  const [caseReports, setCaseReports] = useState<any[]>([]);
  const [supplierComms, setSupplierComms] = useState<any[]>([]);

  // Modals
  const [modal, setModal] = useState<'case' | 'supplier' | 'offer' | 'task' | 'comm' | 'report' | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return router.push('/login');

      const [profRes, teamRes, casesRes, suppRes, offRes, taskRes, actRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase.from('profiles').select('*'),
        supabase.from('cases').select('*, assignee:assigned_to(full_name)').eq('is_archived', false).order('created_at', { ascending: false }),
        supabase.from('suppliers').select('*').order('company_name'),
        supabase.from('offers').select('*, cases(case_code, title), suppliers(company_name, country)').order('created_at', { ascending: false }),
        supabase.from('tasks').select('*, cases(case_code, title), assignee:assigned_to(full_name)').order('deadline', { ascending: true }),
        supabase.from('activity_logs').select('*, performer:performed_by(full_name)').order('created_at', { ascending: false }).limit(25),
      ]);

      setProfile(profRes.data);
      setTeam(teamRes.data || []);
      setCases(casesRes.data || []);
      setSuppliers(suppRes.data || []);
      setOffers(offRes.data || []);
      setTasks(taskRes.data || []);
      setActivities(actRes.data || []);
    } catch (e: any) {
      setErrorMsg(e.message);
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  const loadCaseDetails = useCallback(async (caseId: string) => {
    const [reqs, cSupps, files, notes, reps] = await Promise.all([
      supabase.from('case_requirements').select('*').eq('case_id', caseId).order('created_at'),
      supabase.from('case_suppliers').select('*, suppliers(*)').eq('case_id', caseId),
      supabase.from('files').select('*').eq('case_id', caseId).order('created_at', { ascending: false }),
      supabase.from('comments').select('*, author:created_by(full_name)').eq('case_id', caseId).order('created_at', { ascending: false }),
      supabase.from('reports').select('*, author:created_by(full_name)').eq('case_id', caseId).order('created_at', { ascending: false }),
    ]);
    setCaseReqs(reqs.data || []);
    setCaseSuppliers(cSupps.data || []);
    setCaseFiles(files.data || []);
    setCaseNotes(notes.data || []);
    setCaseReports(reps.data || []);
  }, [supabase]);

  useEffect(() => {
    if (selectedCaseId) loadCaseDetails(selectedCaseId);
  }, [selectedCaseId, loadCaseDetails]);

  useEffect(() => {
    if (!selectedSupplierId) return;
    supabase
      .from('communications')
      .select('*, cases(case_code, title)')
      .eq('supplier_id', selectedSupplierId)
      .order('comm_date', { ascending: false })
      .then(({ data }) => setSupplierComms(data || []));
  }, [selectedSupplierId, supabase]);

  async function logActivity(description: string, caseId?: string | null, supplierId?: string | null) {
    if (!profile) return;
    await supabase.from('activity_logs').insert({
      case_id: caseId || null,
      supplier_id: supplierId || null,
      action_type: 'UPDATE',
      description,
      performed_by: profile.id,
    });
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  // --- ACTIONS ---
  async function createCase(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      title: String(fd.get('title')),
      client_name: String(fd.get('client_name')),
      description: String(fd.get('description') || ''),
      product_category: String(fd.get('product_category') || ''),
      required_quantity: Number(fd.get('required_quantity') || 0),
      target_price: Number(fd.get('target_price') || 0),
      reference_price: Number(fd.get('reference_price') || 0),
      currency: String(fd.get('currency') || 'USD'),
      priority: String(fd.get('priority') || 'Medium'),
      deadline: fd.get('deadline') ? String(fd.get('deadline')) : null,
      assigned_to: fd.get('assigned_to') ? String(fd.get('assigned_to')) : null,
      created_by: profile.id,
    };
    const { data, error } = await supabase.from('cases').insert(payload).select().single();
    if (error) return alert(error.message);
    await logActivity(`Case created: ${data.title}`, data.id);
    setModal(null);
    loadWorkspaceData();
  }

  async function updateCaseField(caseId: string, patch: Record<string, any>) {
    const { error } = await supabase.from('cases').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', caseId);
    if (error) return alert(error.message);
    await logActivity(`Case updated (${Object.keys(patch).join(', ')})`, caseId);
    loadWorkspaceData();
  }

  async function createSupplier(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const { data, error } = await supabase.from('suppliers').insert({
      company_name: String(fd.get('company_name')),
      country: String(fd.get('country') || ''),
      city: String(fd.get('city') || ''),
      website: String(fd.get('website') || ''),
      alibaba_url: String(fd.get('alibaba_url') || ''),
      made_in_china_url: String(fd.get('made_in_china_url') || ''),
      url_1688: String(fd.get('url_1688') || ''),
      email: String(fd.get('email') || ''),
      wechat: String(fd.get('wechat') || ''),
      whatsapp: String(fd.get('whatsapp') || ''),
      contact_person: String(fd.get('contact_person') || ''),
      specialization: String(fd.get('specialization') || ''),
      supplier_type: String(fd.get('supplier_type') || 'Manufacturer'),
      verification_status: String(fd.get('verification_status') || 'Unknown'),
      reliability_rating: Number(fd.get('reliability_rating') || 3),
      notes: String(fd.get('notes') || ''),
    }).select().single();
    if (error) return alert(`Duplicate or validation error: ${error.message}`);
    await logActivity(`Supplier added: ${data.company_name}`, null, data.id);
    setModal(null);
    loadWorkspaceData();
  }

  async function createOffer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const unitPrice = Number(fd.get('unit_price'));
    const qty = Number(fd.get('quantity'));
    const shipping = Number(fd.get('shipping_cost') || 0);
    const caseId = String(fd.get('case_id'));
    const supplierId = String(fd.get('supplier_id'));

    const { error } = await supabase.from('offers').insert({
      case_id: caseId,
      supplier_id: supplierId,
      product_name: String(fd.get('product_name')),
      exact_model: String(fd.get('exact_model') || ''),
      manufacturer: String(fd.get('manufacturer') || ''),
      part_number: String(fd.get('part_number') || ''),
      unit_price: unitPrice,
      currency: String(fd.get('currency') || 'USD'),
      quantity: qty,
      moq: Number(fd.get('moq') || 1),
      total_price: unitPrice * qty + shipping,
      shipping_cost: shipping,
      incoterms: String(fd.get('incoterms') || ''),
      lead_time: String(fd.get('lead_time') || ''),
      warranty: String(fd.get('warranty') || ''),
      status: String(fd.get('status') || 'Received'),
      notes: String(fd.get('notes') || ''),
      created_by: profile.id,
    });
    if (error) return alert(error.message);

    // Автоматически привязываем поставщика к кейсу
    await supabase.from('case_suppliers').upsert({ case_id: caseId, supplier_id: supplierId, status: 'Quoted' }, { onConflict: 'case_id,supplier_id' });
    await logActivity(`Offer added (${fd.get('currency')} ${unitPrice})`, caseId, supplierId);
    setModal(null);
    loadWorkspaceData();
    if (selectedCaseId === caseId) loadCaseDetails(caseId);
  }

  async function createTask(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const caseId = fd.get('case_id') ? String(fd.get('case_id')) : null;
    const { error } = await supabase.from('tasks').insert({
      title: String(fd.get('title')),
      description: String(fd.get('description') || ''),
      case_id: caseId,
      assigned_to: fd.get('assigned_to') ? String(fd.get('assigned_to')) : null,
      priority: String(fd.get('priority') || 'Medium'),
      deadline: fd.get('deadline') ? String(fd.get('deadline')) : null,
      status: 'To Do',
      created_by: profile.id,
    });
    if (error) return alert(error.message);
    await logActivity(`Task created: ${fd.get('title')}`, caseId);
    setModal(null);
    loadWorkspaceData();
  }

  async function toggleTaskStatus(task: any) {
    const next = task.status === 'Completed' ? 'To Do' : 'Completed';
    await supabase.from('tasks').update({ status: next }).eq('id', task.id);
    if (next === 'Completed') await logActivity(`Task completed: ${task.title}`, task.case_id);
    loadWorkspaceData();
  }

  async function uploadCaseFile(e: React.ChangeEvent<HTMLInputElement>, category: string) {
    const file = e.target.files?.[0];
    if (!file || !selectedCaseId) return;
    const ext = file.name.split('.').pop();
    const path = `${selectedCaseId}/${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from('supplyflow-files').upload(path, file);
    if (upErr) return alert(upErr.message);

    await supabase.from('files').insert({
      storage_path: path,
      original_filename: file.name,
      mime_type: file.type,
      file_size: file.size,
      category,
      case_id: selectedCaseId,
      uploaded_by: profile.id,
    });
    await logActivity(`File uploaded: ${file.name}`, selectedCaseId);
    loadCaseDetails(selectedCaseId);
  }

  async function downloadFile(storagePath: string, filename: string) {
    const { data, error } = await supabase.storage.from('supplyflow-files').createSignedUrl(storagePath, 60);
    if (error || !data) return alert('Could not generate download link');
    const a = document.createElement('a');
    a.href = data.signedUrl;
    a.download = filename;
    a.target = '_blank';
    a.click();
  }

  async function addCommunication(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedSupplierId) return;
    const fd = new FormData(e.currentTarget);
    const caseId = fd.get('case_id') ? String(fd.get('case_id')) : null;
    await supabase.from('communications').insert({
      supplier_id: selectedSupplierId,
      case_id: caseId,
      channel: String(fd.get('channel')),
      contact_person: String(fd.get('contact_person') || ''),
      summary: String(fd.get('summary')),
      original_message: String(fd.get('original_message') || ''),
      translation: String(fd.get('translation') || ''),
      internal_notes: String(fd.get('internal_notes') || ''),
      created_by: profile.id,
    });
    await supabase.from('suppliers').update({ last_contact_date: new Date().toISOString() }).eq('id', selectedSupplierId);
    setModal(null);
    const { data } = await supabase.from('communications').select('*, cases(case_code, title)').eq('supplier_id', selectedSupplierId).order('comm_date', { ascending: false });
    setSupplierComms(data || []);
  }

  async function addReport(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedCaseId) return;
    const fd = new FormData(e.currentTarget);
    await supabase.from('reports').insert({
      case_id: selectedCaseId,
      suppliers_found: Number(fd.get('suppliers_found') || 0),
      suppliers_contacted: Number(fd.get('suppliers_contacted') || 0),
      responses_received: Number(fd.get('responses_received') || 0),
      offers_received: Number(fd.get('offers_received') || 0),
      best_price_summary: String(fd.get('best_price_summary') || ''),
      avg_price_summary: String(fd.get('avg_price_summary') || ''),
      current_progress: String(fd.get('current_progress')),
      outstanding_questions: String(fd.get('outstanding_questions') || ''),
      next_steps: String(fd.get('next_steps') || ''),
      created_by: profile.id,
    });
    await logActivity('Progress report submitted', selectedCaseId);
    setModal(null);
    loadCaseDetails(selectedCaseId);
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-600">Loading SupplyFlow workspace...</div>;
  }

  const activeCase = cases.find((c) => c.id === selectedCaseId);
  const activeSupplier = suppliers.find((s) => s.id === selectedSupplierId);
  const caseOffers = offers.filter((o) => o.case_id === selectedCaseId);

  const activeCasesCount = cases.filter((c) => !['Completed', 'Cancelled'].includes(c.status)).length;
  const completedCasesCount = cases.filter((c) => c.status === 'Completed').length;
  const pendingResponsesCount = cases.filter((c) => c.status === 'Waiting for Responses').length;

  return (
    <div className="min-h-screen flex flex-col md:flex-row pb-16 md:pb-0">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-slate-900 text-white p-4 justify-between no-print">
        <div>
          <div className="px-2 py-3 border-b border-slate-800">
            <div className="text-lg font-bold tracking-tight">SupplyFlow</div>
            <div className="text-xs text-slate-400 mt-0.5">
              {profile?.full_name} • <span className="uppercase text-blue-300">{profile?.role}</span>
            </div>
          </div>
          <nav className="mt-4 space-y-1">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
              { id: 'cases', label: 'Cases', icon: Briefcase },
              { id: 'suppliers', label: 'Suppliers', icon: Building2 },
              { id: 'offers', label: 'Offers', icon: FileSpreadsheet },
              { id: 'tasks', label: 'Tasks', icon: CheckSquare },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => { setActiveTab(item.id as Tab); setSelectedCaseId(null); setSelectedSupplierId(null); }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                    activeTab === item.id ? 'bg-blue-900 text-white' : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
        <button onClick={handleLogout} className="flex items-center gap-2 px-3 py-2 text-xs text-slate-400 hover:text-white">
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </aside>

      {/* MOBILE TOP HEADER */}
      <header className="md:hidden bg-slate-900 text-white px-4 py-3 flex items-center justify-between no-print">
        <div>
          <span className="font-bold text-base">SupplyFlow</span>
          <span className="ml-2 text-xs px-2 py-0.5 rounded bg-blue-900 text-blue-100 uppercase">{profile?.role}</span>
        </div>
        <button onClick={handleLogout} className="text-xs text-slate-300 flex items-center gap-1">
          <LogOut className="w-4 h-4" /> Exit
        </button>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 p-4 md:p-6 max-w-6xl w-full mx-auto space-y-6">
        {errorMsg && <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{errorMsg}</div>}

        {/* DASHBOARD TAB */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="flex flex-wrap gap-2">
              {profile?.role === 'manager' && (
                <button onClick={() => setModal('case')} className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-950 text-white text-xs font-semibold rounded-lg">
                  <Plus className="w-4 h-4" /> Create Case
                </button>
              )}
              <button onClick={() => setModal('supplier')} className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg">
                <Plus className="w-4 h-4" /> Add Supplier
              </button>
              <button onClick={() => setModal('offer')} className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg">
                <Plus className="w-4 h-4" /> Add Offer
              </button>
              <button onClick={() => setModal('task')} className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg">
                <Plus className="w-4 h-4" /> Create Task
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: 'Active Cases', value: activeCasesCount },
                { label: 'Total Suppliers', value: suppliers.length },
                { label: 'Total Offers', value: offers.length },
                { label: 'Pending Responses', value: pendingResponsesCount },
                { label: 'Completed Cases', value: completedCasesCount },
              ].map((stat) => (
                <div key={stat.label} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-xs text-slate-500">{stat.label}</div>
                  <div className="text-2xl font-bold text-slate-900 mt-1">{stat.value}</div>
                </div>
              ))}
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">Upcoming Deadlines & Open Tasks</h2>
                {tasks.filter((t) => t.status !== 'Completed').slice(0, 6).map((t) => (
                  <div key={t.id} className="flex items-start justify-between gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-100">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{t.title}</div>
                      <div className="text-xs text-slate-500">
                        {t.cases ? `#${t.cases.case_code} ${t.cases.title}` : 'General'} • Due: {t.deadline || 'No date'}
                      </div>
                    </div>
                    <button onClick={() => toggleTaskStatus(t)} className="px-2 py-1 text-xs bg-white border border-slate-300 rounded hover:bg-slate-100">
                      Done
                    </button>
                  </div>
                ))}
                {tasks.filter((t) => t.status !== 'Completed').length === 0 && (
                  <p className="text-xs text-slate-400">No open tasks.</p>
                )}
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">Recent Activity</h2>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {activities.map((a) => (
                    <div key={a.id} className="text-xs border-b border-slate-100 pb-2">
                      <div className="text-slate-800 font-medium">{a.description}</div>
                      <div className="text-slate-400 mt-0.5">
                        {a.performer?.full_name || 'User'} • {new Date(a.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))}
                  {activities.length === 0 && <p className="text-xs text-slate-400">No activity recorded yet.</p>}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* CASES LIST */}
        {activeTab === 'cases' && !activeCase && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-2 justify-between">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search cases by title, client, category..."
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              >
                <option value="ALL">All Statuses</option>
                {['New', 'Researching', 'Contacting Suppliers', 'Waiting for Responses', 'Offers Received', 'Negotiation', 'Completed', 'Cancelled'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              {profile?.role === 'manager' && (
                <button onClick={() => setModal('case')} className="px-4 py-2 bg-blue-950 text-white text-sm font-medium rounded-lg">
                  + New Case
                </button>
              )}
            </div>

            <div className="grid gap-3">
              {cases
                .filter((c) => statusFilter === 'ALL' || c.status === statusFilter)
                .filter((c) => `${c.title} ${c.client_name} ${c.product_category}`.toLowerCase().includes(searchQuery.toLowerCase()))
                .map((c) => (
                  <div
                    key={c.id}
                    onClick={() => { setSelectedCaseId(c.id); setCaseSubTab('overview'); }}
                    className="bg-white p-4 rounded-xl border border-slate-200 hover:border-blue-900 cursor-pointer transition"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-slate-900">
                        <span className="text-blue-900 mr-2">#{c.case_code}</span>
                        {c.title}
                      </div>
                      <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-50 text-blue-900 border border-blue-200">
                        {c.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                      <span>Client: {c.client_name}</span>
                      <span>Qty: {c.required_quantity || '-'}</span>
                      <span>Target: {c.currency} {c.target_price || '-'}</span>
                      <span>Priority: {c.priority}</span>
                      <span>Deadline: {c.deadline || 'None'}</span>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* CASE DETAIL VIEW */}
        {activeTab === 'cases' && activeCase && (
          <div className="space-y-4">
            <button onClick={() => setSelectedCaseId(null)} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-900 no-print">
              <ArrowLeft className="w-4 h-4" /> Back to Cases
            </button>

            <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-blue-900">CASE #{activeCase.case_code}</div>
                  <h1 className="text-lg font-bold text-slate-900">{activeCase.title}</h1>
                  <p className="text-xs text-slate-500">Client: {activeCase.client_name} • Assigned: {activeCase.assignee?.full_name || 'Unassigned'}</p>
                </div>
                <select
                  value={activeCase.status}
                  onChange={(e) => updateCaseField(activeCase.id, { status: e.target.value })}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-slate-50 no-print"
                >
                  {['New', 'Researching', 'Contacting Suppliers', 'Waiting for Responses', 'Offers Received', 'Negotiation', 'Completed', 'Cancelled'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              {/* 8 CASE SECTIONS */}
              <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 no-print">
                {(['overview', 'requirements', 'suppliers', 'offers', 'files', 'activity', 'notes', 'reports'] as CaseSubTab[]).map((sub) => (
                  <button
                    key={sub}
                    onClick={() => setCaseSubTab(sub)}
                    className={`px-3 py-1.5 rounded-t-lg text-xs font-semibold uppercase whitespace-nowrap ${
                      caseSubTab === sub ? 'bg-blue-950 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>

              {/* SUBTAB: OVERVIEW */}
              {caseSubTab === 'overview' && (
                <div className="grid sm:grid-cols-2 gap-4 text-sm pt-2">
                  <div><span className="text-slate-500 text-xs block">Category</span>{activeCase.product_category || '-'}</div>
                  <div><span className="text-slate-500 text-xs block">Required Quantity</span>{activeCase.required_quantity || '-'}</div>
                  <div><span className="text-slate-500 text-xs block">Target Price</span>{activeCase.currency} {activeCase.target_price || '-'}</div>
                  <div><span className="text-slate-500 text-xs block">Destination Reference Price</span>{activeCase.currency} {activeCase.reference_price || '-'}</div>
                  <div><span className="text-slate-500 text-xs block">Priority / Deadline</span>{activeCase.priority} • {activeCase.deadline || 'No deadline'}</div>
                  <div className="sm:col-span-2"><span className="text-slate-500 text-xs block">Description</span><p className="mt-1 whitespace-pre-wrap text-slate-700">{activeCase.description || 'No description'}</p></div>
                  {profile?.role === 'manager' && (
                    <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                      <button
                        onClick={() => { updateCaseField(activeCase.id, { is_archived: true }); setSelectedCaseId(null); }}
                        className="px-3 py-1.5 text-xs text-red-700 border border-red-200 rounded hover:bg-red-50"
                      >
                        Archive Case
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* SUBTAB: REQUIREMENTS */}
              {caseSubTab === 'requirements' && (
                <div className="space-y-3 pt-2">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      await supabase.from('case_requirements').insert({
                        case_id: activeCase.id,
                        spec_name: String(fd.get('spec_name')),
                        spec_value: String(fd.get('spec_value')),
                      });
                      e.currentTarget.reset();
                      loadCaseDetails(activeCase.id);
                    }}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <input name="spec_name" required placeholder="Parameter (e.g. Voltage)" className="px-3 py-1.5 border rounded text-xs flex-1" />
                    <input name="spec_value" required placeholder="Specification (e.g. 24V DC IP67)" className="px-3 py-1.5 border rounded text-xs flex-1" />
                    <button className="px-3 py-1.5 bg-blue-950 text-white text-xs font-semibold rounded">Add Spec</button>
                  </form>
                  <div className="divide-y border rounded-lg">
                    {caseReqs.map((r) => (
                      <div key={r.id} className="p-2.5 flex justify-between text-xs">
                        <span className="font-semibold text-slate-800">{r.spec_name}</span>
                        <span className="text-slate-600">{r.spec_value}</span>
                      </div>
                    ))}
                    {caseReqs.length === 0 && <div className="p-4 text-xs text-slate-400">No specifications added.</div>}
                  </div>
                </div>
              )}

              {/* SUBTAB: SUPPLIERS */}
              {caseSubTab === 'suppliers' && (
                <div className="space-y-3 pt-2">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      const supplierId = String(fd.get('supplier_id'));
                      if (!supplierId) return;
                      await supabase.from('case_suppliers').upsert({ case_id: activeCase.id, supplier_id: supplierId }, { onConflict: 'case_id,supplier_id' });
                      await logActivity('Supplier linked to case', activeCase.id, supplierId);
                      loadCaseDetails(activeCase.id);
                    }}
                    className="flex gap-2"
                  >
                    <select name="supplier_id" className="flex-1 px-3 py-1.5 border rounded text-xs">
                      <option value="">Select existing global supplier...</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>{s.company_name} ({s.country || 'N/A'})</option>
                      ))}
                    </select>
                    <button className="px-3 py-1.5 bg-blue-950 text-white text-xs font-semibold rounded">Link Supplier</button>
                  </form>
                  <div className="space-y-2">
                    {caseSuppliers.map((cs) => (
                      <div key={cs.id} className="p-3 border rounded-lg flex justify-between items-center text-xs">
                        <div>
                          <div className="font-bold text-slate-900">{cs.suppliers?.company_name}</div>
                          <div className="text-slate-500">{cs.suppliers?.country} • {cs.suppliers?.verification_status}</div>
                        </div>
                        <button
                          onClick={() => { setActiveTab('suppliers'); setSelectedSupplierId(cs.supplier_id); }}
                          className="text-blue-900 font-semibold underline"
                        >
                          Open Profile
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUBTAB: OFFERS COMPARISON */}
              {caseSubTab === 'offers' && (
                <div className="space-y-3 pt-2">
                  <button onClick={() => setModal('offer')} className="px-3 py-1.5 bg-blue-950 text-white text-xs font-semibold rounded">
                    + Add Quotation to Case
                  </button>
                  <div className="overflow-x-auto border rounded-lg">
                    <table className="min-w-full divide-y divide-slate-200 text-xs">
                      <thead className="bg-slate-900 text-white">
                        <tr>
                          <th className="px-3 py-2 text-left">Supplier</th>
                          <th className="px-3 py-2 text-left">Product / Model</th>
                          <th className="px-3 py-2 text-right">Unit Price</th>
                          <th className="px-3 py-2 text-right">Qty / MOQ</th>
                          <th className="px-3 py-2 text-right">Total</th>
                          <th className="px-3 py-2 text-left">Terms</th>
                          <th className="px-3 py-2 text-left">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {caseOffers.map((o) => (
                          <tr key={o.id}>
                            <td className="px-3 py-2 font-semibold">{o.suppliers?.company_name}</td>
                            <td className="px-3 py-2">{o.product_name} {o.exact_model && `(${o.exact_model})`}</td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-blue-950">{o.currency} {o.unit_price}</td>
                            <td className="px-3 py-2 text-right">{o.quantity} / {o.moq || '-'}</td>
                            <td className="px-3 py-2 text-right font-mono font-bold">{o.currency} {o.total_price}</td>
                            <td className="px-3 py-2">{o.incoterms || '-'} • {o.lead_time || '-'}</td>
                            <td className="px-3 py-2">{o.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* SUBTAB: FILES */}
              {caseSubTab === 'files' && (
                <div className="space-y-3 pt-2">
                  <label className="inline-flex items-center gap-2 px-3 py-2 bg-blue-950 text-white text-xs font-semibold rounded cursor-pointer">
                    <Upload className="w-4 h-4" /> Upload File (PDF, JPG, PNG, XLSX, DOCX, ZIP)
                    <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.csv,.zip" onChange={(e) => uploadCaseFile(e, 'Document')} className="hidden" />
                  </label>
                  <div className="divide-y border rounded-lg">
                    {caseFiles.map((f) => (
                      <div key={f.id} className="p-2.5 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-medium text-slate-900">{f.original_filename}</div>
                          <div className="text-slate-400">{new Date(f.created_at).toLocaleDateString()}</div>
                        </div>
                        <button onClick={() => downloadFile(f.storage_path, f.original_filename)} className="inline-flex items-center gap-1 text-blue-900 font-semibold">
                          <Download className="w-3.5 h-3.5" /> Download
                        </button>
                      </div>
                    ))}
                    {caseFiles.length === 0 && <div className="p-4 text-xs text-slate-400">No files attached.</div>}
                  </div>
                </div>
              )}

              {/* SUBTAB: ACTIVITY */}
              {caseSubTab === 'activity' && (
                <div className="space-y-2 pt-2">
                  {activities.filter((a) => a.case_id === activeCase.id).map((a) => (
                    <div key={a.id} className="text-xs border-b pb-2">
                      <span className="font-semibold">{a.description}</span>
                      <span className="text-slate-400 ml-2">{new Date(a.created_at).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* SUBTAB: NOTES */}
              {caseSubTab === 'notes' && (
                <div className="space-y-3 pt-2">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      const content = String(fd.get('content'));
                      await supabase.from('comments').insert({ case_id: activeCase.id, content, created_by: profile.id });
                      await logActivity('Comment added', activeCase.id);
                      e.currentTarget.reset();
                      loadCaseDetails(activeCase.id);
                    }}
                    className="flex gap-2"
                  >
                    <input name="content" required placeholder="Write internal note..." className="flex-1 px-3 py-1.5 border rounded text-xs" />
                    <button className="px-3 py-1.5 bg-blue-950 text-white text-xs font-semibold rounded inline-flex items-center gap-1">
                      <Send className="w-3.5 h-3.5" /> Post
                    </button>
                  </form>
                  <div className="space-y-2">
                    {caseNotes.map((n) => (
                      <div key={n.id} className="p-3 bg-slate-50 rounded-lg text-xs">
                        <div className="font-semibold text-slate-800">{n.author?.full_name} • {new Date(n.created_at).toLocaleString()}</div>
                        <p className="mt-1 text-slate-700">{n.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUBTAB: REPORTS */}
              {caseSubTab === 'reports' && (
                <div className="space-y-3 pt-2">
                  <div className="flex gap-2 no-print">
                    <button onClick={() => setModal('report')} className="px-3 py-1.5 bg-blue-950 text-white text-xs font-semibold rounded">
                      + New Progress Report
                    </button>
                    <button onClick={() => window.print()} className="px-3 py-1.5 border border-slate-300 text-xs font-semibold rounded inline-flex items-center gap-1">
                      <Printer className="w-3.5 h-3.5" /> Print Report
                    </button>
                  </div>
                  {caseReports.map((r) => (
                    <div key={r.id} className="p-4 border rounded-xl bg-slate-50 space-y-2 text-xs">
                      <div className="flex justify-between font-bold text-slate-900">
                        <span>Progress Report by {r.author?.full_name}</span>
                        <span>{new Date(r.created_at).toLocaleDateString()}</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-white p-2 rounded border">
                        <div>Found: <b>{r.suppliers_found}</b></div>
                        <div>Contacted: <b>{r.suppliers_contacted}</b></div>
                        <div>Responses: <b>{r.responses_received}</b></div>
                        <div>Offers: <b>{r.offers_received}</b></div>
                      </div>
                      <div><b>Best Quote:</b> {r.best_price_summary || '-'} | <b>Avg:</b> {r.avg_price_summary || '-'}</div>
                      <div><b>Current Progress:</b> {r.current_progress}</div>
                      {r.outstanding_questions && <div><b>Questions:</b> {r.outstanding_questions}</div>}
                      {r.next_steps && <div><b>Next Steps:</b> {r.next_steps}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SUPPLIERS LIST */}
        {activeTab === 'suppliers' && !activeSupplier && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search global suppliers by name, country, specialization..."
                className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
              <button onClick={() => setModal('supplier')} className="px-4 py-2 bg-blue-950 text-white text-sm font-medium rounded-lg">
                + Add Supplier
              </button>
            </div>
            <div className="grid gap-3">
              {suppliers
                .filter((s) => `${s.company_name} ${s.country} ${s.specialization}`.toLowerCase().includes(searchQuery.toLowerCase()))
                .map((s) => (
                  <div
                    key={s.id}
                    onClick={() => setSelectedSupplierId(s.id)}
                    className="bg-white p-4 rounded-xl border border-slate-200 hover:border-blue-900 cursor-pointer"
                  >
                    <div className="flex justify-between items-center">
                      <div className="font-bold text-slate-900">#{s.supplier_code} {s.company_name}</div>
                      <span className="px-2 py-0.5 text-xs rounded bg-slate-100 text-slate-800">{s.verification_status}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {s.country || 'N/A'} {s.city && `(${s.city})`} • {s.supplier_type} • Rating: {s.reliability_rating}/5
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* SUPPLIER PROFILE & COMMUNICATIONS */}
        {activeTab === 'suppliers' && activeSupplier && (
          <div className="space-y-4">
            <button onClick={() => setSelectedSupplierId(null)} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-900">
              <ArrowLeft className="w-4 h-4" /> Back to Global Suppliers
            </button>
            <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <h1 className="text-lg font-bold text-slate-900">{activeSupplier.company_name}</h1>
                  <p className="text-xs text-slate-500">{activeSupplier.country} {activeSupplier.city} • Contact: {activeSupplier.contact_person || 'N/A'}</p>
                </div>
                <span className="px-2.5 py-1 text-xs font-semibold rounded bg-blue-50 text-blue-900">{activeSupplier.verification_status}</span>
              </div>
              <div className="grid sm:grid-cols-3 gap-2 text-xs bg-slate-50 p-3 rounded-lg">
                <div>Email: <b>{activeSupplier.email || '-'}</b></div>
                <div>WeChat: <b>{activeSupplier.wechat || '-'}</b></div>
                <div>WhatsApp: <b>{activeSupplier.whatsapp || '-'}</b></div>
                {activeSupplier.alibaba_url && <a href={activeSupplier.alibaba_url} target="_blank" className="text-blue-900 underline inline-flex items-center gap-1">Alibaba <ExternalLink className="w-3 h-3" /></a>}
                {activeSupplier.made_in_china_url && <a href={activeSupplier.made_in_china_url} target="_blank" className="text-blue-900 underline inline-flex items-center gap-1">Made-in-China <ExternalLink className="w-3 h-3" /></a>}
                {activeSupplier.url_1688 && <a href={activeSupplier.url_1688} target="_blank" className="text-blue-900 underline inline-flex items-center gap-1">1688 <ExternalLink className="w-3 h-3" /></a>}
              </div>

              <div className="pt-2 flex justify-between items-center">
                <h2 className="text-sm font-bold text-slate-900">Communication History</h2>
                <button onClick={() => setModal('comm')} className="px-3 py-1.5 bg-blue-950 text-white text-xs font-semibold rounded">
                  + Log Communication
                </button>
              </div>
              <div className="space-y-2">
                {supplierComms.map((cm) => (
                  <div key={cm.id} className="p-3 border rounded-lg text-xs space-y-1">
                    <div className="flex justify-between font-semibold text-slate-900">
                      <span>[{cm.channel}] {cm.summary}</span>
                      <span className="text-slate-400">{new Date(cm.comm_date).toLocaleDateString()}</span>
                    </div>
                    {cm.original_message && <p className="text-slate-600 bg-slate-50 p-2 rounded">Original: {cm.original_message}</p>}
                    {cm.translation && <p className="text-slate-800 bg-blue-50/50 p-2 rounded">Translation: {cm.translation}</p>}
                  </div>
                ))}
                {supplierComms.length === 0 && <p className="text-xs text-slate-400">No communication records yet.</p>}
              </div>
            </div>
          </div>
        )}

        {/* GLOBAL OFFERS LIST */}
        {activeTab === 'offers' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h1 className="text-base font-bold text-slate-900">All Quotations ({offers.length})</h1>
              <button onClick={() => setModal('offer')} className="px-3 py-2 bg-blue-950 text-white text-xs font-semibold rounded-lg">+ Add Offer</button>
            </div>
            <div className="bg-white border rounded-xl overflow-x-auto">
              <table className="min-w-full divide-y text-xs">
                <thead className="bg-slate-900 text-white">
                  <tr>
                    <th className="px-3 py-2 text-left">Case</th>
                    <th className="px-3 py-2 text-left">Supplier</th>
                    <th className="px-3 py-2 text-left">Product</th>
                    <th className="px-3 py-2 text-right">Unit Price</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-3 py-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {offers.map((o) => (
                    <tr key={o.id}>
                      <td className="px-3 py-2 font-medium">#{o.cases?.case_code} {o.cases?.title}</td>
                      <td className="px-3 py-2">{o.suppliers?.company_name}</td>
                      <td className="px-3 py-2">{o.product_name}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold">{o.currency} {o.unit_price}</td>
                      <td className="px-3 py-2 text-right font-mono">{o.currency} {o.total_price}</td>
                      <td className="px-3 py-2">{o.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TASKS LIST */}
        {activeTab === 'tasks' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h1 className="text-base font-bold text-slate-900">Tasks ({tasks.length})</h1>
              <button onClick={() => setModal('task')} className="px-3 py-2 bg-blue-950 text-white text-xs font-semibold rounded-lg">+ Create Task</button>
            </div>
            <div className="space-y-2">
              {tasks.map((t) => (
                <div key={t.id} className="bg-white p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <div className={`text-sm font-semibold ${t.status === 'Completed' ? 'line-through text-slate-400' : 'text-slate-900'}`}>{t.title}</div>
                    <div className="text-xs text-slate-500">
                      {t.cases ? `#${t.cases.case_code} ${t.cases.title}` : 'General'} • Assigned: {t.assignee?.full_name || 'Unassigned'} • Due: {t.deadline || 'N/A'}
                    </div>
                  </div>
                  <button onClick={() => toggleTaskStatus(t)} className="px-3 py-1.5 text-xs font-semibold rounded border border-slate-300">
                    {t.status === 'Completed' ? 'Reopen' : 'Complete'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 flex justify-around py-2 z-40 no-print">
        {[
          { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
          { id: 'cases', label: 'Cases', icon: Briefcase },
          { id: 'suppliers', label: 'Suppliers', icon: Building2 },
          { id: 'offers', label: 'Offers', icon: FileSpreadsheet },
          { id: 'tasks', label: 'Tasks', icon: CheckSquare },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => { setActiveTab(item.id as Tab); setSelectedCaseId(null); setSelectedSupplierId(null); }}
              className={`flex flex-col items-center text-[11px] font-medium ${activeTab === item.id ? 'text-blue-950' : 'text-slate-400'}`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* MODALS */}
      {modal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-5 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex justify-between items-center border-b pb-2">
              <h3 className="font-bold text-sm uppercase text-slate-900">New {modal}</h3>
              <button onClick={() => setModal(null)} className="text-xs text-slate-500">Close</button>
            </div>

            {modal === 'case' && (
              <form onSubmit={createCase} className="space-y-3 text-xs">
                <input name="title" required placeholder="Case Title *" className="w-full p-2 border rounded" />
                <input name="client_name" required placeholder="Client Name *" className="w-full p-2 border rounded" />
                <input name="product_category" placeholder="Product Category" className="w-full p-2 border rounded" />
                <div className="grid grid-cols-2 gap-2">
                  <input name="required_quantity" type="number" placeholder="Quantity" className="p-2 border rounded" />
                  <select name="currency" className="p-2 border rounded"><option>USD</option><option>CNY</option><option>EUR</option></select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input name="target_price" type="number" step="0.01" placeholder="Target Price" className="p-2 border rounded" />
                  <input name="reference_price" type="number" step="0.01" placeholder="Reference Price" className="p-2 border rounded" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select name="priority" className="p-2 border rounded"><option>Medium</option><option>High</option><option>Urgent</option><option>Low</option></select>
                  <input name="deadline" type="date" className="p-2 border rounded" />
                </div>
                <select name="assigned_to" className="w-full p-2 border rounded">
                  <option value="">Assign Specialist...</option>
                  {team.map((u) => <option key={u.id} value={u.id}>{u.full_name} ({u.role})</option>)}
                </select>
                <textarea name="description" rows={3} placeholder="Technical requirements & notes" className="w-full p-2 border rounded" />
                <button className="w-full py-2.5 bg-blue-950 text-white font-semibold rounded">Create Case</button>
              </form>
            )}

            {modal === 'supplier' && (
              <form onSubmit={createSupplier} className="space-y-2.5 text-xs">
                <input name="company_name" required placeholder="Company Name *" className="w-full p-2 border rounded" />
                <div className="grid grid-cols-2 gap-2">
                  <input name="country" placeholder="Country (e.g. China)" className="p-2 border rounded" />
                  <input name="city" placeholder="City (e.g. Shenzhen)" className="p-2 border rounded" />
                </div>
                <input name="contact_person" placeholder="Contact Person" className="w-full p-2 border rounded" />
                <div className="grid grid-cols-3 gap-2">
                  <input name="email" placeholder="Email" className="p-2 border rounded" />
                  <input name="wechat" placeholder="WeChat" className="p-2 border rounded" />
                  <input name="whatsapp" placeholder="WhatsApp" className="p-2 border rounded" />
                </div>
                <input name="alibaba_url" placeholder="Alibaba URL" className="w-full p-2 border rounded" />
                <input name="made_in_china_url" placeholder="Made-in-China URL" className="w-full p-2 border rounded" />
                <input name="url_1688" placeholder="1688 URL" className="w-full p-2 border rounded" />
                <div className="grid grid-cols-2 gap-2">
                  <select name="supplier_type" className="p-2 border rounded"><option>Manufacturer</option><option>Trading Company</option><option>Distributor</option><option>Agent</option></select>
                  <select name="verification_status" className="p-2 border rounded"><option>Unknown</option><option>Contacted</option><option>Under Review</option><option>Verified</option></select>
                </div>
                <button className="w-full py-2.5 bg-blue-950 text-white font-semibold rounded">Save Supplier</button>
              </form>
            )}

            {modal === 'offer' && (
              <form onSubmit={createOffer} className="space-y-2.5 text-xs">
                <select name="case_id" defaultValue={selectedCaseId || ''} required className="w-full p-2 border rounded">
                  <option value="">Select Case *</option>
                  {cases.map((c) => <option key={c.id} value={c.id}>#{c.case_code} {c.title}</option>)}
                </select>
                <select name="supplier_id" required className="w-full p-2 border rounded">
                  <option value="">Select Supplier *</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.company_name}</option>)}
                </select>
                <input name="product_name" required placeholder="Product Name *" className="w-full p-2 border rounded" />
                <div className="grid grid-cols-2 gap-2">
                  <input name="exact_model" placeholder="Exact Model" className="p-2 border rounded" />
                  <input name="part_number" placeholder="Part Number" className="p-2 border rounded" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input name="unit_price" type="number" step="0.0001" required placeholder="Unit Price *" className="p-2 border rounded" />
                  <select name="currency" className="p-2 border rounded"><option>USD</option><option>CNY</option><option>EUR</option><option>HKD</option></select>
                  <input name="quantity" type="number" required placeholder="Quantity *" className="p-2 border rounded" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input name="moq" type="number" placeholder="MOQ" className="p-2 border rounded" />
                  <input name="shipping_cost" type="number" step="0.01" placeholder="Shipping" className="p-2 border rounded" />
                  <input name="incoterms" placeholder="Incoterms (EXW/FOB)" className="p-2 border rounded" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input name="lead_time" placeholder="Lead Time (e.g. 15 days)" className="p-2 border rounded" />
                  <input name="warranty" placeholder="Warranty" className="p-2 border rounded" />
                </div>
                <button className="w-full py-2.5 bg-blue-950 text-white font-semibold rounded">Save Offer</button>
              </form>
            )}

            {modal === 'task' && (
              <form onSubmit={createTask} className="space-y-2.5 text-xs">
                <input name="title" required placeholder="Task Title *" className="w-full p-2 border rounded" />
                <select name="case_id" className="w-full p-2 border rounded">
                  <option value="">Related Case (optional)</option>
                  {cases.map((c) => <option key={c.id} value={c.id}>#{c.case_code} {c.title}</option>)}
                </select>
                <select name="assigned_to" className="w-full p-2 border rounded">
                  <option value="">Assign To...</option>
                  {team.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select name="priority" className="p-2 border rounded"><option>Medium</option><option>High</option><option>Urgent</option><option>Low</option></select>
                  <input name="deadline" type="date" className="p-2 border rounded" />
                </div>
                <button className="w-full py-2.5 bg-blue-950 text-white font-semibold rounded">Create Task</button>
              </form>
            )}

            {modal === 'comm' && (
              <form onSubmit={addCommunication} className="space-y-2.5 text-xs">
                <select name="channel" className="w-full p-2 border rounded">
                  <option>WeChat</option><option>Alibaba</option><option>WhatsApp</option><option>Email</option><option>Phone</option><option>Other</option>
                </select>
                <input name="contact_person" placeholder="Contact Person" className="w-full p-2 border rounded" />
                <input name="summary" required placeholder="Message Summary *" className="w-full p-2 border rounded" />
                <textarea name="original_message" rows={2} placeholder="Original message (CN/EN)" className="w-full p-2 border rounded" />
                <textarea name="translation" rows={2} placeholder="Translation" className="w-full p-2 border rounded" />
                <button className="w-full py-2.5 bg-blue-950 text-white font-semibold rounded">Save Communication</button>
              </form>
            )}

            {modal === 'report' && (
              <form onSubmit={addReport} className="space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <input name="suppliers_found" type="number" placeholder="Suppliers Found" className="p-2 border rounded" />
                  <input name="suppliers_contacted" type="number" placeholder="Suppliers Contacted" className="p-2 border rounded" />
                  <input name="responses_received" type="number" placeholder="Responses Received" className="p-2 border rounded" />
                  <input name="offers_received" type="number" placeholder="Offers Received" className="p-2 border rounded" />
                </div>
                <input name="best_price_summary" placeholder="Best Available Quotation" className="w-full p-2 border rounded" />
                <input name="avg_price_summary" placeholder="Average Price Summary" className="w-full p-2 border rounded" />
                <textarea name="current_progress" required rows={2} placeholder="Current Progress *" className="w-full p-2 border rounded" />
                <textarea name="outstanding_questions" rows={2} placeholder="Outstanding Questions" className="w-full p-2 border rounded" />
                <textarea name="next_steps" rows={2} placeholder="Next Steps" className="w-full p-2 border rounded" />
                <button className="w-full py-2.5 bg-blue-950 text-white font-semibold rounded">Submit Report</button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
