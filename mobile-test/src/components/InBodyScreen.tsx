import { Pressable, Text, TextInput, View } from '../i18n/ui';
import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import AvocadoMascot from './AvocadoMascot';
import BodyDiagram from './BodyDiagram';
import NutritionAdvice from './NutritionAdvice';
import {
  getInBodyReport,
  readInBodyImage,
  type InBodyGoal,
  type InBodyReport,
  type InBodySex,
  type InBodyValues,
} from '../services/api';
 
type Props = {
  visible: boolean;
  onClose: () => void;
};
 
type Step = 'upload' | 'reading' | 'review' | 'building' | 'report';
type Field = keyof InBodyValues;
 
// Same plausible ranges as the server
const LIMITS: Record<Field, [number, number]> = {
  weight_kg: [20, 300],
  muscle_kg: [5, 120],
  fat_percent: [2, 70],
  right_arm: [30, 250],
  left_arm: [30, 250],
  trunk: [30, 250],
  right_leg: [30, 250],
  left_leg: [30, 250],
};
 
const BODY_FIELDS: { key: Field; label: string }[] = [
  { key: 'weight_kg', label: 'Weight (kg)' },
  { key: 'muscle_kg', label: 'Muscle mass (kg)' },
  { key: 'fat_percent', label: 'Body fat (%)' },
];
 
const SEGMENT_FIELDS: { key: Field; label: string }[] = [
  { key: 'right_arm', label: 'Right arm' },
  { key: 'left_arm', label: 'Left arm' },
  { key: 'trunk', label: 'Trunk' },
  { key: 'right_leg', label: 'Right leg' },
  { key: 'left_leg', label: 'Left leg' },
];
 
const EMPTY: Record<Field, string> = {
  weight_kg: '', muscle_kg: '', fat_percent: '',
  right_arm: '', left_arm: '', trunk: '', right_leg: '', left_leg: '',
};
 
function parseNumber(text: string): number | null {
  const n = Number(text.replace(',', '.').trim());
  return text.trim() !== '' && Number.isFinite(n) ? n : null;
}
 
function isValid(field: Field, text: string): boolean {
  const n = parseNumber(text);
  if (n === null) return false;
  const [low, high] = LIMITS[field];
  return n >= low && n <= high;
}
 
