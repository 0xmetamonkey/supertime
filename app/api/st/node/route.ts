import { NextRequest, NextResponse } from 'next/server';
import {
  TIME_DEFAULT_ITERATIONS,
  TIME_EPOCH_SECONDS,
  TIME_GENESIS_PREV_HASH,
  TIME_MIN_ITERATIONS,
  TIME_NODE_VERSION,
  TIME_REWARD_PER_EPOCH,
  TimeEpochPayload,
  getBeneficiaryTimeBalance,
  getTimeNetworkStats,
  getTimeNode,
  getTimeNodeEpochs,
  normalizeBeneficiary,
  submitTimeEpoch,
  touchTimeNodeHeartbeat,
} from '@/app/lib/protocol';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const nodeId = searchParams.get('nodeId');
    const beneficiaryRaw = searchParams.get('beneficiary');

    const network = await getTimeNetworkStats();
    const spec = {
      version: TIME_NODE_VERSION,
      epochSeconds: TIME_EPOCH_SECONDS,
      rewardPerEpoch: TIME_REWARD_PER_EPOCH,
      minIterations: TIME_MIN_ITERATIONS,
      defaultIterations: TIME_DEFAULT_ITERATIONS,
      genesisPrevHash: TIME_GENESIS_PREV_HASH,
    };

    if (nodeId) {
      const [node, epochs] = await Promise.all([
        getTimeNode(nodeId),
        getTimeNodeEpochs(nodeId),
      ]);
      return NextResponse.json(
        { success: true, node, epochs: epochs.slice(-20), network, spec },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (beneficiaryRaw) {
      const beneficiary = normalizeBeneficiary(beneficiaryRaw);
      const balance = beneficiary ? await getBeneficiaryTimeBalance(beneficiary) : 0;
      return NextResponse.json(
        { success: true, beneficiary, balance, network, spec },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      { success: true, network, spec },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Node relay unavailable';
    console.error('[API /api/st/node GET] Error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: string;
      publicKey?: string;
      sigType?: 'ed25519' | 'eip191';
      beneficiary?: string | null;
      label?: string;
      epoch?: TimeEpochPayload;
    };

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    if (body.action === 'heartbeat') {
      if (!body.publicKey || (body.sigType !== 'ed25519' && body.sigType !== 'eip191')) {
        return NextResponse.json(
          { error: 'publicKey and sigType ("ed25519" | "eip191") are required' },
          { status: 400 }
        );
      }

      const node = await touchTimeNodeHeartbeat({
        publicKey: body.publicKey,
        sigType: body.sigType,
        beneficiary: body.beneficiary ?? null,
        label: body.label,
      });

      return NextResponse.json({ success: true, node });
    }

    if (body.action === 'mint') {
      if (!body.epoch) {
        return NextResponse.json({ error: 'Missing epoch payload' }, { status: 400 });
      }

      const result = await submitTimeEpoch(body.epoch);
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }

      return NextResponse.json({
        success: true,
        node: result.node,
        epoch: result.epoch,
      });
    }

    return NextResponse.json(
      { error: 'Unknown action. Expected "heartbeat" or "mint".' },
      { status: 400 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to process node request';
    console.error('[API /api/st/node POST] Error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
