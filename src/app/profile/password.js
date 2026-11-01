import { router } from 'expo-router';
import { authApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { TextField } from '../../components/TextField';
import { Button, Notice, Screen } from '../../components/ui';
import { useForm, rules } from '../../hooks/useForm';
import { space, useTheme } from '../../theme';

export default function ChangePasswordScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { replaceSession } = useAuth();
  const toast = useToast();
  const form = useForm(
    { currentPassword: '', newPassword: '', confirmPassword: '' },
    {
      validate: (v) => ({
        currentPassword: rules.required(v.currentPassword, 'Current password'),
        newPassword: rules.password(v.newPassword),
        confirmPassword: v.confirmPassword !== v.newPassword ? 'Passwords do not match' : null,
      }),
      onSubmit: async (v) => {
        // The server signs out other sessions and returns a fresh token for this phone.
        await replaceSession(await authApi.changePassword(v));
        toast.success('Password changed', 'You’ve been signed out on other devices.');
        router.back();
      },
    },
  );

  return (
    <Screen edges={[]}>
      {form.formError ? <Notice tone="crit" title={form.formError} style={{ marginBottom: space.lg }} /> : null}
      <TextField label="Current password" secure value={form.values.currentPassword} onChangeText={form.set('currentPassword')} error={form.errors.currentPassword} autoComplete="current-password" />
      <TextField label="New password" secure value={form.values.newPassword} onChangeText={form.set('newPassword')} error={form.errors.newPassword} hint="At least 8 characters with letters and numbers" autoComplete="new-password" />
      <TextField label="Confirm new password" secure value={form.values.confirmPassword} onChangeText={form.set('confirmPassword')} error={form.errors.confirmPassword} autoComplete="new-password" />
      <Button title="Update password" onPress={form.submit} loading={form.submitting} />
    </Screen>
  );
}
