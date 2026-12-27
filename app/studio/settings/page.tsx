import { currentUser } from "@clerk/nextjs/server";
import { kv } from '@/app/lib/kv';
import { redirect } from "next/navigation";
import SettingsClient from "./SettingsClient";
import { resolveUsername } from "../../actions";
import { getPlanStatus } from "@/app/lib/quotas";

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const user = await currentUser();
  const email = user?.emailAddresses?.[0]?.emailAddress?.toLowerCase();

  if (!email) return redirect("/");

  const username = email ? await resolveUsername(email) : null;
  if (!username) return redirect("/studio");

  interface SettingsData {
    videoRate: number;
    audioRate: number;
    hourlyRate?: number | null;
    dailyRate?: number | null;
    weeklyRate?: number | null;
    monthlyRate?: number | null;
    socials: { instagram: string; x: string; youtube: string; website: string; twitter?: string };
    profileImage: string;
    templates: Array<Record<string, unknown>>;
    faqs: Array<Record<string, unknown>>;
    roomType: 'audio' | 'video';
    isRoomFree: boolean;
    videoProvider: string;
    isGoogleConnected: boolean;
    isZoomConnected: boolean;
    accentColor?: string | null;
    dmPolicy?: 'paid' | 'free';
    dmRate?: number;
  }

  // Fetch all settings from KV
  const settings: SettingsData = {
    videoRate: 100,
    audioRate: 50,
    socials: { instagram: '', x: '', youtube: '', website: '' },
    profileImage: '',
    templates: [],
    faqs: [],
    roomType: 'audio',
    isRoomFree: true,
    videoProvider: 'supercalls',
    isGoogleConnected: false,
    isZoomConnected: false,
    dmPolicy: 'paid',
    dmRate: 10,
  };

  if (process.env.KV_URL) {
    const [
      vRate,
      aRate,
      socials,
      profileImage,
      roomType,
      isRoomFree,
      templates,
      faqs,
      videoProvider,
      googleTokens,
      zoomTokens,
      hRate,
      dRate,
      wRate,
      mRate,
      accentColor,
      dmPolicy,
      dmRate
    ] = await kv.mget<[
      number | null,
      number | null,
      Record<string, string> | null,
      string | null,
      string | null,
      boolean | null,
      Array<Record<string, unknown>> | null,
      Array<Record<string, unknown>> | null,
      string | null,
      unknown,
      unknown,
      number | null,
      number | null,
      number | null,
      number | null,
      string | null,
      string | null,
      number | null
    ]>(
      `user:${email}:rate:video`,
      `user:${email}:rate:audio`,
      `user:${email}:socials`,
      `user:${email}:profileImage`,
      `user:${email}:roomType`,
      `user:${email}:isRoomFree`,
      `user:${email}:templates`,
      `user:${email}:faqs`,
      `user:${email}:videoProvider`,
      `user:${email}:google_tokens`,
      `user:${email}:zoom_tokens`,
      `user:${email}:rate:hourly`,
      `user:${email}:rate:daily`,
      `user:${email}:rate:weekly`,
      `user:${email}:rate:monthly`,
      `user:${email}:accentColor`,
      `user:${email}:dmPolicy`,
      `user:${email}:dmRate`
    );

    if (vRate !== null && vRate !== undefined) settings.videoRate = Number(vRate);
    if (aRate !== null && aRate !== undefined) settings.audioRate = Number(aRate);
    if (hRate !== null && hRate !== undefined) settings.hourlyRate = Number(hRate);
    if (dRate !== null && dRate !== undefined) settings.dailyRate = Number(dRate);
    if (wRate !== null && wRate !== undefined) settings.weeklyRate = Number(wRate);
    if (mRate !== null && mRate !== undefined) settings.monthlyRate = Number(mRate);
    if (videoProvider) settings.videoProvider = videoProvider;
    settings.isGoogleConnected = !!googleTokens;
    settings.isZoomConnected = !!zoomTokens;
    if (socials) {
      if (socials.twitter && !socials.x) {
        socials.x = socials.twitter;
        delete socials.twitter;
      }
      settings.socials = { ...settings.socials, ...socials };
    }
    if (profileImage) settings.profileImage = String(profileImage);
    if (roomType === 'audio' || roomType === 'video') settings.roomType = roomType;
    if (isRoomFree !== null && isRoomFree !== undefined) settings.isRoomFree = !!isRoomFree;
    if (templates) settings.templates = templates;
    if (faqs) settings.faqs = faqs;
    if (typeof accentColor === 'string') settings.accentColor = accentColor;
    if (dmPolicy === 'free' || dmPolicy === 'paid') settings.dmPolicy = dmPolicy;
    if (typeof dmRate === 'number' && dmRate >= 1) settings.dmRate = Math.round(dmRate);
  }

  const planStatus = await getPlanStatus(email);

  return (
    <SettingsClient
      username={username}
      initialSettings={settings}
      plan={planStatus.plan}
      isPro={planStatus.isPro}
    />
  );
}
