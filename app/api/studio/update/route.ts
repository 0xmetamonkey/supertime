import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { currentUser } from "@clerk/nextjs/server";
import { revalidateTag, revalidatePath } from 'next/cache';
import { MoveMeConfig, sanitizeMoveMeInput } from '@/app/lib/moveme';
import { trackPlatformEvent } from '@/app/lib/analytics';

export async function POST(req: NextRequest) {
  const user = await currentUser();
  const emailAddr = user?.emailAddresses?.[0]?.emailAddress;
  if (!user || !emailAddr) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const email = emailAddr.toLowerCase();
  const requestData = await req.json();
  const { socials, videoRate, audioRate, isLive, isAcceptingCalls, templates, availability, artifact, roomType, isRoomFree, mode, faqs, upiId, displayName, videoProvider, bio, subscriptionPrice, subscriptionBenefits, introVideo, moveMe } = requestData;

  let savedMoveMe: MoveMeConfig | null | undefined = undefined;

  try {
    if (process.env.KV_URL) {
      if (displayName !== undefined) await kv.set(`user:${email}:displayName`, displayName);
      if (mode !== undefined) await kv.set(`user:${email}:mode`, mode);
      if (socials) await kv.set(`user:${email}:socials`, socials);
      if (videoRate !== undefined) {
        const parsedVideo = Math.round(Number(videoRate));
        if (!Number.isFinite(parsedVideo) || parsedVideo < 10 || parsedVideo > 1000000) {
          return NextResponse.json({ error: 'Video rate must be between 10 and 1,000,000 tokens/min' }, { status: 400 });
        }
        await kv.set(`user:${email}:rate:video`, parsedVideo);
      }
      if (audioRate !== undefined) {
        const parsedAudio = Math.round(Number(audioRate));
        if (!Number.isFinite(parsedAudio) || parsedAudio < 10 || parsedAudio > 1000000) {
          return NextResponse.json({ error: 'Audio rate must be between 10 and 1,000,000 tokens/min' }, { status: 400 });
        }
        await kv.set(`user:${email}:rate:audio`, parsedAudio);
      }
      if (requestData.profileImage !== undefined) {
        if (requestData.profileImage) {
          await kv.set(`user:${email}:profileImage`, requestData.profileImage);
        } else {
          await kv.del(`user:${email}:profileImage`);
        }
      }
      if (requestData.coverImage !== undefined) {
        if (requestData.coverImage) {
          await kv.set(`user:${email}:coverImage`, requestData.coverImage);
        } else {
          await kv.del(`user:${email}:coverImage`);
        }
      }
      if (requestData.introVideo !== undefined) {
        if (requestData.introVideo) {
          await kv.set(`user:${email}:introVideo`, requestData.introVideo);
        } else {
          await kv.del(`user:${email}:introVideo`);
        }
      }
      if (isLive !== undefined) await kv.set(`user:${email}:isLive`, isLive);
      if (isAcceptingCalls !== undefined) await kv.set(`user:${email}:isAcceptingCalls`, isAcceptingCalls);
      if (roomType !== undefined) await kv.set(`user:${email}:roomType`, roomType);
      if (isRoomFree !== undefined) await kv.set(`user:${email}:isRoomFree`, isRoomFree);
      if (templates !== undefined) await kv.set(`user:${email}:templates`, templates);
      if (availability !== undefined) await kv.set(`user:${email}:availability`, availability);
      if (faqs !== undefined) await kv.set(`user:${email}:faqs`, faqs);
      if (upiId !== undefined) await kv.set(`user:${email}:upiId`, upiId);
      if (videoProvider !== undefined) await kv.set(`user:${email}:videoProvider`, videoProvider);
      if (requestData.artifacts !== undefined) await kv.set(`user:${email}:artifacts`, requestData.artifacts);
      if (bio !== undefined) await kv.set(`user:${email}:bio`, bio);
      if (subscriptionPrice !== undefined) await kv.set(`user:${email}:subscriptionPrice`, subscriptionPrice);
      if (subscriptionBenefits !== undefined) await kv.set(`user:${email}:subscriptionBenefits`, subscriptionBenefits);

      if (moveMe !== undefined) {
        if (moveMe === null) {
          await kv.del(`user:${email}:moveMe`);
          savedMoveMe = null;
        } else {
          const existingMove = await kv.get<MoveMeConfig>(`user:${email}:moveMe`);
          const sanitized = sanitizeMoveMeInput(moveMe, existingMove);
          if (sanitized) {
            await kv.set(`user:${email}:moveMe`, sanitized);
            savedMoveMe = sanitized;
          } else {
            await kv.del(`user:${email}:moveMe`);
            savedMoveMe = null;
          }
        }
      }

      if (artifact) {
        const existingArtifacts = await kv.get(`user:${email}:artifacts`) as any[] || [];
        const newArtifact = {
          id: Math.random().toString(36).slice(2, 9),
          url: artifact,
          timestamp: Date.now(),
          type: 'video'
        };
        await kv.set(`user:${email}:artifacts`, [newArtifact, ...existingArtifacts]);
      }

      // Revalidate cache to reflect fresh settings instantly on profile/landing/explore pages
      revalidateTag(`creator-profile-${email}`, "max");
      revalidateTag('featured-creators', "max");
      revalidateTag('all-creators', "max");
      const creatorUsername = await kv.get(`user:${email}:username`);
      if (creatorUsername) {
        revalidatePath(`/${creatorUsername}`);
      }
      revalidatePath('/dashboard');

      const eventType = isLive === true ? 'go_live' : isLive === false ? 'go_offline' : 'studio_updated';
      void trackPlatformEvent({
        type: eventType,
        path: '/studio',
        actorEmail: email,
        actorUsername: typeof creatorUsername === 'string' ? creatorUsername : undefined,
        label: roomType || mode || undefined,
        metadata: { isLive, isAcceptingCalls },
      });
    }

    return NextResponse.json({
      success: true,
      ...(savedMoveMe !== undefined ? { moveMe: savedMoveMe } : {}),
    });
  } catch (error) {
    console.error("Update Error:", error);
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
  }
}
