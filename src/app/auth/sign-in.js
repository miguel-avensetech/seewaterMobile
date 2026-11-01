import { useRef } from 'react';
import { Pressable, Text } from 'react-native';
import { router } from 'expo-router';
import { AuthShell } from '../../components/AuthShell';
import { TextField } from '../../components/TextField';
import { Button, Notice } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useForm, rules } from '../../hooks/useForm';
import { colors, space, type, useTheme } from '../../theme';

export default function SignInScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { signIn, message } = useAuth();
  const passwordRef = useRef(null);
  const form = useForm(
    { email: '', password: '' },
    {
      validate: (v) => ({ email: rules.required(v.email, 'Email') || rules.email(v.email), password: rules.required(v.password, 'Password') }),
      onSubmit: async (v) => {
        const result = await signIn(v.email.trim().toLowerCase(), v.password);
        if (result.needsVerification) router.push({ pathname: '/auth/verify', params: { email: v.email.trim().toLowerCase(), sent: '1' } });
      },
    },
  );

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to monitor your home’s water use and get leak alerts."
      footer={
        <Pressable onPress={() => router.push('/auth/sign-up')} hitSlop={10} accessibilityRole="link">
          <Text style={type.body}>
            New to SeeWater? <Text style={{ color: colors.ocean600, fontWeight: '700' }}>Create an account</Text>
          </Text>
        </Pressable>
      }
    >
      {message && !form.formError ? <Notice tone="warn" title={message} style={{ marginBottom: space.lg }} /> : null}
      {form.formError ? <Notice tone="crit" icon="alert-circle" title={form.formError} style={{ marginBottom: space.lg }} /> : null}
      <TextField
        label="Email"
        icon="mail-outline"
        value={form.values.email}
        onChangeText={form.set('email')}
        error={form.errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextField
        ref={passwordRef}
        label="Password"
        icon="lock-closed-outline"
        secure
        value={form.values.password}
        onChangeText={form.set('password')}
        error={form.errors.password}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={form.submit}
      />
      <Button title="Sign in" onPress={form.submit} loading={form.submitting} style={{ marginTop: space.sm }} />
    </AuthShell>
  );
}
