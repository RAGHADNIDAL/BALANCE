import { useAnimatedValue } from '../hooks/useAnimatedValue';
import { Pressable, Text, View } from '../i18n/ui';
import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, StyleSheet } from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import AvocadoMascot, { type MascotMood } from './AvocadoMascot';
import { transcribeAudio } from '../services/api';
 
type Props = {
  visible: boolean;
  onClose: () => void;
  // Called with the final text when the user presses send
  onSend: (text: string) => void;
};
 
type Phase = 'starting' | 'listening' | 'transcribing' | 'done' | 'error';
 
const RECORDING_OPTIONS = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true };
const MIN_RECORDING_MS = 700;
 
// Turn a recording file/blob address into base64 text
async function uriToBase64(uri: string): Promise<{ base64: string; mime: string }> {
  const response = await fetch(uri);
  const blob = await response.blob();
  const dataUrl: string = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the recording'));
    reader.readAsDataURL(blob);
  });
  return {
    base64: dataUrl.split(',')[1] ?? '',
    mime: blob.type || 'audio/mp4',
  };
}
 
function VoiceSession({ visible, onClose, onSend }: Props) {
  const recorder = useAudioRecorder(RECORDING_OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 100);
 
  const [phase, setPhase] = useState<Phase>('starting');
  const [errorText, setErrorText] = useState('');
  const [fullText, setFullText] = useState('');
  const [shownText, setShownText] = useState('');
 
  const pulse = useAnimatedValue(1);
  const recording = useRef(false);
  const activeSession = useRef(false);
 
  // Orb pulse follows the loudness of the voice
  useEffect(() => {
    if (phase !== 'listening') return;
    const db = recorderState.metering ?? -60;
    const level = Math.max(0, Math.min(1, (db + 55) / 45));
    Animated.spring(pulse, {
      toValue: 1 + level * 0.22,
      friction: 6,
      tension: 120,
      useNativeDriver: true,
    }).start();
  }, [recorderState.metering, phase, pulse]);
 
  // Quiet breathing when not listening
  useEffect(() => {
    if (phase === 'listening') return;
    Animated.spring(pulse, { toValue: 1, useNativeDriver: true }).start();
  }, [phase, pulse]);
 
  const fail = (message: string) => {
    setErrorText(message);
    setPhase('error');
  };
 
  const startRecording = () => requestRecordingPermissionsAsync().then(async permission => {
      if (!activeSession.current) return;
      setFullText('');
      setShownText('');
      setErrorText('');
      if (!permission.granted) {
        fail('Please allow microphone access to talk to BALANCE.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      if (!activeSession.current) return;
      await recorder.prepareToRecordAsync();
      if (!activeSession.current) { await recorder.stop().catch(() => {}); return; }
      recorder.record();
      recording.current = true;
      setPhase('listening');
    }).catch(error => {
      if (!activeSession.current) return;
      console.error('Voice start error:', error);
      fail('Could not start the microphone.');
    });
 
  const stopAndTranscribe = async () => {
    if (!recording.current) return;
    const duration = recorderState.durationMillis ?? 0;
    setPhase('transcribing');
    try {
      await recorder.stop();
      recording.current = false;
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
 
      if (duration < MIN_RECORDING_MS) {
        fail('That was too short. Tap the microphone and try again.');
        return;
      }
      const uri = recorder.uri;
      if (!uri) {
        fail('The recording was not saved. Please try again.');
        return;
      }
      const { base64, mime } = await uriToBase64(uri);
      const text = await transcribeAudio(base64, mime);
      if (!text) {
        fail("I couldn't hear anything clear. Please try again.");
        return;
      }
      setFullText(text);
      setPhase('done');
    } catch (error) {
      console.error('Voice transcribe error:', error);
      recording.current = false;
      fail('I could not understand the audio right now. Please try again.');
    }
  };
 
  // Open: start listening. Close: make sure the microphone is released.
  useEffect(() => {
    if (visible) {
      activeSession.current = true;
      void startRecording();
    }
    return () => {
      activeSession.current = false;
      if (recording.current) {
        recording.current = false;
        void recorder.stop().catch(() => {}).finally(() => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {}));
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
 
  // Words appear one by one, like live speech
  useEffect(() => {
    if (!fullText) return;
    const words = fullText.split(' ');
    let i = 0;
    const timer = setInterval(() => {
      i += 1;
      setShownText(words.slice(0, i).join(' '));
      if (i >= words.length) clearInterval(timer);
    }, 70);
    return () => clearInterval(timer);
  }, [fullText]);
 
  const mood: MascotMood =
    phase === 'transcribing' ? 'thinking'
    : phase === 'done' ? 'happy'
    : phase === 'error' ? 'sad'
    : 'idle';
 
  const statusLabel =
    phase === 'starting' ? 'Getting ready…'
    : phase === 'listening' ? 'Listening… tap the mic when you finish'
    : phase === 'transcribing' ? 'Understanding…'
    : phase === 'done' ? 'Is this right? Send it, or record again.'
    : '';
 
  const close = () => {
    activeSession.current = false;
    if (recording.current) {
      recording.current = false;
      void recorder.stop().catch(() => {}).finally(() => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {}));
    }
    onClose();
  };
 
  const send = () => {
    const text = fullText.trim();
    if (!text) return;
    onSend(text);
  };
 
  const onMicPress = () => {
    if (phase === 'listening') stopAndTranscribe();
    else if (phase === 'done' || phase === 'error') { setPhase('starting'); void startRecording(); }
  };
 
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={close}>
      <View style={styles.screen}>
        <Pressable style={styles.closePill} onPress={close}>
          <Text style={styles.closeText}>✕  Close</Text>
        </Pressable>
 
        <View style={styles.center}>
          <View style={styles.orbArea}>
            {phase === 'listening' && (
              <>
                <Animated.View style={[styles.glow, styles.glowOuter, { transform: [{ scale: pulse }] }]} />
                <Animated.View style={[styles.glow, styles.glowInner, { transform: [{ scale: pulse }] }]} />
              </>
            )}
            <Animated.View style={{ transform: [{ scale: pulse }] }}>
              <AvocadoMascot mood={mood} size={150} />
            </Animated.View>
          </View>
 
          {phase === 'error' ? (
            <Text style={styles.errorText}>{errorText}</Text>
          ) : (
            <>
              <Text style={styles.status}>{statusLabel}</Text>
              {!!shownText && <Text localize={false} style={styles.transcript}>{shownText}</Text>}
            </>
          )}
        </View>
 
        <View style={styles.controls}>
          <Pressable
            style={[styles.sideButton, phase !== 'done' && styles.sideDisabled]}
            onPress={() => phase === 'done' && send()}
            disabled={phase !== 'done'}
          >
            <Text style={styles.sideText}>➤</Text>
          </Pressable>
 
          <Pressable
            style={[styles.micButton, phase === 'listening' && styles.micActive]}
            onPress={onMicPress}
            disabled={phase === 'starting' || phase === 'transcribing'}
          >
            <Text style={styles.micText}>{phase === 'listening' ? '■' : '🎤'}</Text>
          </Pressable>
 
          <View style={styles.sideSpacer} />
        </View>
      </View>
    </Modal>
  );
}
 
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F4F8F1', paddingTop: 60, paddingBottom: 48 },
  closePill: {
    alignSelf: 'center',
    backgroundColor: '#E2ECE1',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  closeText: { color: '#042217', fontWeight: '600', fontSize: 13 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  orbArea: { width: 260, height: 260, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', borderRadius: 999 },
  glowOuter: { width: 250, height: 250, backgroundColor: '#9CC654', opacity: 0.18 },
  glowInner: { width: 195, height: 195, backgroundColor: '#6FA83F', opacity: 0.22 },
  status: { marginTop: 14, color: '#5B6F62', fontSize: 14, textAlign: 'center' },
  transcript: {
    marginTop: 18,
    color: '#042217',
    fontSize: 22,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 31,
  },
  errorText: { marginTop: 18, color: '#7A2D2D', fontSize: 16, textAlign: 'center', lineHeight: 23 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 44,
  },
  micButton: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: '#042217',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micActive: { backgroundColor: '#2E7D32' },
  micText: { color: '#FFFFFF', fontSize: 30 },
  sideButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#042217',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideDisabled: { opacity: 0.25 },
  sideText: { color: '#FFFFFF', fontSize: 22 },
  sideSpacer: { width: 52, height: 52 },
});
 

export default function VoiceScreen(props: Props) {
  return props.visible ? <VoiceSession {...props} /> : null;
}
