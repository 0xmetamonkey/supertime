/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, @next/next/no-img-element */
'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Globe,
  Instagram,
  Plus,
  Trash2,
  HelpCircle,
  MessageSquare,
  Save,
  Check,
  Upload,
  Monitor,
  Smartphone,
  Youtube,
  Twitter,
  User,
  Video,
  Play,
  Sparkles,
  Clock,
  PanelRightClose,
  PanelRightOpen,
  Compass,
  Rocket,
} from 'lucide-react';
import ProfileView from '../components/ProfileView';
import LaughsAvatar from '../components/LaughsAvatar';
import IntroVideoRecorderModal from '../components/IntroVideoRecorderModal';
import IntroVideoModal from '../components/IntroVideoModal';
import { useRouter } from 'next/navigation';
import { useAlertDialog } from '../components/AlertDialog';
import { useTheme } from '../components/ThemeProvider';
import {
  MoveDirection,
  MoveMeConfig,
  INWARD_MOVE_PRESETS,
  OUTWARD_MOVE_PRESETS,
} from '../lib/moveme';

interface ProfileEditorProps {
  username: string;
  initialSettings: {
    profileImage?: string;
    coverImage?: string;
    introVideo?: string;
    socials?: { instagram?: string; x?: string; youtube?: string; website?: string };
    faqs?: { id: string; question: string; answer: string }[];
    templates?: any[];
    products?: any[];
    displayName?: string;
    bio?: string;
    moveMe?: MoveMeConfig | null;
  };
}

