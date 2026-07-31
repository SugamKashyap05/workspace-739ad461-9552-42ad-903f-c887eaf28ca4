'use client';

import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface HelpModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const shortcuts = [
  { key: 'Space / K', action: 'Play / Pause' },
  { key: 'F', action: 'Toggle Fullscreen' },
  { key: 'M', action: 'Toggle Mute' },
  { key: '↑ / ↓', action: 'Volume Up / Down' },
  { key: '← / →', action: 'Seek Back / Forward 10s' },
  { key: 'L', action: 'Toggle Low Latency Mode' },
  { key: 'S', action: 'Cycle Playback Speed' },
  { key: '?', action: 'Toggle This Help' },
];

function HelpModal({ open, onOpenChange }: HelpModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-background/95 backdrop-blur-sm">
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2 py-4">
          {shortcuts.map(({ key, action }) => (
            <div key={key} className="flex items-center justify-between gap-4">
              <kbd className="bg-muted px-2 py-1 rounded text-xs font-mono">
                {key}
              </kbd>
              <span className="text-sm text-muted-foreground">{action}</span>
            </div>
          ))}
        </div>
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export default HelpModal;
