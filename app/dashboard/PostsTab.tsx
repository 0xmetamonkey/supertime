'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Lock, FileText, Send, Trash2, Edit3, Loader2, Sparkles, Plus, Image as ImageIcon, Clock, Pin } from 'lucide-react';
import { useConfirmDialog } from '../components/ConfirmDialog';
import { useAlertDialog } from '../components/AlertDialog';
import { uploadMediaFile } from '../lib/mediaUpload';
import { formatTimeRemaining, postContentHasImage } from '../lib/feedTypes';

interface Post {
  id: string;
  title: string;
  content: string; // Markdown
  isLocked: boolean;
  isPermanent?: boolean;
  expiresAt?: number | null;
  imageExpired?: boolean;
  createdAt: number;
  imageUrl?: string;
  videoUrl?: string;
  audioUrl?: string;
}

export default function PostsTab({ username }: { username: string }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditorOpen, setIsEditorOpen] = useState(false);

  // Editor State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [isPermanent, setIsPermanent] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const { confirm, ConfirmDialog } = useConfirmDialog();
  const { alert: customAlert, AlertDialog } = useAlertDialog();

  useEffect(() => {
    fetchPosts();
    const onPostsUpdated = () => fetchPosts();
    window.addEventListener('supertime:posts-updated', onPostsUpdated);
    return () => window.removeEventListener('supertime:posts-updated', onPostsUpdated);
  }, [username]);

  const fetchPosts = async () => {
    try {
      const res = await fetch(`/api/user/posts?username=${username}`);
      const data = await res.json();
      setPosts(data.posts || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenEditor = (post?: Post) => {
    if (post) {
      setEditingId(post.id);
      setTitle(post.title);
      setContent(post.content);
      setIsLocked(post.isLocked);
      setIsPermanent(post.isPermanent === true || (!post.expiresAt && post.isPermanent !== false));
      setImageUrl(post.imageUrl || '');
    } else {
      setEditingId(null);
      setTitle('');
      setContent('');
      setIsLocked(false);
      setIsPermanent(false);
      setImageUrl('');
    }
    setIsEditorOpen(true);
  };

  const handleUploadImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0) return;
    const file = event.target.files[0];
    if (file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif')) {
      customAlert({
        title: 'GIF Not Allowed',
        message: 'GIFs are not allowed for cover image. Please upload a JPG, PNG, or WebP image.',
        variant: 'error',
      });
      event.target.value = '';
      return;
    }
    setIsUploading(true);
    try {
      const blob = await uploadMediaFile(file, file.name);
      setImageUrl(blob.url);
    } catch (e: any) {
      customAlert({
        title: 'Upload Failed',
        message: e?.message || 'Failed to upload image. Please try again.',
        variant: 'error',
      });
    } finally {
      event.target.value = '';
      setIsUploading(false);
    }
  };

  const handleSave = async () => {
    if (!title.trim() || (!content.trim() && !imageUrl)) {
      customAlert({
        title: 'Fields Required',
        message: 'Title and content (or a cover image) are required.',
        variant: 'warning',
      });
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch('/api/user/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert',
          post: {
            id: editingId || Date.now().toString(),
            title: title.trim(),
            content: content.trim(),
            isLocked,
            isPermanent,
            imageUrl
          }
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        await fetchPosts();
        setIsEditorOpen(false);
      } else {
        customAlert({
          title: 'Save Failed',
          message: data?.error || 'Failed to save the post. Please try again.',
          variant: 'error',
        });
      }
    } catch (e) {
      customAlert({
        title: 'Error',
        message: 'An error occurred while saving the post.',
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await confirm({
      title: 'Delete this post?',
      message: 'This will permanently remove the post and it cannot be recovered.',
      confirmLabel: 'Delete',
      cancelLabel: 'Keep it',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      const res = await fetch('/api/user/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', postId: id })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to delete the post.');
      }
      await fetchPosts();
    } catch (e: any) {
      customAlert({
        title: 'Delete Failed',
        message: e?.message || 'An error occurred while deleting the post.',
        variant: 'error',
      });
    }
  };

  if (loading) return <div className="p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-gray-400" /></div>;

  return (
    <div className="space-y-6">
      {!isEditorOpen ? (
        <>
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-xl font-semibold text-foreground">The Feast</h2>
              <p className="text-sm text-muted">Publish exclusive articles, thoughts, and updates.</p>
            </div>
            <button
              onClick={() => handleOpenEditor()}
              className="bg-foreground text-background px-5 py-2.5 rounded-xl font-medium text-sm hover:opacity-90 transition-opacity flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> New Post
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {posts.length === 0 ? (
              <div className="col-span-full py-16 text-center bg-surface border border-dashed border-border rounded-2xl">
                <FileText className="w-8 h-8 text-muted mx-auto mb-3 opacity-50" />
                <h3 className="text-foreground font-medium mb-1">No posts yet</h3>
                <p className="text-sm text-muted">Start writing your first post or share a recording from your archive.</p>
              </div>
            ) : (
              posts.map(post => (
                <div key={post.id} className="bg-surface border border-border p-5 rounded-2xl shadow-sm flex flex-col group">
                  {post.imageUrl && (
                    <img src={post.imageUrl} alt="" className="w-full h-32 object-cover rounded-xl mb-4" />
                  )}
                  {post.videoUrl && (
                    <video
                      src={post.videoUrl}
                      controls
                      playsInline
                      className="w-full max-h-56 bg-black object-contain rounded-xl mb-4"
                    />
                  )}
                  {post.audioUrl && (
                    <audio
                      src={post.audioUrl}
                      controls
                      className="w-full h-10 mb-4"
                    />
                  )}
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <h3 className="font-semibold text-foreground line-clamp-1 pr-2">{post.title}</h3>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {post.expiresAt && !post.isPermanent && !post.imageExpired && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-500/10 text-rose-500 tabular-nums"
                          suppressHydrationWarning
                        >
                          <Clock className="w-3 h-3" /> {formatTimeRemaining(post.expiresAt)}
                        </span>
                      )}
                      {post.imageExpired && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-background border border-border text-muted">
                          <Clock className="w-3 h-3" /> Expired
                        </span>
                      )}
                      {post.isLocked && <Lock className="w-4 h-4 text-amber-500 shrink-0" />}
                    </div>
                  </div>
                  <p className="text-sm text-muted line-clamp-2 mb-4 flex-1">
                    {post.content.replace(/!\[.*?\]\(.*?\)/g, '').replace(/<[^>]+>/g, '').replace(/[#*`_]/g, '').trim()}
                  </p>
                  
                  <div className="flex items-center justify-between border-t border-border pt-4 mt-auto">
                    <span className="text-xs text-muted font-medium">
                      {new Date(post.createdAt || parseInt(post.id) || Date.now()).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </span>
                    <div className="flex gap-2">
                      <button onClick={() => handleOpenEditor(post)} className="p-2 text-muted hover:text-foreground bg-background rounded-lg border border-border">
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(post.id)} className="p-2 text-muted hover:text-red-500 bg-background rounded-lg border border-border">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
          <div className="border-b border-border p-6 flex justify-between items-center bg-background/50">
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <FileText className="w-5 h-5 text-muted" /> 
              {editingId ? 'Edit Post' : 'New Post'}
            </h2>
            <div className="flex items-center gap-3">
              <button 
                onClick={() => setIsEditorOpen(false)}
                className="text-sm font-medium text-muted hover:text-foreground px-3 py-1.5"
              >
                Cancel
              </button>
              <button 
                onClick={handleSave}
                disabled={isSaving}
                className="bg-foreground text-background px-5 py-2 rounded-lg font-medium text-sm flex items-center gap-2 hover:opacity-90 disabled:opacity-50"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Publish
              </button>
            </div>
          </div>

          <div className="p-6 space-y-6">
            <div>
              <input
                type="text"
                placeholder="Post Title..."
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="w-full text-2xl font-bold bg-transparent border-none outline-none text-foreground placeholder:text-muted focus:ring-0 p-0"
              />
            </div>

            <div className="flex flex-wrap gap-3 items-center">
              <label className="flex items-center gap-2 px-4 py-2 bg-background border border-border rounded-xl cursor-pointer hover:bg-surface transition-colors">
                {isUploading ? <Loader2 className="w-4 h-4 animate-spin text-muted" /> : <ImageIcon className="w-4 h-4 text-muted" />}
                <span className="text-xs font-medium text-foreground">{imageUrl ? 'Change Cover' : 'Add Cover'}</span>
                <input type="file" accept="image/png, image/jpeg, image/webp" onChange={handleUploadImage} className="hidden" />
              </label>

              {postContentHasImage(content, imageUrl) && (
                <button
                  type="button"
                  onClick={() => setIsPermanent(!isPermanent)}
                  className={`flex items-center gap-2 px-4 py-2 border rounded-xl transition-colors text-xs font-medium cursor-pointer ${
                    isPermanent
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-400'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {isPermanent ? <Pin className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                  {isPermanent ? 'Keep photo permanently' : 'Photo expires in 24h'}
                </button>
              )}

              <button
                onClick={() => setIsLocked(!isLocked)}
                className={`flex items-center gap-2 px-4 py-2 border rounded-xl transition-colors text-xs font-medium ${
                  isLocked 
                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50 text-amber-700 dark:text-amber-400' 
                    : 'bg-background border-border text-foreground hover:bg-surface'
                }`}
              >
                {isLocked ? <Lock className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                {isLocked ? 'Locked for Subscribers' : 'Public'}
              </button>
            </div>

            {imageUrl && (
              <div className="relative inline-block group">
                <img src={imageUrl} alt="Cover" className="h-32 rounded-xl object-cover border border-border" />
                <button 
                  onClick={() => setImageUrl('')}
                  className="absolute top-2 right-2 p-1.5 bg-black/50 hover:bg-red-500 rounded-lg text-white opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}

            <div>
              <textarea
                placeholder="Write your content here... (Markdown supported)"
                value={content}
                onChange={e => setContent(e.target.value)}
                rows={15}
                className="w-full bg-background border border-border rounded-xl p-5 text-foreground placeholder:text-muted focus:border-foreground outline-none resize-y text-sm font-medium leading-relaxed"
              />
              <p className="text-[11px] text-muted mt-2">
                Tip: You can use standard Markdown like **bold**, *italic*, # Headings, and [links](url).
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {ConfirmDialog}
      {AlertDialog}
    </div>
  );
}
