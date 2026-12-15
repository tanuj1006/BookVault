'use client';

import { useEffect, useRef, useState } from 'react';
import { cleanIsbn, isIsbn } from '@/lib/isbn';
import { CameraIcon } from './Icons';

type Controls = { stop: () => void };

async function makeReader() {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
    import('@zxing/browser'),
    import('@zxing/library'),
  ]);
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A]);
  return new BrowserMultiFormatReader(hints);
}

/**
 * Live camera scanning needs HTTPS (or localhost). Over plain http on your Wi-Fi,
 * phones block the camera, so the photo button is the fallback: take a picture of
 * the barcode and it is decoded from the photo.
 */
export default function Scanner({ onIsbn }: { onIsbn: (isbn: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<Controls | null>(null);
  const [live, setLive] = useState<'checking' | 'on' | 'unavailable' | 'denied'>('checking');
  const [message, setMessage] = useState<string | null>(null);
  const onIsbnRef = useRef(onIsbn);
  onIsbnRef.current = onIsbn;

  useEffect(() => {
    let cancelled = false;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setLive('unavailable');
      return;
    }
    (async () => {
      try {
        const reader = await makeReader();
        if (cancelled || !videoRef.current) return;
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: 'environment' } },
          videoRef.current,
          (result) => {
            const text = result?.getText();
            if (text && isIsbn(text)) {
              controlsRef.current?.stop();
              onIsbnRef.current(cleanIsbn(text));
            }
          },
        );
        if (cancelled) controls.stop();
        else {
          controlsRef.current = controls;
          setLive('on');
        }
      } catch {
        if (!cancelled) setLive('denied');
      }
    })();
    return () => {
      cancelled = true;
      controlsRef.current?.stop();
    };
  }, []);

  async function fromPhoto(file: File) {
    setMessage('Reading barcode…');
    const url = URL.createObjectURL(file);
    try {
      const reader = await makeReader();
      const result = await reader.decodeFromImageUrl(url);
      const text = result.getText();
      if (isIsbn(text)) {
        setMessage(null);
        onIsbn(cleanIsbn(text));
      } else setMessage(`That barcode (${text}) isn't a book ISBN. Use the one starting with 978 or 979.`);
    } catch {
      setMessage('No barcode found. Get closer, keep it flat and in focus, and try again.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return (
    <div className="scanner">
      {live !== 'unavailable' && live !== 'denied' && (
        <div className="scanner-view">
          <video ref={videoRef} muted playsInline />
          <div className="scanner-frame" aria-hidden="true" />
          {live === 'checking' && <p className="scanner-hint">Starting camera…</p>}
        </div>
      )}
      {live === 'unavailable' && (
        <p className="note">
          Live scanning needs a secure (https) connection, so it works on this PC&apos;s browser and with{' '}
          <code>npm run dev:https</code>. Over plain Wi-Fi, take a photo of the barcode instead.
        </p>
      )}
      {live === 'denied' && <p className="note">Camera not available or permission denied. Take a photo of the barcode instead.</p>}

      <label className="btn btn-secondary">
        <CameraIcon size={20} />
        Take a photo of the barcode
        <input
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) fromPhoto(f);
            e.target.value = '';
          }}
        />
      </label>
      {message && <p className="note" role="status">{message}</p>}
    </div>
  );
}
