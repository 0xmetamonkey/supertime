import React from 'react';
import type { Metadata } from 'next';
import TimeNodeClient from './TimeNodeClient';

export const metadata: Metadata = {
  title: '$TIME Node — Quiet Protocol Runner',
  description: 'Unlisted permissionless node for minting $TIME epochs.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function TimeNodePage() {
  return <TimeNodeClient />;
}
