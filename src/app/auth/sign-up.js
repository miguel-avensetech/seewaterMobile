import { Pressable, Text } from 'react-native';
import { router } from 'expo-router';
import { AuthShell } from '../../components/AuthShell';
import { TextField } from '../../components/TextField';
import { AddressFields, addressPayload, emptyAddress, validateAddress } from '../../components/AddressFields';
import { Button, Notice } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useForm, rules } from '../../hooks/useForm';
import { colors, space, type, useTheme } from '../../theme';

export default function SignUpScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { signUp } = useAuth();
  const form = useForm(
    { fullName: '', email: '', phone: '', address: emptyAddress, password: '', confirm: '' },
    {
      validate: (v) => ({
        fullName: rules.required(v.fullName, 'Full name') || (v.fullName.trim().length < 2 ? 'Enter your full name' : null),
        email: rules.required(v.email, 'Email') || rules.email(v.email),
        phone: rules.phone(v.phone),
        ...validateAddress(v.address),
        password: rules.password(v.password),
        confirm: v.confirm !== v.password ? 'Passwords do not match' : null,
      }),
      onSubmit: async (v) => {
        const email = v.email.trim().toLowerCase();
        const res = await signUp({ fullName: v.fullName.trim(), email, phone: v.phone.trim(), ...addressPayload(v.address), password: v.password });
        // The server emails a 6-digit code; the account is usable after /auth/verify.
        if (res?.token) router.replace('/');
        else router.replace({ pathname: '/auth/verify', params: { email, linked: res.linkedToExistingRecord ? '1' : '' } });
      },
    },
  );

  return (
    <AuthShell
      title="Create your account"
      subtitle="Use the email registered with MCWD if you have one — your household and device details will carry over."
      footer={
        <Pressable onPress={() => router.replace('/auth/sign-in')} hitSlop={10} accessibilityRole="link">
          <Text style={type.body}>
            Already have an account? <Text style={{ color: colors.ocean600, fontWeight: '700' }}>Sign in</Text>
          </Text>
        </Pressable>
      }
    >
      {form.formError ? <Notice tone="crit" icon="alert-circle" title={form.formError} style={{ marginBottom: space.lg }} /> : null}
      <TextField label="Full name" required icon="person-outline" value={form.values.fullName} onChangeText={form.set('fullName')} error={form.errors.fullName} autoComplete="name" textContentType="name" />
      <TextField label="Email" required icon="mail-outline" value={form.values.email} onChangeText={form.set('email')} error={form.errors.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
      <TextField label="Mobile number" icon="call-outline" value={form.values.phone} onChangeText={form.set('phone')} error={form.errors.phone} keyboardType="phone-pad" placeholder="+63 9XX XXX XXXX" hint="Optional" />
      <Text style={[type.subheading, { marginBottom: space.md, marginTop: space.xs }]}>Home address</Text>
      <AddressFields
        value={form.values.address}
        onChange={form.set('address')}
        errors={form.errors}
        onClearErrors={(keys) => form.setErrors((e) => ({ ...e, ...Object.fromEntries(keys.map((k) => [k, undefined])) }))}
      />
      <TextField label="Password" required icon="lock-closed-outline" secure value={form.values.password} onChangeText={form.set('password')} error={form.errors.password} hint="At least 8 characters with letters and numbers" autoComplete="new-password" textContentType="newPassword" />
      <TextField label="Confirm password" required icon="lock-closed-outline" secure value={form.values.confirm} onChangeText={form.set('confirm')} error={form.errors.confirm} autoComplete="new-password" />
      <Button title="Create account" onPress={form.submit} loading={form.submitting} />
    </AuthShell>
  );
}
