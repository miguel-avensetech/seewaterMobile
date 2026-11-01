import { Text, View } from 'react-native';
import { feedbackApi } from '../../api/endpoints';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../context/ToastContext';
import { TextField } from '../../components/TextField';
import { Button, Card, Notice, Pill, Screen, SectionHeader, Segmented } from '../../components/ui';
import { useForm, rules } from '../../hooks/useForm';
import { colors, space, type, useTheme } from '../../theme';
import { fmtRelative } from '../../lib/format';

const TYPES = [
  { value: 'report', label: 'Report' },
  { value: 'complaint', label: 'Complaint' },
  { value: 'suggestion', label: 'Suggestion' },
];
const STATUS = { new: ['Received', 'info'], in_review: ['In review', 'warn'], resolved: ['Resolved', 'ok'], closed: ['Closed', 'neutral'] };

export default function FeedbackScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const toast = useToast();
  const history = useApi(() => feedbackApi.list(), []);
  const form = useForm(
    { type: 'report', subject: '', message: '' },
    {
      validate: (v) => ({
        subject: rules.required(v.subject, 'Subject') || (v.subject.trim().length < 3 ? 'Add a few more words' : null),
        message: rules.required(v.message, 'Message') || (v.message.trim().length < 10 ? 'Please describe it in at least 10 characters' : null),
      }),
      onSubmit: async (v) => {
        await feedbackApi.create({ type: v.type, subject: v.subject.trim(), message: v.message.trim() });
        toast.success('Sent to MCWD', 'You’ll get a notification when they reply.');
        form.setValues({ type: v.type, subject: '', message: '' });
        history.reload();
      },
    },
  );

  return (
    <Screen edges={[]} onRefresh={history.refresh} refreshing={history.refreshing}>
      <Text style={[type.body, { marginBottom: space.lg }]}>Report a problem, file a complaint or suggest an improvement. MCWD reviews every message.</Text>
      {form.formError ? <Notice tone="crit" title={form.formError} style={{ marginBottom: space.lg }} /> : null}
      <Segmented options={TYPES} value={form.values.type} onChange={form.set('type')} style={{ marginBottom: space.lg }} />
      <TextField label="Subject" value={form.values.subject} onChangeText={form.set('subject')} error={form.errors.subject} maxLength={120} />
      <TextField label="Message" value={form.values.message} onChangeText={form.set('message')} error={form.errors.message} multiline numberOfLines={5} maxLength={2000} inputStyle={{ minHeight: 120, textAlignVertical: 'top' }} />
      <Button title="Send to MCWD" icon="send" onPress={form.submit} loading={form.submitting} />

      <SectionHeader title="Your messages" />
      {history.data?.items.length ? (
        history.data.items.map((f) => (
          <Card key={f.id} style={{ marginBottom: space.md, gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
              <Text style={[type.subheading, { flex: 1 }]}>{f.subject}</Text>
              <Pill label={STATUS[f.status]?.[0] ?? f.status} tone={STATUS[f.status]?.[1] ?? 'neutral'} />
            </View>
            <Text style={type.small}>{f.message}</Text>
            {f.response ? (
              <View style={{ backgroundColor: colors.aqua50, borderRadius: 10, padding: space.md, marginTop: 4 }}>
                <Text style={[type.caption, { color: colors.aqua600 }]}>MCWD replied</Text>
                <Text style={type.body}>{f.response}</Text>
              </View>
            ) : null}
            <Text style={type.small}>{fmtRelative(f.createdAt)}</Text>
          </Card>
        ))
      ) : (
        <Text style={type.small}>{history.loading ? 'Loading…' : 'You haven’t sent any messages yet.'}</Text>
      )}
    </Screen>
  );
}
