import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AuthShell } from '../../components/AuthShell';
import { TextField } from '../../components/TextField';
import { Button, Notice } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useForm } from '../../hooks/useForm';
import { authApi } from '../../api/endpoints';
import { space, type, useTheme } from '../../theme';

const RESEND_SECONDS = 60;

export default function VerifyEmailScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { email, linked } = useLocalSearchParams();
  const { verifyEmail } = useAuth();
  const toast = useToast();
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);
  // false = the server can't send email yet (no mail account set up): say so plainly.
  const [emailConfigured, setEmailConfigured] = useState(true);

  useEffect(() => {
    authApi
      .emailStatus()
      .then((r) => setEmailConfigured(r.emailConfigured !== false))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const form = useForm(
    { code: '' },
    {
      validate: (v) => ({ code: /^\d{6}$/.test(v.code) ? null : 'Enter the 6-digit code from your email' }),
      onSubmit: (v) => verifyEmail(email, v.code),
    },
  );

  async function resend() {
    setResending(true);
    try {
      const r = await authApi.resendCode(email);
      if (r?.emailSent === false) {
        setEmailConfigured(false);
        toast.error('Email isn’t set up yet', 'The SeeWater server can’t send emails yet. Ask the administrator.');
      } else {
        toast.success('New code sent', `Check ${email} (and Spam)`);
      }
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      toast.error('Couldn’t resend the code', err.message);
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthShell title="Verify your email" subtitle={`SeeWater sent a 6-digit code to ${email}. Enter it below to finish setting up your account.`}>
      {linked ? (
        <Notice tone="ok" icon="checkmark-circle" title="We found your MCWD record" style={{ marginBottom: space.lg }}>
          After verifying, your registered household and devices will appear in the app.
        </Notice>
      ) : null}
      {!emailConfigured ? (
        <Notice tone="warn" icon="mail-unread-outline" title="Email sending isn’t set up yet" style={{ marginBottom: space.lg }}>
          The SeeWater server has no email account configured, so no code was emailed. Ask the administrator to set it up, then tap Resend code.
        </Notice>
      ) : null}
      {form.formError ? <Notice tone="crit" icon="alert-circle" title={form.formError} style={{ marginBottom: space.lg }} /> : null}
      <TextField
        label="Verification code"
        value={form.values.code}
        onChangeText={(t) => form.set('code')(t.replace(/\D/g, '').slice(0, 6))}
        error={form.errors.code}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="••••••"
        inputStyle={{ fontSize: 26, letterSpacing: 10, paddingLeft: 10, fontWeight: '700', textAlign: 'center' }}
        onSubmitEditing={form.submit}
        autoFocus
      />
      <Button title="Verify and continue" onPress={form.submit} loading={form.submitting} />
      <Button
        title={cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
        variant="ghost"
        onPress={resend}
        loading={resending}
        disabled={cooldown > 0}
        style={{ marginTop: space.sm }}
      />
      <Text style={[type.small, { textAlign: 'center', marginTop: space.md }]}>The email comes from “SeeWater”. The code expires after 15 minutes. Check your Spam folder if you don’t see it.</Text>
    </AuthShell>
  );
}
