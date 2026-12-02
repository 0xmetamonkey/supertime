import { Metadata } from 'next';
import LocalRTCClient from './LocalRTCClient';

export const metadata: Metadata = {
  title: 'Local WebRTC Test | Supertime',
  description: 'Native WebRTC test bench for 2 machines on local network.',
};

export default function LocalRTCPage() {
  return <LocalRTCClient />;
}
