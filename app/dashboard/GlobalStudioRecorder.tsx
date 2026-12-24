/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, react-hooks/exhaustive-deps, @next/next/no-img-element, jsx-a11y/alt-text */
'use client';

import React, { useState, useRef, useEffect, Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mic,
  Square,
  Loader2,
  Camera,
  Image as ImageIcon,
  X,
  Send,
  ChevronDown,
  Sparkles,
  Pause,
  Play,
  Music,
  PenTool,
  Command,
  Shuffle,
  Clock,
  Pin,
} from 'lucide-react';
import { uploadMediaFile } from '../lib/mediaUpload';

interface MediaBlock {
  id: string;
  type: 'image' | 'video';
  url: string;
}
import { useAlertDialog } from '../components/AlertDialog';
import ImagineButtonVisual from '../components/ImagineButtonIcon';

type ImagineMood = 'obsidian' | 'parchment' | 'nocturne';

const IMAGINE_MOODS: Array<{ id: ImagineMood; label: string; dot: string }> = [
  { id: 'obsidian', label: 'Obsidian', dot: '#18181b' },
  { id: 'parchment', label: 'Parchment', dot: '#F1EBDD' },
  { id: 'nocturne', label: 'Nocturne', dot: '#312e81' },
];

const BRAINSTORM_SPARKS = [
  {
    label: 'Conversation spark',
    text: 'Imagine a 3-minute talk with someone from another city about ',
  },
  {
    label: 'Studio note',
    text: 'Late-night studio thought: what if Supertime felt more like ',
  },
  {
    label: 'Visual concept',
    text: 'Frame idea — Parchment backdrop, crisp monochrome light, ',
  },
  {
    label: 'Sound & rhythm',
    text: 'Tonight’s rhythm feels unhurried, minimal, and alive: ',
  },
];

const SLASH_COMMANDS = [
  { id: 'flow', icon: PenTool, desc: 'Focus on writing', hotkey: 'f' },
  { id: 'record', icon: Mic, desc: 'Capture voice note', hotkey: 'r' },
  { id: 'cinema', icon: Camera, desc: 'Record a video', hotkey: 'c' },
  { id: 'imagine', icon: ImageIcon, desc: 'Take a photo', hotkey: 'i' },
  { id: 'music', icon: Music, desc: 'Live code a beat', hotkey: 'm' },
  { id: 'media', icon: ImageIcon, desc: 'Upload media file', hotkey: 'u' },
];