export default function ProfileEditor({ username, initialSettings }: ProfileEditorProps) {
  const router = useRouter();
  const { accentColor } = useTheme();
  const [profileImage, setProfileImage] = useState(initialSettings.profileImage || '');
  const [coverImage, setCoverImage] = useState(initialSettings.coverImage || '');
  const [introVideo, setIntroVideo] = useState(initialSettings.introVideo || '');
  const [displayName, setDisplayName] = useState(initialSettings.displayName || '');
  const [bio, setBio] = useState(initialSettings.bio || '');
  const [moveDirection, setMoveDirection] = useState<MoveDirection>(initialSettings.moveMe?.direction || 'outward');
  const [moveDestination, setMoveDestination] = useState(initialSettings.moveMe?.destination || '');
  const [moveNote, setMoveNote] = useState(initialSettings.moveMe?.note || '');
  const [moveGoal, setMoveGoal] = useState(initialSettings.moveMe?.goalAmount ? String(initialSettings.moveMe.goalAmount) : '');
  const [socials, setSocials] = useState(initialSettings.socials || { instagram: '', x: '', youtube: '', website: '' });
  const [faqs, setFaqs] = useState<{ id: string; question: string; answer: string }[]>(initialSettings.faqs || []);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [showRecorderModal, setShowRecorderModal] = useState(false);
  const [showVideoPreviewModal, setShowVideoPreviewModal] = useState(false);

  // Keep state in sync if initialSettings updates
  useEffect(() => {
    if (initialSettings.coverImage !== undefined) {
      setCoverImage(initialSettings.coverImage || '');
    }
  }, [initialSettings.coverImage]);

  useEffect(() => {
    if (initialSettings.profileImage !== undefined) {
      setProfileImage(initialSettings.profileImage || '');
    }
  }, [initialSettings.profileImage]);

  useEffect(() => {
    if (initialSettings.introVideo !== undefined) {
      setIntroVideo(initialSettings.introVideo || '');
    }
  }, [initialSettings.introVideo]);

  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);
  const [newFaqQuestion, setNewFaqQuestion] = useState('');
  const [newFaqAnswer, setNewFaqAnswer] = useState('');
  const [showAddFaq, setShowAddFaq] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Preview mode: desktop or mobile
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('mobile');
  const [isPreviewCollapsed, setIsPreviewCollapsed] = useState(false);
  const { alert: customAlert, AlertDialog } = useAlertDialog();

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0) return;
    setIsUploading(true);
    const file = event.target.files[0];
    try {
      const response = await fetch(`/api/upload?filename=${encodeURIComponent(file.name)}`, { method: 'POST', body: file });
      if (!response.ok) throw new Error("Upload failed");
      const newBlob = await response.json();
      if (!newBlob.url) throw new Error("Upload response is missing url");
      setProfileImage(newBlob.url);
      // Auto-persist profile photo change
      await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileImage: newBlob.url })
      });
      router.refresh();
    } catch (e) {
      console.error("Profile photo upload failed:", e);
      customAlert({
        title: 'Upload Failed',
        message: 'Upload failed. Please try again.',
        variant: 'error',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveProfilePhoto = async () => {
    setProfileImage('');
    try {
      await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileImage: '' })
      });
      router.refresh();
    } catch (e) {
      console.error("Profile photo remove failed:", e);
    }
  };

  const handleCoverUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0) return;
    const file = event.target.files[0];
    if (file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif')) {
      customAlert({
        title: 'GIF Not Allowed',
        message: 'GIFs are not allowed for cover photo. Please upload a JPG, PNG, or WebP image.',
        variant: 'error',
      });
      event.target.value = '';
      return;
    }
    setIsUploadingCover(true);
    try {
      const response = await fetch(`/api/upload?filename=${encodeURIComponent(file.name)}`, { method: 'POST', body: file });
      if (!response.ok) throw new Error("Upload failed");
      const newBlob = await response.json();
      if (!newBlob.url) throw new Error("Upload response is missing url");
      setCoverImage(newBlob.url);
      // Auto-persist cover image change
      await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coverImage: newBlob.url })
      });
      router.refresh();
    } catch (e) {
      console.error("Cover photo upload failed:", e);
      customAlert({
        title: 'Upload Failed',
        message: 'Upload failed. Please try again.',
        variant: 'error',
      });
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleRemoveCover = async () => {
    setCoverImage('');
    try {
      await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coverImage: '' })
      });
      router.refresh();
    } catch (e) {
      console.error("Cover photo remove failed:", e);
    }
  };

  const handleVideoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0) return;
    const file = event.target.files[0];

    // Check size (max 50MB)
    if (file.size > 50 * 1024 * 1024) {
      customAlert({
        title: 'Video Too Large',
        message: 'Intro video must be under 50MB. Please trim or compress your file.',
        variant: 'error',
      });
      return;
    }

    setIsUploadingVideo(true);
    try {
      const filename = `intro-${username.toLowerCase()}-${Date.now()}.${file.name.split('.').pop() || 'mp4'}`;
      const response = await fetch(`/api/upload?filename=${encodeURIComponent(filename)}`, {
        method: 'POST',
        body: file,
      });

      if (!response.ok) throw new Error("Video upload failed");
      const newBlob = await response.json();
      if (!newBlob.url) throw new Error("Upload response is missing url");

      setIntroVideo(newBlob.url);
      await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ introVideo: newBlob.url })
      });
      router.refresh();
      customAlert({
        title: 'Intro Video Saved',
        message: 'Your intro video has been uploaded and is live on your profile!',
        variant: 'success',
      });
    } catch (e) {
      console.error("Intro video upload failed:", e);
      customAlert({
        title: 'Upload Failed',
        message: 'Intro video upload failed. Please try again.',
        variant: 'error',
      });
    } finally {
      setIsUploadingVideo(false);
    }
  };

  const handleRemoveVideo = async () => {
    setIntroVideo('');
    try {
      await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ introVideo: '' })
      });
      router.refresh();
    } catch (e) {
      console.error("Intro video remove failed:", e);
    }
  };

  const handleAddFaq = () => {
    if (!newFaqQuestion.trim() || !newFaqAnswer.trim()) return;
    setFaqs([...faqs, { id: Math.random().toString(36).slice(2, 9), question: newFaqQuestion.trim(), answer: newFaqAnswer.trim() }]);
    setNewFaqQuestion('');
    setNewFaqAnswer('');
    setShowAddFaq(false);
  };

  const handleUpdateFaq = (id: string, field: 'question' | 'answer', value: string) => {
    setFaqs(faqs.map(f => f.id === id ? { ...f, [field]: value } : f));
  };

  const handleDeleteFaq = (id: string) => {
    setFaqs(faqs.filter(f => f.id !== id));
    if (editingFaqId === id) setEditingFaqId(null);
  };

  const currentMoveMePreview: MoveMeConfig | null = moveDestination.trim()
    ? {
        direction: moveDirection,
        destination: moveDestination.trim(),
        note: moveNote.trim(),
        goalAmount: Number(moveGoal) > 0 ? Math.round(Number(moveGoal)) : 0,
        raisedAmount: initialSettings.moveMe?.raisedAmount || 0,
        supportersCount: initialSettings.moveMe?.supportersCount || 0,
      }
    : null;

  const saveProfile = async () => {
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          socials,
          profileImage,
          coverImage,
          introVideo,
          faqs,
          displayName,
          bio,
          moveMe: currentMoveMePreview,
        })
      });
      setSaveSuccess(true);
      router.refresh(); // Tells Next.js to re-fetch the server component state
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (e) {
      customAlert({
        title: 'Save Failed',
        message: 'Failed to save profile. Please try again.',
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-5 gap-8">
      {/* LEFT: EDIT FORM */}
      <div className={`${isPreviewCollapsed ? 'lg:col-span-5' : 'lg:col-span-3'} space-y-6 transition-all duration-300`}>
        {isPreviewCollapsed && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setIsPreviewCollapsed(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-border text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-surface transition-all shadow-2xs cursor-pointer active:scale-95"
            >
              <PanelRightOpen className="w-3.5 h-3.5 text-purple-500" />
              <span>Show Live Preview</span>
            </button>
          </div>
        )}
        {/* PROFILE IMAGE */}
        <div id="profile-photo-section" className="bg-white dark:bg-surface border border-gray-100 dark:border-border p-6 rounded-2xl shadow-sm transition-colors">
          <div className="mb-6">
            <h3 className="text-sm font-medium text-gray-900 dark:text-foreground flex items-center gap-2 mb-3">
              <Upload className="w-4 h-4 text-gray-400" /> Cover Photo
            </h3>
            <div className="relative w-full h-32 bg-gray-100 dark:bg-background border border-gray-200 dark:border-border rounded-xl overflow-hidden shadow-sm flex items-center justify-center">
              {coverImage ? (
                <img src={coverImage} className="w-full h-full object-cover" alt="Cover" />
              ) : (
                <span className="text-sm text-gray-400 font-medium">No cover photo</span>
              )}
              <div className="absolute bottom-3 right-3 flex items-center gap-2">
                {isUploadingCover ? (
                  <span className="bg-white/80 dark:bg-black/80 backdrop-blur-sm text-xs font-medium text-blue-500 px-3 py-1.5 rounded-lg animate-pulse">Uploading...</span>
                ) : (
                  <>
                    {coverImage && (
                      <button
                        type="button"
                        onClick={handleRemoveCover}
                        className="bg-white/90 dark:bg-black/80 backdrop-blur-md text-red-600 dark:text-red-400 text-xs font-medium px-3 py-1.5 rounded-lg cursor-pointer shadow-sm hover:opacity-90 transition-opacity"
                      >
                        Remove
                      </button>
                    )}
                    <label className="bg-white/90 dark:bg-black/80 backdrop-blur-md text-gray-900 dark:text-white text-xs font-medium px-3 py-1.5 rounded-lg cursor-pointer shadow-sm hover:opacity-90 transition-opacity">
                      {coverImage ? 'Change Cover' : 'Upload Cover'}
                      <input type="file" accept="image/png, image/jpeg, image/webp" onChange={handleCoverUpload} className="hidden" />
                    </label>
                  </>
                )}
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-2">Recommended: 1200x400. Max 5MB. JPG, PNG, WebP only (GIFs not allowed).</p>
          </div>

          <hr className="border-border my-6" />

          {/* Profile Photo */}
          <div className="mb-3">
            <h3 className="text-sm font-medium text-gray-900 dark:text-foreground flex items-center gap-2">
              <Upload className="w-4 h-4 text-gray-400" /> Profile Photo
            </h3>
          </div>
          <div className="flex items-center gap-6 p-5 bg-gray-50 dark:bg-background border border-gray-100 dark:border-border rounded-xl transition-colors">
            <div className="w-16 h-16 rounded-full bg-white dark:bg-surface border border-gray-200 dark:border-border overflow-hidden shrink-0 flex items-center justify-center shadow-sm">
              <LaughsAvatar src={profileImage} seed={displayName || 'artist'} alt="Profile" className="w-full h-full object-cover" />
            </div>
            <div className="space-y-2">
              {isUploading ? (
                <span className="text-xs font-medium text-blue-500 animate-pulse">Uploading...</span>
              ) : (
                <div className="flex items-center gap-2">
                  <label className="bg-gray-900 dark:bg-foreground text-white dark:text-background text-xs font-medium px-4 py-2 rounded-lg cursor-pointer inline-block hover:opacity-90 transition-opacity">
                    Change Photo
                    <input type="file" accept="image/*" onChange={handleUpload} className="hidden" />
                  </label>
                  {profileImage && (
                    <button
                      type="button"
                      onClick={handleRemoveProfilePhoto}
                      className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline px-2 py-1 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              )}
              <p className="text-xs text-gray-500">Max 5MB · JPG, PNG, WebP</p>
            </div>
          </div>
        </div>

        {/* 30-SECOND INTRO VIDEO */}
        <div id="intro-video-section" className="bg-white dark:bg-surface border border-gray-100 dark:border-border p-6 rounded-2xl shadow-sm transition-colors">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium text-gray-900 dark:text-foreground flex items-center gap-2">
              <Video className="w-4 h-4 text-purple-500" /> 30-Second Intro Video
            </h3>
            <span className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800/60 px-2.5 py-0.5 rounded-full flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Elevator Pitch
            </span>
          </div>
          <p className="text-xs text-gray-500 dark:text-muted mb-4 leading-relaxed">
            Record or upload a 30-second video introducing yourself, your craft, and what believers can book with you. Anyone can watch it directly by tapping your avatar story ring or intro button.
          </p>

          {introVideo ? (
            <div className="p-4 bg-gray-50 dark:bg-background border border-gray-100 dark:border-border rounded-xl transition-colors">
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="relative w-24 h-32 rounded-xl overflow-hidden bg-black border border-zinc-700 shrink-0 shadow-sm group">
                  <video
                    src={introVideo}
                    className="w-full h-full object-cover"
                    muted
                    playsInline
                  />
                  <button
                    type="button"
                    onClick={() => setShowVideoPreviewModal(true)}
                    className="absolute inset-0 bg-black/40 hover:bg-black/20 flex items-center justify-center transition-colors cursor-pointer"
                    title="Preview Video"
                  >
                    <div className="w-8 h-8 rounded-full bg-white/30 backdrop-blur-md text-white flex items-center justify-center shadow-md">
                      <Play className="w-4 h-4 ml-0.5 fill-white" />
                    </div>
                  </button>
                </div>

                <div className="space-y-2 text-center sm:text-left flex-1">
                  <div className="flex items-center justify-center sm:justify-start gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 px-2 py-0.5 rounded-md">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Active on Profile
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-zinc-400">
                    Your video introduction is ready and visible to all visitors.
                  </p>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowVideoPreviewModal(true)}
                      className="text-xs font-medium bg-gray-900 dark:bg-foreground text-white dark:text-background px-3 py-1.5 rounded-lg hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> Watch Intro
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRecorderModal(true)}
                      className="text-xs font-medium bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60 px-3 py-1.5 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/40 transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <Video className="w-3.5 h-3.5" /> Re-record
                    </button>
                    <label className="text-xs font-medium bg-gray-100 dark:bg-surface border border-gray-200 dark:border-border text-gray-800 dark:text-gray-200 px-3 py-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" /> Replace File
                      <input
                        type="file"
                        accept="video/mp4,video/quicktime,video/webm"
                        onChange={handleVideoUpload}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleRemoveVideo}
                      className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline px-2 py-1.5 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 bg-gray-50 dark:bg-background border border-dashed border-gray-200 dark:border-border rounded-xl text-center space-y-3 transition-colors">
              <div className="w-12 h-12 rounded-2xl bg-purple-100 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center mx-auto shadow-xs">
                <Video className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-semibold text-gray-900 dark:text-foreground">
                  No intro video yet
                </h4>
                <p className="text-xs text-gray-500 max-w-sm mx-auto">
                  Artists with a 30s video introduction see up to 3x higher session booking and belief rates.
                </p>
              </div>

              {isUploadingVideo ? (
                <div className="py-2 flex items-center justify-center gap-2 text-xs font-medium text-purple-600 animate-pulse">
                  <span className="w-2 h-2 rounded-full bg-purple-600 animate-ping" />
                  Uploading and optimizing your video...
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowRecorderModal(true)}
                    className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs shadow-sm shadow-purple-600/30 transition-all flex items-center gap-2 cursor-pointer active:scale-95"
                  >
                    <Video className="w-4 h-4" />
                    Record 30s Clip
                  </button>
                  <label className="px-4 py-2.5 rounded-xl bg-white dark:bg-surface border border-gray-200 dark:border-border text-gray-900 dark:text-foreground font-semibold text-xs hover:bg-gray-50 dark:hover:bg-zinc-800 transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95">
                    <Upload className="w-4 h-4 text-gray-400" />
                    Upload MP4 / WebM
                    <input
                      type="file"
                      accept="video/mp4,video/quicktime,video/webm"
                      onChange={handleVideoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
              <p className="text-[11px] text-gray-400">Max 50MB · Up to 30s recommended</p>
            </div>
          )}
        </div>

        {/* DISPLAY NAME */}
        <div className="bg-white dark:bg-surface border border-gray-100 dark:border-border p-6 rounded-2xl shadow-sm transition-colors">
          <div className="mb-4">
            <h3 className="text-sm font-medium text-gray-900 dark:text-foreground flex items-center gap-2">
              <User className="w-4 h-4 text-gray-400" /> Display Name
            </h3>
          </div>
          <div className="space-y-2">
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. John Doe"
              className="w-full bg-gray-50 dark:bg-background border border-gray-200 dark:border-border text-gray-900 dark:text-foreground px-4 py-3 rounded-xl text-sm font-medium outline-none focus:ring-1 focus:ring-blue-500 transition-all"
            />
            <p className="text-xs text-gray-500">Your full name displayed on explore cards and profile headers.</p>
          </div>

          <div className="mt-6 mb-4">
            <h3 className="text-sm font-medium text-gray-900 dark:text-foreground flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-gray-400" /> Bio / Description
            </h3>
          </div>
          <div className="space-y-2">
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="I love creating content about..."
              rows={3}
              className="w-full bg-gray-50 dark:bg-background border border-gray-200 dark:border-border text-gray-900 dark:text-foreground px-4 py-3 rounded-xl text-sm font-medium outline-none focus:ring-1 focus:ring-blue-500 transition-all resize-none"
            />
            <p className="text-xs text-gray-500">A short introduction about who you are and what you offer.</p>
          </div>
        </div>

        {/* MOVE ME (INWARD / OUTWARD) */}
        <div id="move-me-section" className="bg-white dark:bg-surface border border-gray-100 dark:border-border p-6 rounded-2xl shadow-sm transition-colors">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-gray-900 dark:text-foreground flex items-center gap-2">
              <Rocket className="w-4 h-4 text-emerald-500" /> Move Me (Inward / Outward)
            </h3>
            {moveDestination.trim() && (
              <button
                type="button"
                onClick={() => {
                  setMoveDestination('');
                  setMoveNote('');
                  setMoveGoal('');
                }}
                className="text-xs font-medium text-red-500 hover:underline cursor-pointer"
              >
                Clear Move
              </button>
            )}
          </div>
          <p className="text-xs text-gray-500 dark:text-muted mb-4 leading-relaxed">
            Replaces the generic tip jar. Tell believers if you&apos;re moving inwards (studio monitors, gear, craft) or outwards (Himachal, Goa, Mars) so they can donate directly toward your move.
          </p>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <button
              type="button"
              onClick={() => setMoveDirection('inward')}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                moveDirection === 'inward'
                  ? 'bg-amber-500/10 border-amber-500/50 text-gray-900 dark:text-foreground'
                  : 'bg-gray-50 dark:bg-background border-gray-200 dark:border-border text-gray-500 hover:text-gray-900 dark:hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-gray-900 dark:text-foreground mb-1">
                <Compass className="w-4 h-4 text-amber-500" />
                <span>Moving Inwards</span>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-muted">Studio monitors, gear, craft</p>
            </button>

            <button
              type="button"
              onClick={() => setMoveDirection('outward')}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                moveDirection === 'outward'
                  ? 'bg-emerald-500/10 border-emerald-500/50 text-gray-900 dark:text-foreground'
                  : 'bg-gray-50 dark:bg-background border-gray-200 dark:border-border text-gray-500 hover:text-gray-900 dark:hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-gray-900 dark:text-foreground mb-1">
                <Rocket className="w-4 h-4 text-emerald-500" />
                <span>Moving Outwards</span>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-muted">Himachal, Goa, Mars</p>
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1.5">
                {moveDirection === 'inward' ? 'What do you need inward?' : 'Where are you moving?'}
              </label>
              <input
                type="text"
                value={moveDestination}
                onChange={(e) => setMoveDestination(e.target.value)}
                placeholder={moveDirection === 'inward' ? 'e.g. Studio monitors' : 'e.g. Himachal, Goa, or Mars'}
                maxLength={120}
                className="w-full bg-gray-50 dark:bg-background border border-gray-200 dark:border-border text-gray-900 dark:text-foreground px-4 py-2.5 rounded-xl text-sm font-medium outline-none focus:ring-1 focus:ring-blue-500 transition-all"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {(moveDirection === 'inward' ? INWARD_MOVE_PRESETS : OUTWARD_MOVE_PRESETS).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setMoveDestination(preset)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-gray-50 dark:bg-background border border-gray-200 dark:border-border text-gray-600 dark:text-muted hover:text-gray-900 dark:hover:text-foreground transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-gray-500 block mb-1.5">Short Note (optional)</label>
                <input
                  type="text"
                  value={moveNote}
                  onChange={(e) => setMoveNote(e.target.value)}
                  placeholder={moveDirection === 'inward' ? 'For mixing the next record...' : 'Actually I want to go to Mars ;p'}
                  maxLength={280}
                  className="w-full bg-gray-50 dark:bg-background border border-gray-200 dark:border-border text-gray-900 dark:text-foreground px-3.5 py-2.5 rounded-xl text-sm font-medium outline-none focus:ring-1 focus:ring-blue-500 transition-all"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 block mb-1.5">Target Goal in ₹ (optional)</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-gray-400">₹</span>
                  <input
                    type="number"
                    min="0"
                    value={moveGoal}
                    onChange={(e) => setMoveGoal(e.target.value)}
                    placeholder="Open-ended if blank"
                    className="w-full bg-gray-50 dark:bg-background border border-gray-200 dark:border-border text-gray-900 dark:text-foreground pl-8 pr-3.5 py-2.5 rounded-xl text-sm font-medium outline-none focus:ring-1 focus:ring-blue-500 transition-all"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* SOCIALS */}
        <div id="social-links-section" className="bg-white dark:bg-surface border border-gray-100 dark:border-border p-6 rounded-2xl shadow-sm transition-colors">
          <div className="mb-6">
            <h3 className="text-sm font-medium text-gray-900 dark:text-foreground flex items-center gap-2">
              <Globe className="w-4 h-4 text-gray-400" /> Social Links
            </h3>
          </div>
          <div className="grid gap-3">
            {(['instagram', 'x', 'youtube', 'website'] as const).map((platform) => {
              let Icon = Globe;
              if (platform === 'instagram') Icon = Instagram;
              if (platform === 'youtube') Icon = Youtube;
              if (platform === 'x') Icon = Twitter;

              return (
                <div key={platform} className="bg-gray-50 dark:bg-background border border-gray-200 dark:border-border rounded-lg p-3 focus-within:ring-1 focus-within:ring-blue-500 transition-all flex items-center">
                  <Icon className={`w-4 h-4 mr-3 text-gray-400`} />
                  <input
                    type="text"
                    value={(socials as any)[platform] || ''}
                    onChange={(e) => setSocials({ ...socials, [platform]: e.target.value })}
                    className="bg-transparent border-none outline-none font-medium text-sm flex-1 text-gray-900 dark:text-foreground placeholder-gray-400"
                    placeholder={`${platform} handle or URL`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* FAQs */}
        <div id="faqs-section" className="bg-white dark:bg-surface border border-gray-100 dark:border-border p-6 rounded-2xl shadow-sm transition-colors">
          <div className="mb-6 flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-900 dark:text-foreground flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-gray-400" /> FAQs
            </h3>
            <button onClick={() => setShowAddFaq(true)} className="bg-gray-900 dark:bg-foreground text-white dark:text-background text-xs font-medium px-4 py-2 rounded-lg hover:opacity-90 transition-opacity flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Add FAQ
            </button>
          </div>
          <p className="text-sm text-gray-500 mb-6">These appear on your public profile to help visitors understand what you offer.</p>

          <AnimatePresence>
            {showAddFaq && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <div className="bg-gray-50 dark:bg-background border border-gray-100 dark:border-border p-5 rounded-xl mb-6 transition-colors">
                  <h4 className="text-sm font-medium text-gray-900 dark:text-foreground mb-4 flex items-center gap-2"><MessageSquare className="w-4 h-4 text-gray-400" /> New Question</h4>
                  <div className="space-y-4">
                    <div>
                      <label className="text-xs font-medium text-gray-500 block mb-1">Question</label>
                      <input type="text" value={newFaqQuestion} onChange={(e) => setNewFaqQuestion(e.target.value)} placeholder="e.g. What kind of sessions do you offer?" className="w-full bg-white dark:bg-surface border border-gray-200 dark:border-border rounded-lg px-3 py-2 text-sm font-medium outline-none focus:ring-1 focus:ring-blue-500 transition-all" />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-500 block mb-1">Answer</label>
                      <textarea value={newFaqAnswer} onChange={(e) => setNewFaqAnswer(e.target.value)} placeholder="Write a helpful answer..." rows={3} className="w-full bg-white dark:bg-surface border border-gray-200 dark:border-border rounded-lg px-3 py-2 text-sm font-medium outline-none focus:ring-1 focus:ring-blue-500 transition-all resize-none" />
                    </div>
                    <div className="flex gap-3 pt-2">
                      <button onClick={() => { setShowAddFaq(false); setNewFaqQuestion(''); setNewFaqAnswer(''); }} className="flex-1 py-2 font-medium text-gray-500 hover:text-gray-900 dark:hover:text-foreground text-sm transition-colors">Cancel</button>
                      <button onClick={handleAddFaq} disabled={!newFaqQuestion.trim() || !newFaqAnswer.trim()} className="flex-1 bg-blue-500 text-white py-2 rounded-lg font-medium text-sm hover:bg-blue-600 transition-colors disabled:opacity-50">Add Question</button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="space-y-3">
            {faqs.map((faq, idx) => (
              <div key={faq.id} className="group bg-gray-50 dark:bg-background border border-gray-100 dark:border-border rounded-xl overflow-hidden transition-colors">
                <div className="flex items-start gap-4 p-5">
                  <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400 flex items-center justify-center font-medium text-xs shrink-0 mt-0.5">{idx + 1}</div>
                  <div className="flex-1 min-w-0">
                    {editingFaqId === faq.id ? (
                      <div className="space-y-3">
                        <input type="text" value={faq.question} onChange={(e) => handleUpdateFaq(faq.id, 'question', e.target.value)} className="w-full bg-white dark:bg-surface border border-gray-200 dark:border-border rounded-lg px-3 py-2 text-sm font-medium outline-none focus:ring-1 focus:ring-blue-500" />
                        <textarea value={faq.answer} onChange={(e) => handleUpdateFaq(faq.id, 'answer', e.target.value)} rows={3} className="w-full bg-white dark:bg-surface border border-gray-200 dark:border-border rounded-lg px-3 py-2 text-sm font-medium outline-none focus:ring-1 focus:ring-blue-500 resize-none" />
                        <button onClick={() => setEditingFaqId(null)} className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300">Done Editing</button>
                      </div>
                    ) : (
                      <div>
                        <h4 className="font-medium text-gray-900 dark:text-foreground text-sm">{faq.question}</h4>
                        <p className="text-sm text-gray-500 mt-1 leading-relaxed">{faq.answer}</p>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <button onClick={() => setEditingFaqId(editingFaqId === faq.id ? null : faq.id)} className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-foreground transition-colors text-xs font-medium">✎</button>
                    <button onClick={() => handleDeleteFaq(faq.id)} className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-500 transition-colors"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              </div>
            ))}
            {faqs.length === 0 && !showAddFaq && (
              <div className="border border-dashed border-gray-200 dark:border-gray-800 rounded-xl p-12 text-center">
                <HelpCircle className="w-10 h-10 text-gray-300 dark:text-gray-700 mx-auto mb-4" />
                <p className="text-sm font-medium text-gray-900 dark:text-foreground">No FAQs yet</p>
                <p className="text-sm text-gray-500 mt-1">Add questions your visitors frequently ask</p>
              </div>
            )}
          </div>
        </div>

        {/* SAVE BUTTON */}
        <div className="flex justify-end pt-2">
          <button onClick={saveProfile} disabled={isSaving} className={`flex items-center gap-2 px-6 py-2.5 rounded-lg font-medium text-sm transition-all disabled:opacity-50 ${saveSuccess ? 'bg-green-500 text-white' : 'bg-gray-900 dark:bg-foreground text-white dark:text-background hover:opacity-90'}`}>
            {saveSuccess ? <><Check className="w-4 h-4" /> Saved</> : isSaving ? 'Saving...' : <><Save className="w-4 h-4" /> Save Profile</>}
          </button>
        </div>
      </div>

      {/* RIGHT: LIVE PREVIEW with Desktop/Mobile toggle */}
      {!isPreviewCollapsed && (
        <div className="lg:col-span-2 transition-all duration-300">
          <div className="sticky top-28">
            {/* Toggle Bar */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-gray-500">Live Preview</span>
                <button
                  type="button"
                  onClick={() => setIsPreviewCollapsed(true)}
                  className="p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                  title="Collapse live preview"
                  aria-label="Collapse live preview"
                >
                  <PanelRightClose className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">
                <button
                  onClick={() => setPreviewMode('desktop')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-all ${previewMode === 'desktop' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-300'}`}
                >
                  <Monitor className="w-3.5 h-3.5" /> Desktop
                </button>
                <button
                  onClick={() => setPreviewMode('mobile')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-all ${previewMode === 'mobile' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-300'}`}
                >
                  <Smartphone className="w-3.5 h-3.5" /> Mobile
                </button>
              </div>
            </div>

            {/* Preview Container */}
            <div className={`mx-auto transition-all duration-300 ${previewMode === 'mobile' ? 'max-w-[320px]' : 'w-full'}`}>
              <div className={`border border-gray-200 dark:border-gray-800 bg-white dark:bg-surface shadow-xl overflow-hidden overflow-y-auto custom-scrollbar ${previewMode === 'mobile' ? 'rounded-[2rem] max-h-[600px] border-4' : 'rounded-xl max-h-[700px]'}`}>
                {/* Browser / Phone chrome bar */}
                <div className="bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-800 px-4 py-3 flex items-center gap-2">
                  {previewMode === 'mobile' ? (
                    <div className="flex items-center justify-center w-full">
                      <span className="text-xs font-medium text-gray-400">supertime.wtf/{username}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex gap-1.5">
                        <div className="w-3 h-3 rounded-full bg-red-400/80" />
                        <div className="w-3 h-3 rounded-full bg-yellow-400/80" />
                        <div className="w-3 h-3 rounded-full bg-green-400/80" />
                      </div>
                      <div className="flex-1 bg-white dark:bg-black/50 border border-gray-200 dark:border-gray-800 rounded-md px-3 py-1 mx-4 text-center">
                        <span className="text-xs font-medium text-gray-500">supertime.wtf/{username}</span>
                      </div>
                    </>
                  )}
                </div>

                <ProfileView
                  username={username}
                  profileImage={profileImage}
                  coverImage={coverImage}
                  introVideo={introVideo}
                  socials={socials}
                  faqs={faqs}
                  templates={initialSettings.templates || []}
                  products={initialSettings.products || []}
                  bio={bio}
                  displayName={displayName}
                  moveMe={currentMoveMePreview}
                  accentColor={accentColor}
                  isPreview={true}
                  isLive={true}
                />
              </div>
            </div>

            {/* Helper text */}
            <p className="text-xs font-medium text-gray-400 text-center mt-4">
              Changes update in real time as you edit
            </p>
          </div>
        </div>
      )}

      {/* Intro Video Webcam Recorder Modal */}
      <IntroVideoRecorderModal
        isOpen={showRecorderModal}
        onClose={() => setShowRecorderModal(false)}
        username={username}
        onSuccess={async (videoUrl) => {
          setIntroVideo(videoUrl);
          try {
            await fetch('/api/studio/update', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ introVideo: videoUrl })
            });
            router.refresh();
            customAlert({
              title: 'Intro Video Saved',
              message: 'Your recorded 30s intro is now live on your profile!',
              variant: 'success',
            });
          } catch (e) {
            console.error('Failed to auto-persist recorded video:', e);
          }
        }}
      />

      {/* Intro Video Story / Reel Preview Modal */}
      <IntroVideoModal
        isOpen={showVideoPreviewModal}
        onClose={() => setShowVideoPreviewModal(false)}
        videoUrl={introVideo}
        username={username}
        profileImage={profileImage}
        displayName={displayName}
        bio={bio}
      />

      {AlertDialog}
    </div>
  );
}
