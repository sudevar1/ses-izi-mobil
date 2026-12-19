// mikrofon.ts: Mikrofondan anlık ham ses (PCM) alır. Dosyaya hiçbir şey yazılmaz.
//   Telefon: expo-audio'nun AudioStream'i (Expo SDK 58)
//   Web (test için): getUserMedia + Web Audio

import { useCallback, useRef } from 'react';
import { Platform } from 'react-native';
import { AudioModule, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from 'expo-audio';

export type PcmDinleyici = (veri: Float32Array, sr: number) => void;
export type BaslatSonucu = 'tamam' | 'izin_yok' | 'desteklenmiyor' | 'hata';

export type Mikrofon = { baslat: () => Promise<BaslatSonucu>; durdur: () => void };

/** Çok kanallıysa tek kanala indir */
function tekKanal(veri: Float32Array, kanal: number) {
  if (kanal <= 1) return veri;
  const tek = new Float32Array(Math.floor(veri.length / kanal));
  for (let i = 0; i < tek.length; i++) {
    let t = 0;
    for (let k = 0; k < kanal; k++) t += veri[i * kanal + k];
    tek[i] = t / kanal;
  }
  return tek;
}

// ---- telefon ----
const yerelDestek = Platform.OS !== 'web' && typeof (AudioModule as any)?.AudioStream === 'function';

function useYerelMikrofon(dinle: PcmDinleyici): Mikrofon {
  const dinleRef = useRef(dinle);
  dinleRef.current = dinle;
  const { stream } = useAudioStream({
    sampleRate: 48000, channels: 1, encoding: 'float32',
    onBuffer: (b) => dinleRef.current(tekKanal(new Float32Array(b.data), b.channels), b.sampleRate),
  });
  const baslat = useCallback(async (): Promise<BaslatSonucu> => {
    const izin = await requestRecordingPermissionsAsync().catch(() => null);
    if (!izin?.granted) return 'izin_yok';
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await stream.start();
      return 'tamam';
    } catch {
      return 'hata';
    }
  }, [stream]);
  const durdur = useCallback(() => {
    try { stream.stop(); } catch {}
    setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
  }, [stream]);
  return { baslat, durdur };
}

function useDesteksizMikrofon(): Mikrofon {
  return { baslat: async () => 'desteklenmiyor', durdur: () => {} };
}

// ---- web ----
function useWebMikrofon(dinle: PcmDinleyici): Mikrofon {
  const dinleRef = useRef(dinle);
  dinleRef.current = dinle;
  const kaynak = useRef<{ ctx: AudioContext; akis: MediaStream } | null>(null);
  const baslat = useCallback(async (): Promise<BaslatSonucu> => {
    try {
      // Konuşma için yapılan iyileştirmeler (yankı/gürültü bastırma, otomatik ses) müziği bozar: kapalı
      const akis = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } as any,
      });
      const ctx = new AudioContext();
      const giris = ctx.createMediaStreamSource(akis);
      const isleyici = ctx.createScriptProcessor(2048, 1, 1);
      isleyici.onaudioprocess = (e) => dinleRef.current(new Float32Array(e.inputBuffer.getChannelData(0)), ctx.sampleRate);
      giris.connect(isleyici);
      isleyici.connect(ctx.destination);
      kaynak.current = { ctx, akis };
      return 'tamam';
    } catch (e: any) {
      return e?.name === 'NotAllowedError' ? 'izin_yok' : 'hata';
    }
  }, []);
  const durdur = useCallback(() => {
    kaynak.current?.akis.getTracks().forEach((t) => t.stop());
    kaynak.current?.ctx.close().catch(() => {});
    kaynak.current = null;
  }, []);
  return { baslat, durdur };
}

export const useMikrofon: (dinle: PcmDinleyici) => Mikrofon =
  Platform.OS === 'web' ? useWebMikrofon : yerelDestek ? useYerelMikrofon : useDesteksizMikrofon;
