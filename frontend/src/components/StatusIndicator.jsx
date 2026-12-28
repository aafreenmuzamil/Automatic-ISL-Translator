import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  WifiOff,
} from 'lucide-react';
import { APP_STATUS } from '../hooks/useSpeechTranslator';

export function StatusIndicator({ status }) {
  const getStatusMeta = () => {
    switch (status) {
      case APP_STATUS.LISTENING:
        return { tone: 'listening', Icon: Mic };
      case APP_STATUS.PROCESSING:
        return { tone: 'processing', Icon: Loader2, spin: true };
      case APP_STATUS.COMPLETED:
        return { tone: 'success', Icon: CheckCircle2 };
      case APP_STATUS.MIC_DENIED:
        return { tone: 'error', Icon: MicOff };
      case APP_STATUS.RECOGNITION_FAILED:
        return { tone: 'error', Icon: AlertCircle };
      case APP_STATUS.DISCONNECTED:
        return { tone: 'error', Icon: WifiOff };
      case APP_STATUS.READY:
      default:
        return { tone: 'neutral', Icon: CheckCircle2 };
    }
  };

  const { tone, Icon, spin } = getStatusMeta();

  return (
    <div className={`status-badge status-badge--${tone}`} role="status" aria-live="polite">
      <Icon size={15} className={spin ? 'icon-spin' : ''} aria-hidden="true" />
      <span>{status}</span>
    </div>
  );
}