function GlobalStudioRecorderInner({ username }: { username: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Pad States
  const [isExpanded, setIsExpanded] = useState(false);
  const [imagineMood, setImagineMood] = useState<ImagineMood>('obsidian');
  const [sparkIndex, setSparkIndex] = useState(0);
  const { alert: customAlert, AlertDialog } = useAlertDialog();
  const [draftText, setDraftText] = useState('');
  const [mediaBlocks, setMediaBlocks] = useState<MediaBlock[]>([]);
  const [keepMediaPermanent, setKeepMediaPermanent] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  // Music Mode State
  const [isMusicMode, setIsMusicMode] = useState(false);
  const [isPlayingMusic, setIsPlayingMusic] = useState(false);
  
  // Slash Command States
  const [activeCommandQuery, setActiveCommandQuery] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  // Audio Recording States
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Refs for stale closures in event listeners
  const isRecordingRef = useRef(false);
  const isPausedRef = useRef(false);

  useEffect(() => {
    isRecordingRef.current = isRecording;
    isPausedRef.current = isPaused;
  }, [isRecording, isPaused]);

  // Listen for toggle events dispatched by the mobile BottomNav Imagine button
  useEffect(() => {
    const onToggle = () => setIsExpanded((prev) => !prev);
    const onOpen = () => setIsExpanded(true);
    window.addEventListener('supertime:toggle-imagine', onToggle);
    window.addEventListener('supertime:open-imagine', onOpen);
    return () => {
      window.removeEventListener('supertime:toggle-imagine', onToggle);
      window.removeEventListener('supertime:open-imagine', onOpen);
    };
  }, []);

  // Broadcast active draft/recording state so mobile BottomNav stays in sync
  const hasActiveDraft = Boolean(draftText.trim() || mediaBlocks.length > 0 || isRecording);
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('supertime:imagine-state', {
        detail: { isExpanded, hasActiveDraft, isRecording },
      })
    );
  }, [isExpanded, hasActiveDraft, isRecording]);

  const currentTab = searchParams?.get('tab');
  const chatTo = searchParams?.get('to');
  const isImmersiveRoute =
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/roulette') ||
    pathname?.startsWith('/hourglass') ||
    pathname?.startsWith('/supertalks') ||
    pathname?.startsWith('/talktime') ||
    pathname?.startsWith('/studio/room') ||
    pathname?.startsWith('/sign-in') ||
    pathname?.startsWith('/sign-up') ||
    (pathname === '/dashboard' && currentTab === 'inbox' && Boolean(chatTo));

  const hasImageBlock = mediaBlocks.some((b) => b.type === 'image');

  // Speech Recognition
  const recognitionRef = useRef<any>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const textBeforeRecordingRef = useRef('');

  // Camera States
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isVideoRecording, setIsVideoRecording] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRecorderRef = useRef<MediaRecorder | null>(null);
  const cameraChunksRef = useRef<BlobPart[]>([]);

  // Audio Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [draftText, isExpanded, interimTranscript]);

  // Init Speech Recognition
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onresult = (event: any) => {
          let interim = '';
          let final = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              final += event.results[i][0].transcript;
            } else {
              interim += event.results[i][0].transcript;
            }
          }
          if (final) {
            setDraftText(prev => prev + (prev.endsWith(' ') || prev.length === 0 ? '' : ' ') + final.trim() + ' ');
          }
          setInterimTranscript(interim);
        };

        recognition.onerror = (e: any) => {
          console.error("Speech recognition error:", e.error);
        };

        recognition.onend = () => {
          if (isRecordingRef.current && !isPausedRef.current) {
            try { recognition.start(); } catch (e) { }
          }
        };

        recognitionRef.current = recognition;
      }
    }
  }, []);

  // Timer Logic
  useEffect(() => {
    if (isRecording && !isPaused) {
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRecording, isPaused]);

  // Esc Key Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isExpanded) {
        setIsExpanded(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExpanded, activeCommandQuery]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Clean up on unmount
  useEffect(() => {
    return () => {
      stopRecording();
      closeCamera();
    };
  }, []);

  // Fix: Attach stream to video element when it becomes available
  useEffect(() => {
    if (isCameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [isCameraOpen]);

  // -- Camera Functions --
  const openCamera = async () => {
    try {
      // Request both video and audio so we can record video clips with sound
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      setIsCameraOpen(true);
    } catch (err) {
      alert("Could not access camera.");
    }
  };

  const closeCamera = () => {
    if (isVideoRecording) {
      stopVideoRecording();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  const takePhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/jpeg', 0.88);
      setMediaBlocks(prev => [...prev, { id: Math.random().toString(36).substring(7), type: 'image', url }]);
      closeCamera();
    }
  };

  const startVideoRecording = () => {
    if (!streamRef.current) return;
    cameraChunksRef.current = [];
    const recorder = new MediaRecorder(streamRef.current);
    cameraRecorderRef.current = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) cameraChunksRef.current.push(e.data);
    };

    recorder.onstop = () => {
      const mimeType = recorder.mimeType || 'video/webm';
      const blob = new Blob(cameraChunksRef.current, { type: mimeType });
      const url = URL.createObjectURL(blob);
      setMediaBlocks(prev => [...prev, { id: Math.random().toString(36).substring(7), type: 'video', url }]);
      closeCamera();
    };

    recorder.start(1000);
    setIsVideoRecording(true);
  };

  const stopVideoRecording = () => {
    if (cameraRecorderRef.current && cameraRecorderRef.current.state !== 'inactive') {
      cameraRecorderRef.current.stop();
    }
    setIsVideoRecording(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const type = file.type.startsWith('video/') ? 'video' : 'image';
    setMediaBlocks(prev => [...prev, { id: Math.random().toString(36).substring(7), type, url }]);
  };

  // -- Background Audio Recording Functions --
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true }
      });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorder.start(1000);
      setIsRecording(true);
      setIsPaused(false);
      setRecordingTime(0);
      textBeforeRecordingRef.current = draftText;

      if (recognitionRef.current) {
        try { recognitionRef.current.start(); } catch (e) {
          console.error("Failed to start speech recognition", e);
        }
      }
    } catch (err) {
      console.error("Error accessing microphone:", err);
      customAlert({
        title: 'Microphone Error',
        message: 'Could not access microphone.',
        variant: 'error',
      });
    }
  };

  // const drawVisualizer = () => {
  //   if (!canvasRef.current || !analyserRef.current || !dataArrayRef.current) return;
  //   animationFrameRef.current = requestAnimationFrame(drawVisualizer);

  //   const canvas = canvasRef.current;
  //   const canvasCtx = canvas.getContext('2d');
  //   if (!canvasCtx) return;

  //   const width = canvas.width;
  //   const height = canvas.height;

  //   analyserRef.current.getByteFrequencyData(dataArrayRef.current as any);
  //   canvasCtx.clearRect(0, 0, width, height);

  //   const barWidth = (width / dataArrayRef.current.length) * 2.5;
  //   let barHeight;
  //   let x = 0;

  //   for (let i = 0; i < dataArrayRef.current.length; i++) {
  //     barHeight = dataArrayRef.current[i] / 2;
  //     canvasCtx.fillStyle = `rgb(${barHeight + 100}, 50, 50)`;
  //     canvasCtx.fillRect(x, height - barHeight / 2, barWidth, barHeight / 2);
  //     x += barWidth + 1;
  //   }
  // };

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      // setDuration(prev => prev + 1);
    }, 1000);
  };

  const togglePause = () => {
    if (mediaRecorderRef.current) {
      if (isPaused) {
        mediaRecorderRef.current.resume();
        if (recognitionRef.current) recognitionRef.current.start();
        startTimer();
        setIsPaused(false);
      } else {
        mediaRecorderRef.current.pause();
        if (recognitionRef.current) recognitionRef.current.stop();
        if (timerRef.current) clearInterval(timerRef.current);
        setIsPaused(true);
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      if (mediaRecorderRef.current.stream) {
        mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      }
    }
    setIsRecording(false);
    setIsPaused(false);
    setInterimTranscript('');
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (e) { }
    }
  };

  const pauseRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
    }
    setIsPaused(true);
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (e) { }
    }
  };

  const resumeRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
      mediaRecorderRef.current.resume();
    }
    setIsPaused(false);
    if (recognitionRef.current) {
      try { recognitionRef.current.start(); } catch (e) { }
    }
  };

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  // -- Publish --
  const executeSlashCommand = (cmdId: string) => {
    console.log("Executing Slash Command:", cmdId);
    
    // 1. Remove the command text from the draft
    setDraftText(prev => prev.replace(/(?:^|\s)\/[a-zA-Z]*$/, ''));
    setActiveCommandQuery(null);
    setSelectedIndex(0);

    // 2. Add a tiny delay to allow state and focus to settle before triggering native APIs
    setTimeout(() => {
      try {
        if (cmdId === 'flow') {
          setIsMusicMode(false);
          if (typeof window !== 'undefined') (window as any).hush?.();
          textareaRef.current?.focus();
        } else if (cmdId === 'record') {
          if (!isRecording) startRecording();
        } else if (cmdId === 'cinema' || cmdId === 'imagine') {
          openCamera();
        } else if (cmdId === 'media') {
          fileInputRef.current?.click();
        } else if (cmdId === 'music') {
          setIsMusicMode(true);
          // Inject Strudel engine dynamically if not present
          if (typeof document !== 'undefined' && !document.getElementById('strudel-script')) {
            const script = document.createElement('script');
            script.id = 'strudel-script';
            script.src = 'https://unpkg.com/@strudel/web@latest';
            document.body.appendChild(script);
          }
          if (!draftText) {
            setDraftText('s("bd sn").fast(2).play()');
          }
        }
      } catch (err) {
        console.error(`Error executing command ${cmdId}:`, err);
      }
    }, 50);
  };

  const handlePublish = async () => {
    if (!draftText.trim() && mediaBlocks.length === 0 && (!isRecording && audioChunksRef.current.length === 0)) {
      setIsExpanded(false);
      return;
    }

    setIsSaving(true);
    let finalAudioUrl = "";
    let finalDraftText = draftText.trim();

    try {
      if (isRecording || audioChunksRef.current.length > 0) {
        stopRecording();
        await new Promise(r => setTimeout(r, 200));

        if (audioChunksRef.current.length > 0) {
          const mimeType = mediaRecorderRef.current?.mimeType || 'audio/webm';
          const extension = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('mp3') ? 'mp3' : 'webm';
          const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });

          const uploadData = await uploadMediaFile(audioBlob, `flow_audio_${Date.now()}.${extension}`);
          finalAudioUrl = uploadData.url;

          // Groq Finalization (Hybrid Method)
          try {
            const groqFormData = new FormData();
            groqFormData.append('file', audioBlob, 'audio.' + extension);
            const groqRes = await fetch('/api/transcribe', {
              method: 'POST',
              body: groqFormData
            });
            if (groqRes.ok) {
              const groqData = await groqRes.json();
              if (groqData.transcript) {
                // Completely replace the spoken part with the perfectly punctuated Groq transcript
                finalDraftText = textBeforeRecordingRef.current + (textBeforeRecordingRef.current ? '\n\n' : '') + groqData.transcript;
              }
            }
          } catch (e) {
            console.error("Groq Transcribe failed", e);
          }
        }
      }

      // Process and upload Media Blocks
      let mediaMarkdown = "";
      if (mediaBlocks.length > 0) {
        for (const block of mediaBlocks) {
          const res = await fetch(block.url);
          const blob = await res.blob();
          const fallbackExt = block.type === 'video' ? 'webm' : 'jpg';
          const filename = `flow_media_${Date.now()}_${Math.random().toString(36).substring(7)}.${fallbackExt}`;

          const data = await uploadMediaFile(blob, filename);
          if (block.type === 'image') {
            mediaMarkdown += `\n\n![Image](${data.url})`;
          } else {
            mediaMarkdown += `\n\n<video src="${data.url}" controls controlsList="nodownload" playsinline style="max-width:100%; border-radius:12px;"></video>`;
          }
        }
      }

      const cleanText = finalDraftText.trim();
      const postTitle = cleanText ? cleanText.split(/\s+/).slice(0, 6).join(' ') + (cleanText.split(/\s+/).length > 6 ? '...' : '') : `Post ${new Date().toLocaleDateString()}`;
      const finalContent = `${cleanText}${mediaMarkdown}`.trim();

      if (!finalContent && !finalAudioUrl) {
        throw new Error('Add text, media, or audio before publishing.');
      }

      const postRes = await fetch('/api/user/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert',
          post: {
            id: Date.now().toString(),
            title: postTitle,
            content: finalContent,
            audioUrl: finalAudioUrl,
            isLocked: false,
            isPermanent: keepMediaPermanent,
          }
        })
      });

      const postData = await postRes.json().catch(() => ({}));
      if (!postRes.ok) {
        throw new Error(postData?.error || 'Post creation failed');
      }

      const publishedWithImage = mediaBlocks.some((b) => b.type === 'image');
      const wasPermanent = keepMediaPermanent;
      setDraftText('');
      setMediaBlocks([]);
      audioChunksRef.current = [];
      setKeepMediaPermanent(false);
      setIsExpanded(false);
      window.dispatchEvent(new CustomEvent('supertime:posts-updated'));
      customAlert({
        title: 'Post Published',
        message: publishedWithImage
          ? wasPermanent
            ? 'Your post and photo are live on your profile.'
            : 'Your post is live on your profile (photo stays live 24h).'
          : 'Your post is live on your profile.',
        variant: 'success',
      });
    } catch (err: any) {
      console.error("Save error:", err);
      customAlert({
        title: 'Publish Failed',
        message: err?.message || 'Failed to publish post. Please try again.',
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const applyBrainstormSpark = (textToInsert?: string) => {
    const nextIdx = (sparkIndex + 1) % BRAINSTORM_SPARKS.length;
    const chosen = textToInsert ?? BRAINSTORM_SPARKS[sparkIndex].text;
    if (!textToInsert) setSparkIndex(nextIdx);
    setIsMusicMode(false);
    setDraftText((prev) => {
      if (!prev.trim()) return chosen;
      return `${prev.trimEnd()}\n\n${chosen}`;
    });
    setTimeout(() => textareaRef.current?.focus(), 20);
  };

  const activeCanvasStyle = isMusicMode
    ? 'bg-indigo-950/95 text-white'
    : imagineMood === 'parchment'
    ? 'bg-[#F1EBDD]/98 text-[#1D160B]'
    : imagineMood === 'nocturne'
    ? 'bg-[#11131d]/95 text-white'
    : 'bg-[#09090b]/95 text-white';

  const isLightPaper = !isMusicMode && imagineMood === 'parchment';

  return (
    <>
      {/* Immersive Frictionless Imagine Workspace */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className={`fixed inset-0 z-[200] backdrop-blur-3xl flex flex-col justify-between overflow-hidden transition-colors duration-500 ${activeCanvasStyle}`}
            onTouchStart={(e) => {
              (window as any).touchStartY = e.touches[0].clientY;
            }}
            onTouchEnd={(e) => {
              const touchEndY = e.changedTouches[0].clientY;
              const startY = (window as any).touchStartY || 0;
              if (touchEndY - startY > 150) setIsExpanded(false);
            }}
          >
            {/* Subtle Imagine Top Bar & Mood/Spark Controls */}
            <div
              className={`relative z-20 flex flex-wrap items-center justify-between gap-3 px-6 md:px-12 pt-5 pb-3 border-b ${
                isLightPaper ? 'border-[#DBD5C7]' : 'border-white/10'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-xs font-semibold uppercase tracking-[0.14em] opacity-80">
                  Imagine · @{username}
                </span>
                {isMusicMode && (
                  <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-medium">
                    Strudel Beat Mode
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isMusicMode && (
                  <div
                    className={`flex items-center gap-1 p-1 rounded-full border ${
                      isLightPaper ? 'bg-[#E6DECB] border-[#DBD5C7]' : 'bg-white/5 border-white/10'
                    }`}
                  >
                    {IMAGINE_MOODS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setImagineMood(m.id)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                          imagineMood === m.id
                            ? isLightPaper
                              ? 'bg-[#1D160B] text-[#F1EBDD]'
                              : 'bg-white text-black'
                            : 'opacity-65 hover:opacity-100'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full border border-black/20"
                          style={{ backgroundColor: m.dot }}
                        />
                        <span>{m.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => applyBrainstormSpark()}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    isLightPaper
                      ? 'bg-[#E6DECB] border-[#DBD5C7] text-[#1D160B] hover:bg-[#DBD5C7]'
                      : 'bg-white/5 border-white/10 text-white/85 hover:bg-white/10'
                  }`}
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Spark Idea</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsExpanded(false)}
                  aria-label="Close Imagine"
                  className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                    isLightPaper
                      ? 'border-[#DBD5C7] text-[#1D160B] hover:bg-[#E6DECB]'
                      : 'border-white/10 text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Edge Glow for Background Audio Recording Time */}
            {isRecording && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="absolute inset-0 pointer-events-none"
                style={{ boxShadow: 'inset 0 0 120px rgba(225,29,72,0.15)' }}
              >
                <div className="absolute top-0 left-0 w-full h-1 bg-rose-500/50 shadow-[0_0_20px_rgba(225,29,72,1)] animate-pulse" />
              </motion.div>
            )}

            {/* Main Typographic Brainstorm Area */}
            <div className="flex-1 w-full max-w-4xl mx-auto px-6 md:px-12 pt-10 pb-36 overflow-y-auto custom-scrollbar relative z-10 flex flex-col">
              {/* Quick Brainstorm Chips */}
              <div className="flex flex-wrap items-center gap-2 mb-6">
                {BRAINSTORM_SPARKS.map((spark) => (
                  <button
                    key={spark.label}
                    type="button"
                    onClick={() => applyBrainstormSpark(spark.text)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      isLightPaper
                        ? 'bg-[#E6DECB]/70 border-[#DBD5C7] text-[#6D6558] hover:text-[#1D160B] hover:border-[#9D3C23]'
                        : 'bg-white/5 border-white/10 text-white/65 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    + {spark.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => executeSlashCommand(isMusicMode ? 'flow' : 'music')}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    isMusicMode
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                      : isLightPaper
                      ? 'bg-[#E6DECB]/70 border-[#DBD5C7] text-[#6D6558] hover:text-[#1D160B]'
                      : 'bg-white/5 border-white/10 text-white/65 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Music className="w-3 h-3" />
                  <span>{isMusicMode ? 'Back to Writing' : 'Strudel Beat'}</span>
                </button>
              </div>

              <div className="relative w-full">
                <textarea
                  ref={textareaRef}
                  value={draftText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraftText(val);

                    // Slash Command Detector
                    const match = val.match(/(?:^|\s)\/([a-zA-Z]*)$/);
                    if (match) {
                      setActiveCommandQuery(match[1]);
                      setSelectedIndex(0);
                    } else {
                      setActiveCommandQuery(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (activeCommandQuery !== null) {
                      const filteredCommands = SLASH_COMMANDS.filter(c => c.id.includes(activeCommandQuery.toLowerCase()));
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setSelectedIndex(prev => (prev + 1) % filteredCommands.length);
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setSelectedIndex(prev => (prev - 1 + filteredCommands.length) % filteredCommands.length);
                      } else if (e.key === 'Enter' || e.key === 'Tab') {
                        e.preventDefault();
                        if (filteredCommands[selectedIndex]) {
                          e.preventDefault();
                          executeSlashCommand(filteredCommands[selectedIndex].id);
                        }
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setActiveCommandQuery(null);
                      } else if (e.key.length === 1 && /^[a-zA-Z]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
                        const matchedCmd = SLASH_COMMANDS.find(c => c.hotkey === e.key.toLowerCase());
                        if (matchedCmd && activeCommandQuery === '') {
                          e.preventDefault();
                          executeSlashCommand(matchedCmd.id);
                          return;
                        }
                      }
                    } else if (e.key === 'Escape') {
                       e.preventDefault();
                       setIsExpanded(false);
                    } else if (e.key === 'Enter' && !e.shiftKey && draftText.trim() === '') {
                       e.preventDefault();
                       setActiveCommandQuery('');
                    }
                  }}
                  placeholder={isMusicMode ? "Write your Strudel pattern here..." : "Imagine an idea, tap a spark, or type '/'..."}
                  autoFocus
                  className={`w-full bg-transparent border-none outline-none resize-none text-3xl md:text-5xl font-medium leading-tight tracking-tight focus:ring-0 font-mono ${
                    isLightPaper
                      ? 'text-[#1D160B] placeholder:text-[#6D6558]/40'
                      : 'text-white/90 placeholder:text-white/25'
                  }`}
                  style={{ minHeight: '60px' }}
                />
                {interimTranscript && (
                  <div className={`mt-2 text-3xl md:text-5xl font-medium leading-tight tracking-tight ${isLightPaper ? 'text-[#6D6558]' : 'text-white/40'}`}>
                    {interimTranscript}
                  </div>
                )}
              </div>

              {/* Inline Media Gallery */}
              {mediaBlocks.length > 0 && (
                <div className="space-y-4 mt-12">
                  {hasImageBlock && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setKeepMediaPermanent((v) => !v)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                          keepMediaPermanent
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                            : isLightPaper
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-700'
                            : 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                        }`}
                      >
                        {keepMediaPermanent ? (
                          <>
                            <Pin className="w-3.5 h-3.5" />
                            <span>Photo saved permanently</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5" />
                            <span>Photo expires in 24h · tap to keep forever</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-4">
                  <AnimatePresence>
                    {mediaBlocks.map((block) => (
                      <motion.div
                        key={block.id}
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="relative rounded-3xl overflow-hidden shadow-2xl max-w-sm border border-white/10"
                      >
                        {block.type === 'image' ? (
                          <img src={block.url} className="w-full h-auto object-cover" />
                        ) : (
                          <video src={block.url} controls controlsList="nodownload" className="w-full h-auto object-cover" />
                        )}
                        <button
                          onClick={() => setMediaBlocks(prev => prev.filter(b => b.id !== block.id))}
                          className="absolute top-4 right-4 w-8 h-8 bg-black/60 backdrop-blur-md rounded-full flex items-center justify-center text-white hover:bg-rose-500 transition-all"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  </div>
                </div>
              )}
            </div>

            {/* Slash Command Palette */}
            <AnimatePresence>
              {activeCommandQuery !== null && (
                <motion.div
                  initial={{ y: 20, opacity: 0, scale: 0.95, x: '-50%' }}
                  animate={{ y: 0, opacity: 1, scale: 1, x: '-50%' }}
                  exit={{ y: 20, opacity: 0, scale: 0.95, x: '-50%' }}
                  className="absolute bottom-24 left-1/2 z-30 w-64 bg-black/80 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col p-2"
                >
                  {SLASH_COMMANDS.filter(c => c.id.includes(activeCommandQuery.toLowerCase())).map((cmd, i) => {
                    const Icon = cmd.icon;
                    return (
                      <button
                        key={cmd.id}
                        onMouseEnter={() => setSelectedIndex(i)}
                        onClick={(e) => {
                          e.preventDefault();
                          executeSlashCommand(cmd.id);
                        }}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                          i === selectedIndex ? 'bg-white/10 text-white' : 'text-white/60 hover:text-white/90 hover:bg-white/5'
                        }`}
                      >
                        <div className="p-1.5 rounded-lg bg-white/10 text-white/60 group-hover:bg-rose-500 group-hover:text-white transition-colors">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex flex-col flex-1 text-left">
                          <span className="text-sm font-semibold capitalize">{cmd.id}</span>
                          <span className="text-[10px] opacity-60">{cmd.desc}</span>
                        </div>
                        <div className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 text-white/40 uppercase">
                          {cmd.hotkey}
                        </div>
                      </button>
                    )
                  })}
                  {SLASH_COMMANDS.filter(c => c.id.includes(activeCommandQuery.toLowerCase())).length === 0 && (
                    <div className="px-4 py-3 text-xs text-white/40 text-center">No commands found</div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Tap-to-stop overlay */}
            {isRecording && (
              <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="absolute inset-0 z-[15] cursor-pointer flex items-center justify-center pointer-events-auto"
                onClick={(e) => {
                  e.stopPropagation();
                  stopRecording();
                }}
              >
                {/* Subtle visual hint */}
                <div className="flex flex-col items-center pointer-events-none">
                  <div className="text-rose-500 font-bold text-2xl tracking-widest uppercase animate-pulse mb-2">Recording</div>
                  <div className="opacity-40 text-white font-medium tracking-widest text-sm uppercase">Tap anywhere to stop</div>
                </div>
              </motion.div>
            )}

            {/* Sleek Minimalistic Dock */}
            <motion.div
              initial={{ y: 50, opacity: 0, x: '-50%' }}
              animate={{ y: 0, opacity: 1, x: '-50%' }}
              exit={{ y: 50, opacity: 0, x: '-50%' }}
              transition={{ delay: 0.1, type: "spring", damping: 25 }}
              className={`absolute bottom-8 left-1/2 z-20 flex items-center gap-2 px-3 py-2 border rounded-full backdrop-blur-xl shadow-2xl ${
                isLightPaper
                  ? 'bg-[#E6DECB]/90 border-[#DBD5C7] text-[#1D160B]'
                  : 'bg-white/5 border-white/10 text-white'
              }`}
            >
              {/* Media Tools */}
              <button
                type="button"
                aria-label="Open camera"
                onClick={openCamera}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isLightPaper ? 'text-[#6D6558] hover:text-[#1D160B] hover:bg-[#DBD5C7]' : 'text-white/60 hover:text-white hover:bg-white/10'
                }`}
              >
                <Camera className="w-5 h-5" />
              </button>
              <label
                aria-label="Upload media"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isLightPaper ? 'text-[#6D6558] hover:text-[#1D160B] hover:bg-[#DBD5C7]' : 'text-white/60 hover:text-white hover:bg-white/10'
                }`}
              >
                <ImageIcon className="w-5 h-5" />
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,audio/*" className="hidden" onChange={handleFileUpload} />
              </label>

              <div className={`w-px h-6 mx-2 ${isLightPaper ? 'bg-[#DBD5C7]' : 'bg-white/10'}`} />

              {/* Strudel Music Controls */}
              {isMusicMode && (
                <>
                  <button
                    type="button"
                    aria-label="Play Strudel pattern"
                    onClick={() => {
                      if (typeof window !== 'undefined') {
                        const win = window as any;
                        if (win.initStrudel && win.evaluate) {
                          win.initStrudel();
                          win.evaluate(draftText || 's("bd sn").play()');
                          setIsPlayingMusic(true);
                        } else {
                          alert("Strudel engine is still loading. Try again in a second!");
                        }
                      }
                    }}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      isPlayingMusic ? 'bg-green-500/20 text-green-400 shadow-[0_0_15px_rgba(34,197,94,0.4)]' : 'text-white/60 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Play className="w-5 h-5 fill-current" />
                  </button>
                  <button
                    type="button"
                    aria-label="Stop Strudel pattern"
                    onClick={() => {
                      if (typeof window !== 'undefined') {
                        (window as any).hush?.();
                        setIsPlayingMusic(false);
                      }
                    }}
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <Square className="w-4 h-4 fill-current" />
                  </button>
                  <div className="w-px h-6 bg-white/10 mx-2" />
                </>
              )}

              {/* Background Audio Flow (Mic) */}
              {isRecording && (
                <div className={`flex items-center gap-1 px-3 py-1 rounded-full font-medium text-sm tabular-nums mr-1 ${isLightPaper ? 'bg-[#DBD5C7] text-[#1D160B]' : 'bg-white/10 text-white'}`}>
                  <div className={`w-2 h-2 rounded-full ${isPaused ? 'bg-amber-500' : 'bg-red-500 animate-pulse'}`} />
                  {formatTime(recordingTime)}
                </div>
              )}

              {isRecording && (
                <button
                  type="button"
                  aria-label={isPaused ? 'Resume recording' : 'Pause recording'}
                  onClick={isPaused ? resumeRecording : pauseRecording}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    isLightPaper ? 'text-[#6D6558] hover:text-[#1D160B] hover:bg-[#DBD5C7]' : 'text-white/60 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {isPaused ? <Play className="w-5 h-5 fill-current" /> : <Pause className="w-5 h-5 fill-current" />}
                </button>
              )}

              <button
                type="button"
                aria-label={isRecording ? 'Stop voice capture' : 'Start voice capture'}
                onClick={toggleRecording}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  isRecording
                    ? 'bg-rose-500/20 text-rose-500 shadow-[0_0_15px_rgba(225,29,72,0.4)]'
                    : isLightPaper
                    ? 'text-[#6D6558] hover:text-[#1D160B] hover:bg-[#DBD5C7]'
                    : 'text-white/60 hover:text-white hover:bg-white/10'
                }`}
              >
                {isRecording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-5 h-5" />}
              </button>

              <div className={`w-px h-6 mx-2 ${isLightPaper ? 'bg-[#DBD5C7]' : 'bg-white/10'}`} />

              {/* Actions */}
              <button
                type="button"
                aria-label="Open slash commands"
                onClick={() => setActiveCommandQuery(activeCommandQuery !== null ? null : '')}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  activeCommandQuery !== null
                    ? isLightPaper
                      ? 'bg-[#1D160B] text-[#F1EBDD]'
                      : 'bg-white/20 text-white shadow-[0_0_15px_rgba(255,255,255,0.2)]'
                    : isLightPaper
                    ? 'text-[#6D6558] hover:text-[#1D160B] hover:bg-[#DBD5C7]'
                    : 'text-white/60 hover:text-white hover:bg-white/10'
                }`}
                title="Open Commands"
              >
                <Command className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Collapse Imagine"
                onClick={() => setIsExpanded(false)}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isLightPaper ? 'text-[#6D6558] hover:text-[#1D160B] hover:bg-[#DBD5C7]' : 'text-white/60 hover:text-white hover:bg-white/10'
                }`}
              >
                <ChevronDown className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Publish draft to Feast"
                onClick={handlePublish}
                disabled={isSaving || (!draftText && mediaBlocks.length === 0 && !isRecording && audioChunksRef.current.length === 0)}
                className={`px-5 h-10 rounded-full font-semibold text-sm transition-all disabled:opacity-30 flex items-center gap-2 cursor-pointer ${
                  isLightPaper ? 'bg-[#1D160B] text-[#F1EBDD] hover:opacity-90' : 'bg-white text-black hover:bg-white/90'
                }`}
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </motion.div>

            {/* Immersive Camera Overlay (Photo + Video) */}
            <AnimatePresence>
              {isCameraOpen && (
                <motion.div
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="absolute inset-0 z-[300] bg-black flex flex-col"
                >
                  <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />

                  {/* Camera Header Actions */}
                  <div className="absolute top-0 inset-x-0 p-6 flex justify-between items-center bg-gradient-to-b from-black/80 to-transparent">
                    {isVideoRecording && (
                      <div className="flex items-center gap-2 bg-red-500/20 text-red-500 px-3 py-1.5 rounded-full backdrop-blur-md border border-red-500/50">
                        <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                        <span className="text-xs font-semibold tracking-wide">REC</span>
                      </div>
                    )}
                    <button onClick={closeCamera} className="w-12 h-12 bg-black/40 backdrop-blur-md rounded-full flex items-center justify-center text-white hover:bg-white/20 transition-all ml-auto">
                      <X className="w-6 h-6" />
                    </button>
                  </div>

                  {/* Shutter Buttons */}
                  <div className="absolute bottom-12 left-0 right-0 flex justify-center items-center gap-12">
                    {/* Photo Shutter */}
                    {!isVideoRecording && (
                      <div className="flex flex-col items-center gap-3">
                        <button onClick={takePhoto} className="w-20 h-20 rounded-full border-4 border-white/80 flex items-center justify-center hover:scale-105 transition-transform active:scale-95 group">
                          <div className="w-16 h-16 bg-white rounded-full group-hover:bg-white/90 transition-colors" />
                        </button>
                        <span className="text-white/60 text-xs font-medium tracking-widest uppercase">Photo</span>
                      </div>
                    )}

                    {/* Video Shutter */}
                    <div className="flex flex-col items-center gap-3">
                      <button
                        onClick={isVideoRecording ? stopVideoRecording : startVideoRecording}
                        className={`w-20 h-20 rounded-full border-4 flex items-center justify-center transition-all active:scale-95 group ${isVideoRecording ? 'border-red-500' : 'border-rose-500/80 hover:scale-105'}`}
                      >
                        <div className={`transition-all rounded-full ${isVideoRecording ? 'w-8 h-8 bg-red-500 rounded-lg' : 'w-16 h-16 bg-rose-500 group-hover:bg-rose-500/90'}`} />
                      </button>
                      <span className={`${isVideoRecording ? 'text-red-500' : 'text-rose-500/80'} text-xs font-medium tracking-widest uppercase`}>
                        {isVideoRecording ? 'Stop' : 'Video'}
                      </span>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Persistent Desktop Black Rotated-× (+) Create Button (mobile lives beside BottomNav) */}
      <AnimatePresence>
        {!isExpanded && !isImmersiveRoute && (
          <motion.button
            type="button"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => setIsExpanded(true)}
            aria-label="Create post or record"
            className="hidden md:flex fixed bottom-6 right-6 z-[90] w-[60px] h-[60px] rounded-full bg-[#0A0A0C] border border-white/[0.18] shadow-[0_12px_30px_rgba(0,0,0,0.34),inset_0_1px_1px_rgba(255,255,255,0.14)] items-center justify-center cursor-pointer transition-colors hover:border-white/35 group"
          >
            <ImagineButtonVisual markSize={28} hasActiveDraft={hasActiveDraft} />
          </motion.button>
        )}
      </AnimatePresence>
      {AlertDialog}
    </>
  );
}

export default function GlobalStudioRecorder({ username }: { username: string }) {
  return (
    <Suspense fallback={null}>
      <GlobalStudioRecorderInner username={username} />
    </Suspense>
  );
}
