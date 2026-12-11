"use client";

import { useState, useEffect, useRef } from "react";
import Link from "@/components/ui/Link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Upload, Search, Trash2, X, ChevronRight, Loader2,
  Image as ImageIcon, Grid, List, Check, Edit3,
  Download, ExternalLink, Info, FileText, Calendar, HardDrive, Plus, RefreshCw, Filter
} from "lucide-react";
import { adminApiUrl } from "@/lib/adminApi";
import { thumbUrl } from "@/lib/mediaThumb";

export default function MediaDashboard() {
  const [media, setMedia] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [uploading, setUploading] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all'); // "YYYY-MM" or "all"
  const [bulkMode, setBulkMode] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // A changed filter or search hides items; drop them from the selection so a bulk delete
  // only ever touches what is on screen.
  useEffect(() => { setSelectedIds([]); }, [search, typeFilter, monthFilter]);

  useEffect(() => {
    fetchMedia();
  }, []);

  const fetchMedia = async () => {
    try {
      const res = await fetch(adminApiUrl("/api/admin/media"));
      const data = await res.json().catch(() => null);
      setMedia(Array.isArray(data) ? data : []);
      if (!res.ok) alert(data?.error || "Failed to load media");
    } catch (err) {
      console.error("Failed to fetch media");
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    for (let i = 0; i < files.length; i++) {
      const formData = new FormData();
      formData.append('file', files[i]);
      try {
        const res = await fetch(adminApiUrl("/api/admin/media"), { method: "POST", body: formData });
        if (res.ok) {
          const newItem = await res.json();
          setMedia(prev => [newItem, ...prev]);
        } else {
          const errData = await res.json().catch(() => ({}));
          alert(errData.error || "Upload failed");
        }
      } catch (err: any) {
        console.error("Upload failed", err);
        alert(err?.message || "Upload failed");
      }
    }
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUpdateMetadata = async () => {
    if (!editingItem) return;
    try {
      const res = await fetch(adminApiUrl(`/api/admin/media/${editingItem._id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alt: editingItem.alt, title: editingItem.title, description: editingItem.description })
      });
      if (res.ok) {
        const updated = await res.json();
        setMedia(prev => prev.map(m => m._id === updated._id ? updated : m));
        setEditingItem(null);
      } else alert((await res.json().catch(() => ({}))).error || "Update failed");
    } catch (err) { alert("Update failed"); }
  };

  const handleDelete = async (ids: string[]) => {
    if (ids.length === 0) return;
    if (!confirm(`Permanently delete ${ids.length} item${ids.length === 1 ? '' : 's'}? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      const res = await fetch(adminApiUrl("/api/admin/media"), { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setMedia(prev => prev.filter(m => !ids.includes(m._id)));
        setSelectedIds([]);
        setBulkMode(false);
        if (editingItem && ids.includes(editingItem._id)) setEditingItem(null);
        if (Array.isArray(data?.keptInUse) && data.keptInUse.length > 0) {
          alert(`Removed from the library. These files are still used on the site, so the stored file was kept:\n\n${data.keptInUse.join('\n')}`);
        }
      } else alert((await res.json().catch(() => ({}))).error || "Delete failed");
    } catch (err) { alert("Delete failed"); }
    finally { setDeleting(false); }
  };

  const monthKey = (d: string | Date) => {
    const dt = new Date(d);
    return isNaN(dt.getTime()) ? '' : `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
  };
  // Months that actually have uploads, newest first, for the date filter.
  const monthOptions = Array.from(new Set(media.map(m => monthKey(m.createdAt)).filter(Boolean)))
    .sort((a, b) => b.localeCompare(a))
    .map(key => {
      const [y, mo] = key.split('-').map(Number);
      return { key, label: new Date(y, mo - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) };
    });

  const q = search.toLowerCase();
  const filteredMedia = media.filter(m => {
    const matchesSearch = !q ||
      m.name?.toLowerCase().includes(q) ||
      m.alt?.toLowerCase().includes(q) ||
      m.title?.toLowerCase().includes(q);
    const isVideo = String(m.type || '').startsWith('video/');
    const matchesType = typeFilter === 'all' || (typeFilter === 'video' ? isVideo : !isVideo);
    const matchesMonth = monthFilter === 'all' || monthKey(m.createdAt) === monthFilter;
    return matchesSearch && matchesType && matchesMonth;
  });

  const toggleSelected = (id: string) =>
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  const allVisibleSelected = filteredMedia.length > 0 && filteredMedia.every(m => selectedIds.includes(m._id));
  const toggleSelectAll = () =>
    setSelectedIds(allVisibleSelected ? [] : filteredMedia.map(m => m._id));
  const exitBulkMode = () => { setBulkMode(false); setSelectedIds([]); };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  if (loading) return <div className="flex h-screen items-center justify-center text-[#646970] font-serif">Loading Media...</div>;

  return (
    <div className="space-y-4">
      {/* WP Header Area */}
      <div className="flex items-center gap-4 mb-2">
        <h1 className="text-[23px] font-normal text-[#1d2327] font-serif m-0">Media Library</h1>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="bg-white border border-[#2271b1] text-[#2271b1] hover:bg-[#f6f7f7] hover:text-[#135e96] hover:border-[#135e96] px-3 py-1 text-[13px] rounded-[3px] transition-colors"
        >
          {uploading ? "Uploading..." : "Add New"}
        </button>
        <input type="file" multiple accept="image/*,video/mp4,video/webm,video/quicktime" className="hidden" ref={fileInputRef} onChange={handleUpload} />
      </div>

      {/* WP Toolbar Area */}
      <div className="flex items-center justify-between gap-4 py-2">
         <div className="flex items-center gap-2">
            <div className="flex border border-[#8c8f94] rounded-[3px] overflow-hidden">
               <button onClick={() => { setViewMode('grid'); exitBulkMode(); }} className={`p-1.5 ${viewMode === 'grid' ? 'bg-[#f0f0f1] text-black shadow-inner' : 'bg-white text-[#2c3338] hover:bg-[#f6f7f7]'}`}>
                  <Grid className="w-4 h-4" />
               </button>
               <button onClick={() => { setViewMode('list'); exitBulkMode(); }} className={`p-1.5 border-l border-[#8c8f94] ${viewMode === 'list' ? 'bg-[#f0f0f1] text-black shadow-inner' : 'bg-white text-[#2c3338] hover:bg-[#f6f7f7]'}`}>
                  <List className="w-4 h-4" />
               </button>
            </div>
            
            <select
              aria-label="Filter by type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | 'image' | 'video')}
              className="border border-[#8c8f94] bg-white text-[#2c3338] px-2 py-1 text-[13px] rounded-[3px]"
            >
               <option value="all">All media items</option>
               <option value="image">Images</option>
               <option value="video">Videos</option>
            </select>

            <select
              aria-label="Filter by date"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="border border-[#8c8f94] bg-white text-[#2c3338] px-2 py-1 text-[13px] rounded-[3px]"
            >
               <option value="all">All dates</option>
               {monthOptions.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select>

            {/* Grid view needs an explicit mode, because a click there normally opens the item.
                List view always has checkboxes, so the bulk bar shows as soon as something is ticked. */}
            {viewMode === 'grid' && !bulkMode && (
              <button
                onClick={() => setBulkMode(true)}
                className="bg-white border border-[#8c8f94] text-[#2c3338] hover:bg-[#f6f7f7] px-3 py-1 text-[13px] rounded-[3px]"
              >
                 Bulk select
              </button>
            )}
            {(bulkMode || (viewMode === 'list' && selectedIds.length > 0)) && (
              <>
                <button
                  onClick={() => handleDelete(selectedIds)}
                  disabled={selectedIds.length === 0 || deleting}
                  className="bg-[#d63638] border border-[#d63638] text-white hover:bg-[#b32d2e] disabled:opacity-50 disabled:cursor-not-allowed px-3 py-1 text-[13px] rounded-[3px]"
                >
                   {deleting ? 'Deleting...' : `Delete permanently${selectedIds.length ? ` (${selectedIds.length})` : ''}`}
                </button>
                {viewMode === 'grid' && (
                  <button onClick={toggleSelectAll} className="text-[13px] text-[#2271b1] hover:text-[#135e96]">
                     {allVisibleSelected ? 'Deselect all' : 'Select all'}
                  </button>
                )}
                <button
                  onClick={exitBulkMode}
                  className="bg-white border border-[#8c8f94] text-[#2c3338] hover:bg-[#f6f7f7] px-3 py-1 text-[13px] rounded-[3px]"
                >
                   Cancel
                </button>
              </>
            )}
         </div>

         <div className="flex items-center gap-2">
            <label className="text-[13px] text-[#2c3338]">Search</label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="border border-[#8c8f94] bg-white px-2 py-1 text-[13px] rounded-[3px] outline-none focus:border-[#2271b1] focus:ring-1 focus:ring-[#2271b1]"
            />
         </div>
      </div>

      {/* Media Grid / List */}
      <div className="min-h-[400px]">
         {filteredMedia.length === 0 ? (
           <div className="bg-white border border-[#c3c4c7] p-8 text-center text-[#50575e] text-[13px]">
              No media items found.
           </div>
         ) : viewMode === 'grid' ? (
           <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
              {filteredMedia.map((item) => (
                <div
                  key={item._id}
                  onClick={() => bulkMode ? toggleSelected(item._id) : setEditingItem(item)}
                  role={bulkMode ? 'checkbox' : undefined}
                  aria-checked={bulkMode ? selectedIds.includes(item._id) : undefined}
                  className={`relative aspect-square border-2 cursor-pointer group bg-[#f0f0f1] ${selectedIds.includes(item._id) ? 'border-[#2271b1] ring-2 ring-[#2271b1]' : 'border-transparent hover:border-[#2271b1]'} ${bulkMode && !selectedIds.includes(item._id) ? 'opacity-80' : ''}`}
                >
                   {item.type?.startsWith('video/') ? (
                     <video src={item.url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                   ) : (
                     <img src={thumbUrl(item.url, 400)} loading="lazy" decoding="async" className="w-full h-full object-cover" alt={item.alt} />
                   )}
                   {selectedIds.includes(item._id) && (
                     <div className="absolute top-1 right-1 bg-[#2271b1] text-white p-0.5 rounded-sm">
                        <Check className="w-3 h-3" />
                     </div>
                   )}
                </div>
              ))}
           </div>
         ) : (
           <div className="bg-white border border-[#c3c4c7] shadow-sm rounded-sm overflow-hidden">
              <table className="w-full text-left border-collapse">
                 <thead>
                    <tr className="border-b border-[#c3c4c7] text-[#1d2327] bg-white">
                       <th className="w-8 py-2 px-3"><input type="checkbox" aria-label="Select all" className="w-4 h-4" checked={allVisibleSelected} onChange={toggleSelectAll} /></th>
                       <th className="py-2 px-3 text-[14px] font-semibold">File</th>
                       <th className="py-2 px-3 text-[14px] font-semibold">Author</th>
                       <th className="py-2 px-3 text-[14px] font-semibold">Uploaded to</th>
                       <th className="py-2 px-3 text-[14px] font-semibold">Date</th>
                    </tr>
                 </thead>
                 <tbody className="text-[13px] text-[#2c3338]">
                    {filteredMedia.map((item, idx) => (
                       <tr key={item._id} className={`border-b border-[#f0f0f1] group ${idx % 2 === 0 ? "bg-[#f9f9f9]" : "bg-white"} hover:bg-[#f0f0f1]`}>
                          <td className="py-2 px-3 align-top"><input type="checkbox" aria-label={`Select ${item.name}`} className="w-4 h-4" checked={selectedIds.includes(item._id)} onChange={() => toggleSelected(item._id)} /></td>
                          <td className="py-2 px-3 align-top flex gap-3">
                             <div className="w-12 h-12 bg-[#f0f0f1] border border-[#c3c4c7] shrink-0">
                                {item.type?.startsWith('video/') ? (
                                  <video src={item.url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                                ) : (
                                  <img src={thumbUrl(item.url, 120)} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                                )}
                             </div>
                             <div>
                                <strong className="text-[#2271b1] block">{item.name}</strong>
                                <span className="text-[#646970] text-[12px]">{item.type.split('/')[1].toUpperCase()}</span>
                                <div className="flex items-center gap-2 mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                   <button onClick={() => setEditingItem(item)} className="text-[#2271b1] hover:underline text-[12px]">Edit</button>
                                   <span className="text-[#a7aaad]">|</span>
                                   <button onClick={() => handleDelete([item._id])} className="text-[#d63638] hover:underline text-[12px]">Delete Permanently</button>
                                   <span className="text-[#a7aaad]">|</span>
                                   <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-[#2271b1] hover:underline text-[12px]">View</a>
                                </div>
                             </div>
                          </td>
                          <td className="py-2 px-3 align-top text-[#2271b1] underline underline-offset-2">Admin</td>
                          <td className="py-2 px-3 align-top text-[#646970]">(Unattached)</td>
                          <td className="py-2 px-3 align-top text-[#646970]">{new Date(item.createdAt).toLocaleDateString()}</td>
                       </tr>
                    ))}
                 </tbody>
              </table>
           </div>
         )}
      </div>

      {/* WP-Style Attachment Details Modal */}
      <AnimatePresence>
         {editingItem && (
           <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setEditingItem(null)} className="absolute inset-0 bg-[#000000cc]" />
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
                className="relative w-full max-w-6xl h-[90vh] bg-white border border-[#c3c4c7] shadow-2xl flex flex-col lg:flex-row overflow-hidden"
              >
                 <button onClick={() => setEditingItem(null)} className="absolute top-2 right-2 z-10 p-2 bg-[#f6f7f7] hover:bg-[#d63638] hover:text-white border border-[#c3c4c7] rounded-sm transition-colors">
                    <X className="w-5 h-5" />
                 </button>

                 {/* Left: Preview */}
                 <div className="flex-1 bg-[#f0f0f1] flex items-center justify-center p-8 overflow-hidden">
                    {editingItem.type?.startsWith('video/') ? (
                      <video src={editingItem.url} controls preload="metadata" className="max-w-full max-h-full object-contain shadow-md" />
                    ) : (
                      <img src={thumbUrl(editingItem.url, 1600)} decoding="async" className="max-w-full max-h-full object-contain shadow-md" />
                    )}
                 </div>

                 {/* Right: Metadata Panel */}
                 <div className="w-full lg:w-80 bg-[#f6f7f7] border-l border-[#c3c4c7] p-4 overflow-y-auto space-y-6">
                    <div className="space-y-1">
                       <h2 className="text-[18px] font-bold text-[#1d2327]">Attachment Details</h2>
                       <p className="text-[12px] text-[#646970] font-medium border-b border-[#c3c4c7] pb-4 mb-4">
                          Uploaded on: {new Date(editingItem.createdAt).toLocaleDateString()}<br/>
                          File name: {editingItem.name}<br/>
                          File type: {editingItem.type}<br/>
                          File size: {formatSize(editingItem.size)}
                       </p>
                    </div>

                    <div className="space-y-4 text-[13px]">
                       <div className="space-y-1">
                          <label className="font-semibold block">Alt Text</label>
                           <textarea
                             value={editingItem.alt || ""}
                             onChange={(e) => setEditingItem({ ...editingItem, alt: e.target.value })}
                             className="w-full border border-[#c3c4c7] bg-white px-3 py-2 text-sm rounded-[3px] focus:border-[#2271b1] focus:ring-1 focus:ring-[#2271b1] outline-none shadow-sm transition-all"
                             rows={2}
                           />
                          <p className="text-[11px] text-[#646970]">Describe the purpose of the image. Leave empty if decorative. Applies when the image is next selected in an editor; pages already using it keep their current alt text.</p>
                       </div>

                       <div className="space-y-1">
                          <label className="font-semibold block">Title</label>
                           <input
                             type="text"
                             value={editingItem.title || ""}
                             onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })}
                             className="w-full border border-[#c3c4c7] bg-white px-3 py-2 text-sm rounded-[3px] focus:border-[#2271b1] focus:ring-1 focus:ring-[#2271b1] outline-none shadow-sm transition-all"
                           />
                       </div>

                       <div className="space-y-1">
                          <label className="font-semibold block">Description</label>
                           <textarea
                             value={editingItem.description || ""}
                             onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                             className="w-full border border-[#c3c4c7] bg-white px-3 py-2 text-sm rounded-[3px] focus:border-[#2271b1] focus:ring-1 focus:ring-[#2271b1] outline-none shadow-sm transition-all"
                             rows={3}
                           />
                       </div>

                       <div className="space-y-1 pt-4 border-t border-[#c3c4c7]">
                          <label className="font-semibold block">File URL:</label>
                          <div className="flex gap-1">
                             <input readOnly value={editingItem.url} className="flex-1 bg-[#f0f0f1] border border-[#c3c4c7] px-2 py-1 text-[11px] rounded-[3px]" />
                             <button onClick={() => { navigator.clipboard.writeText(editingItem.url); alert("URL Copied!"); }} className="bg-white border border-[#8c8f94] px-2 text-[11px] hover:bg-[#f6f7f7] rounded-[3px]">Copy</button>
                          </div>
                       </div>
                    </div>

                    <div className="pt-6 flex flex-col gap-2">
                       <button onClick={handleUpdateMetadata} className="bg-[#2271b1] text-white py-1.5 px-4 rounded-[3px] font-bold hover:bg-[#135e96] transition-colors">Save Details</button>
                       <button onClick={() => handleDelete([editingItem._id])} className="text-[#d63638] text-[13px] underline hover:no-underline">Delete Permanently</button>
                    </div>
                 </div>
              </motion.div>
           </div>
         )}
      </AnimatePresence>
    </div>
  );
}