export default function InBodyScreen({ visible, onClose }: Props) {
  const [step, setStep] = useState<Step>('upload');
  const [message, setMessage] = useState('');
  const [form, setForm] = useState<Record<Field, string>>(EMPTY);
  const [touched, setTouched] = useState(false);
  const [sex, setSex] = useState<InBodySex>('male');
  const [goal, setGoal] = useState<InBodyGoal>('lose_fat');
  const [report, setReport] = useState<InBodyReport | null>(null);
 
  const reset = () => {
    setStep('upload');
    setMessage('');
    setForm(EMPTY);
    setTouched(false);
    setReport(null);
  };
 
  const close = () => {
    reset();
    onClose();
  };
 
  const handlePicked = async (result: ImagePicker.ImagePickerResult) => {
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
 
    if (!asset.base64) {
      setMessage('Could not read that photo. Please try another one.');
      return;
    }
 
    setMessage('');
    setStep('reading');
 
    try {
      const reading = await readInBodyImage(
        asset.base64,
        asset.mimeType ?? 'image/jpeg'
      );
 
      if (!reading.is_inbody_report) {
        setStep('upload');
        setMessage(
          "That doesn't look like an InBody result sheet. Please upload a clear photo of the sheet."
        );
        return;
      }
 
      const next = { ...EMPTY };
      (Object.keys(EMPTY) as Field[]).forEach((key) => {
        const value = reading.values[key];
        next[key] = value === null || value === undefined ? '' : String(value);
      });
      setForm(next);
      setTouched(false);
      setStep('review');
    } catch (error) {
      console.error('InBody read error:', error);
      setStep('upload');
      setMessage('I could not read the photo right now. Please try again.');
    }
  };
 
  const pickFromLibrary = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      base64: true,
    });
    await handlePicked(result);
  };
 
  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setMessage('Please allow camera access, or choose a photo instead.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.7,
      base64: true,
    });
    await handlePicked(result);
  };
 
  const allValid = (Object.keys(LIMITS) as Field[]).every((k) =>
    isValid(k, form[k])
  );
 
  const confirm = async () => {
    setTouched(true);
    if (!allValid) return;
 
    const numbers: Record<string, number> = {};
    (Object.keys(LIMITS) as Field[]).forEach((k) => {
      numbers[k] = parseNumber(form[k]) as number;
    });
 
    setStep('building');
    try {
      setReport(await getInBodyReport(numbers, sex, goal));
      setStep('report');
    } catch (error) {
      console.error('InBody report error:', error);
      setStep('review');
      setMessage('Could not build the report. Please try again.');
    }
  };
 
  const choice = <T extends string>(
    options: [T, string][],
    value: T,
    onChange: (v: T) => void
  ) => (
    <View style={styles.chipRow}>
      {options.map(([id, label]) => (
        <Pressable
          key={id}
          onPress={() => onChange(id)}
          style={[styles.chip, value === id && styles.chipOn]}
        >
          <Text style={[styles.chipText, value === id && styles.chipTextOn]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
 
  const renderField = ({ key, label }: { key: Field; label: string }) => {
    const bad = touched ? !isValid(key, form[key]) : form[key] === '';
    return (
      <View key={key} style={styles.fieldBox}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <TextInput
          style={[styles.fieldInput, bad && styles.fieldBad]}
          value={form[key]}
          onChangeText={(text) => setForm((c) => ({ ...c, [key]: text }))}
          keyboardType="decimal-pad"
          placeholder="—"
          placeholderTextColor="#91A296"
        />
      </View>
    );
  };
 
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.title}>InBody analysis</Text>
          <Pressable onPress={close} style={styles.closeButton}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>
 
        <ScrollView contentContainerStyle={styles.content}>
          {step === 'upload' && (
            <View style={styles.center}>
              <AvocadoMascot mood={message ? 'sad' : 'idle'} size={110} />
              <Text style={styles.heading}>Upload your InBody result</Text>
              <Text style={styles.sub}>
                Take a clear photo of the printed sheet, or choose one from
                your gallery. I will read the numbers and you can check them
                before the analysis.
              </Text>
 
              {!!message && <Text style={styles.error}>{message}</Text>}
 
              <Pressable style={styles.primaryButton} onPress={pickFromLibrary}>
                <Text style={styles.primaryText}>Choose from gallery</Text>
              </Pressable>
 
              {Platform.OS !== 'web' && (
                <Pressable style={styles.secondaryButton} onPress={takePhoto}>
                  <Text style={styles.secondaryText}>Take a photo</Text>
                </Pressable>
              )}
            </View>
          )}
 
          {step === 'reading' && (
            <View style={styles.center}>
              <AvocadoMascot mood="thinking" size={110} />
              <Text style={styles.heading}>Reading your sheet…</Text>
              <ActivityIndicator color="#042217" style={{ marginTop: 12 }} />
            </View>
          )}
 
          {step === 'review' && (
            <View>
              <Text style={styles.heading}>Check your numbers</Text>
              <Text style={styles.sub}>
                Fix anything I read wrongly. Empty or red boxes need a value.
              </Text>
 
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Body</Text>
                <View style={styles.fieldRow}>{BODY_FIELDS.map(renderField)}</View>
              </View>
 
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Muscle by part (% of normal)</Text>
                <View style={styles.fieldRow}>{SEGMENT_FIELDS.map(renderField)}</View>
              </View>
 
              <View style={styles.card}>
                <Text style={styles.cardTitle}>About you</Text>
                {choice<InBodySex>([['male', 'Male'], ['female', 'Female']], sex, setSex)}
                <Text style={[styles.cardTitle, { marginTop: 14 }]}>Your goal</Text>
                {choice<InBodyGoal>(
                  [['lose_fat', 'Lose fat'], ['build_muscle', 'Build muscle'], ['maintain', 'Maintain']],
                  goal,
                  setGoal
                )}
              </View>
 
              {!!message && <Text style={styles.error}>{message}</Text>}
 
              <Pressable
                style={[styles.primaryButton, !allValid && touched && styles.disabled]}
                onPress={confirm}
              >
                <Text style={styles.primaryText}>Build my report</Text>
              </Pressable>
 
              <Pressable style={styles.secondaryButton} onPress={reset}>
                <Text style={styles.secondaryText}>Upload a different photo</Text>
              </Pressable>
            </View>
          )}
                    {step === 'report' && report && (
            <View>
              <BodyDiagram segments={report.segments} />

              {report.insights.some((note) => note.kind === 'warn') && (
                <View style={styles.attentionCard}>
                  <Text style={styles.attentionTitle}>Worth a look</Text>
                  {report.insights
                    .filter((note) => note.kind === 'warn')
                    .map((note, i) => (
                      <View key={i} style={styles.attentionRow}>
                        <View style={styles.attentionDot} />
                        <Text style={styles.attentionText}>{note.text}</Text>
                      </View>
                    ))}
                </View>
              )}

              <NutritionAdvice
                advice={report.recommendations}
                nutrition={report.nutrition}
              />

              {report.segments.some((seg) => seg.status === 'low') &&
                report.exercises.length > 0 && (
                  <View style={styles.tipCard}>
                    <Text style={styles.tipLabel}>TRAINING TIP</Text>
                    <Text style={styles.tipText}>{report.exercises[0]}</Text>
                  </View>
                )}

              <View style={styles.actionsRow}>
                <Pressable style={styles.actionButton} onPress={() => setStep('review')}>
                  <Text style={styles.actionText}>Edit numbers</Text>
                </Pressable>
                <Pressable style={styles.actionButton} onPress={reset}>
                  <Text style={styles.actionText}>New photo</Text>
                </Pressable>
              </View>

              <Text style={styles.disclaimer}>{report.nutrition.disclaimer}</Text>
            </View>
          )}
 
          {step === 'building' && (
            <View style={styles.center}>
              <AvocadoMascot mood="thinking" size={110} />
              <Text style={styles.heading}>Building your report…</Text>
              <ActivityIndicator color="#042217" style={{ marginTop: 12 }} />
            </View>
          )}
 
        </ScrollView>
      </View>
    </Modal>
  );
}
 
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F4F8F1', paddingTop: 56 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  title: { fontSize: 22, fontWeight: '700', color: '#042217' },
  closeButton: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: '#E2ECE1',
    alignItems: 'center', justifyContent: 'center',
  },
  closeText: { color: '#042217', fontSize: 16, fontWeight: '700' },
  content: { padding: 20, paddingBottom: 60 },
  center: { alignItems: 'center', paddingTop: 20 },
  heading: { fontSize: 20, fontWeight: '700', color: '#042217', marginTop: 14, textAlign: 'center' },
  sub: { fontSize: 14, color: '#5B6F62', marginTop: 8, marginBottom: 18, textAlign: 'center', lineHeight: 21 },
  error: { color: '#7A2D2D', fontSize: 14, textAlign: 'center', marginBottom: 14, lineHeight: 20 },
  primaryButton: {
    backgroundColor: '#042217', borderRadius: 26, paddingVertical: 15,
    paddingHorizontal: 28, alignItems: 'center', alignSelf: 'stretch', marginTop: 8,
  },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  secondaryButton: {
    backgroundColor: '#E2ECE1', borderRadius: 26, paddingVertical: 14,
    paddingHorizontal: 28, alignItems: 'center', alignSelf: 'stretch', marginTop: 10,
  },
  secondaryText: { color: '#042217', fontSize: 14, fontWeight: '600' },
  disabled: { opacity: 0.5 },
  card: {
    backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1,
    borderColor: '#DFE8DC', padding: 16, marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#042217', marginBottom: 10 },
  fieldRow: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  fieldBox: { width: '33.33%', paddingHorizontal: 5, marginBottom: 10 },
  fieldLabel: { fontSize: 11, color: '#5B6F62', marginBottom: 4 },
  fieldInput: {
    borderWidth: 1, borderColor: '#DFE8DC', borderRadius: 12,
    paddingVertical: 10, paddingHorizontal: 10, fontSize: 16, color: '#042217',
    backgroundColor: '#FAFCF8', textAlign: 'center',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: {
    backgroundColor: '#EEF3EB', borderRadius: 18, paddingHorizontal: 14,
    paddingVertical: 9, marginEnd: 8, marginBottom: 6,
  },
  chipOn: { backgroundColor: '#042217' },
  chipText: { color: '#042217', fontSize: 13, fontWeight: '600' },
  chipTextOn: { color: '#FFFFFF' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#042217', marginTop: 12, marginBottom: 8 },
  note: { borderRadius: 12, padding: 12, marginBottom: 8, borderLeftWidth: 4 },
  noteGood: { backgroundColor: '#E3F0E5', borderLeftColor: '#3FA765' },
  noteWarn: { backgroundColor: '#FDF0DF', borderLeftColor: '#E07B39' },
  noteNeutral: { backgroundColor: '#E3F0E5', borderLeftColor: '#9CC654' },
  noteText: { color: '#042217', fontSize: 14, lineHeight: 20 },
  disclaimer: { color: '#7A8B80', fontSize: 11, marginTop: 4, marginBottom: 10, textAlign: 'center' },
    attentionCard: {
    backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1,
    borderColor: '#DFE8DC', padding: 16, marginTop: 14,
  },
  attentionTitle: { fontSize: 14, fontWeight: '700', color: '#042217', marginBottom: 8 },
  attentionRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 4 },
  attentionDot: {
    width: 7, height: 7, borderRadius: 4, backgroundColor: '#E07B39',
    marginTop: 7, marginEnd: 9,
  },
  attentionText: { flex: 1, fontSize: 13, lineHeight: 20, color: '#315240' },
  tipCard: {
    backgroundColor: '#E3F0E5', borderRadius: 18, padding: 16, marginTop: 14,
  },
  tipLabel: { fontSize: 10, letterSpacing: 1.5, fontWeight: '700', color: '#527D5B', marginBottom: 6 },
  tipText: { fontSize: 13, lineHeight: 20, color: '#042217' },
  actionsRow: { flexDirection: 'row', marginTop: 16, marginHorizontal: -5 },
  actionButton: {
    flex: 1, backgroundColor: '#E2ECE1', borderRadius: 24, paddingVertical: 13,
    alignItems: 'center', marginHorizontal: 5,
  },
  actionText: { color: '#042217', fontSize: 13, fontWeight: '600' },
  fieldBad: { borderColor: '#D98A3D', backgroundColor: '#FFF6EA' },
});
 
